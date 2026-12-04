/**
 * Fonte única dos dados da aplicação, carregados do Supabase.
 * Substitui o antigo armazenamento em localStorage.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, mensagemErro } from "../lib/supabase";
import {
  actividadeFromRow, actividadeToRow, approvalsFromRows, militanteFromRow, militanteToRow, quotaFromRow,
  type ActividadeRow, type AprovacaoRow, type MilitanteRow, type QuotaRow, type SubmissaoRow,
} from "../lib/mappers";
import type {
  Actividade, ApprovalsMap, Beneficiario, EtapaAprovacao, Militante, QuotaPayment, UserSession,
} from "../types";

type Notify = (type: "success" | "info" | "warning" | "error", title: string, message: string) => void;

export const BENEFICIARIOS_PADRAO: Beneficiario[] = [
  { id: "cap190", nome: "CAP-190 (Comité Local)", percentagem: 40 },
  { id: "distrito", nome: "Comité de Distrito (Ingombota)", percentagem: 25 },
  { id: "provincial", nome: "Comité Provincial (Luanda)", percentagem: 15 },
  { id: "central", nome: "Comité Central (Nacional)", percentagem: 10 },
  { id: "solidariedade", nome: "Fundo de Solidariedade Social", percentagem: 5 },
];

export interface NovaQuotaInput {
  militanteId: string;
  mes: number;
  ano: number;
  valor: number;
  dataPagamento: string;
}

interface DataContextValue {
  loading: boolean;
  loadError: string | null;
  militants: Militante[];
  militantesEliminados: Militante[];
  payments: QuotaPayment[];
  actividades: Actividade[];
  beneficiarios: Beneficiario[];
  campanhaActiva: boolean;
  campanhaConcluida: boolean;
  approvals: ApprovalsMap;
  reload: () => Promise<void>;
  addMilitante: (m: Omit<Militante, "id">) => Promise<boolean>;
  updateMilitante: (m: Militante) => Promise<boolean>;
  deleteMilitante: (id: string, motivo: string) => Promise<boolean>;
  addPayments: (lote: NovaQuotaInput[]) => Promise<boolean>;
  estornarPayment: (id: string, motivo: string) => Promise<boolean>;
  addActividade: (a: Omit<Actividade, "id">) => Promise<boolean>;
  updateActividade: (id: string, a: Omit<Actividade, "id">) => Promise<boolean>;
  deleteActividade: (id: string) => Promise<boolean>;
  setSetting: (chave: "campanha_activa" | "campanha_concluida" | "beneficiarios_partilha", valor: unknown) => Promise<boolean>;
  assinar: (mes: number, ano: number, etapa: EtapaAprovacao) => Promise<boolean>;
  anularAssinatura: (mes: number, ano: number, etapa: EtapaAprovacao) => Promise<boolean>;
  submeter: (mes: number, ano: number) => Promise<boolean>;
  registarExportacao: (tipo: string, registos: number) => Promise<void>;
  /** Grava em lote (blocos de 100; se um bloco falhar, tenta linha a linha). */
  importarMilitantes: (linhas: { linha: number; dados: Omit<Militante, "id"> }[]) => Promise<ResultadoImportacao>;
  importarQuotas: (linhas: { linha: number; dados: NovaQuotaInput }[]) => Promise<ResultadoImportacao>;
}

export interface ResultadoImportacao {
  gravados: number;
  falhas: { linha: number; erro: string }[];
}

const BLOCO_IMPORTACAO = 100;

/** Insere por blocos; num bloco com erro, repete linha a linha para isolar as linhas com problema. */
async function inserirEmLote<T>(
  tabela: string,
  linhas: { linha: number; dados: T }[],
  paraLinha: (d: T) => Record<string, unknown>,
  onProgresso?: (feitos: number) => void,
): Promise<ResultadoImportacao> {
  const res: ResultadoImportacao = { gravados: 0, falhas: [] };
  for (let i = 0; i < linhas.length; i += BLOCO_IMPORTACAO) {
    const bloco = linhas.slice(i, i + BLOCO_IMPORTACAO);
    const { error } = await supabase.from(tabela).insert(bloco.map(l => paraLinha(l.dados)));
    if (!error) {
      res.gravados += bloco.length;
    } else {
      for (const l of bloco) {
        const r = await supabase.from(tabela).insert(paraLinha(l.dados));
        if (r.error) res.falhas.push({ linha: l.linha, erro: mensagemErro(r.error) });
        else res.gravados += 1;
      }
    }
    onProgresso?.(Math.min(i + BLOCO_IMPORTACAO, linhas.length));
  }
  return res;
}

const DataContext = createContext<DataContextValue | null>(null);

/** Lê todas as linhas de uma tabela em páginas de 1000 (limite do PostgREST). */
async function fetchAll<T>(table: string, columns: string, order: string): Promise<T[]> {
  const page = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase.from(table).select(columns).order(order).range(from, from + page - 1);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < page) break;
  }
  return out;
}

export function DataProvider({ session, notify, children }: { session: UserSession; notify: Notify; children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [militantesRows, setMilitantesRows] = useState<MilitanteRow[]>([]);
  const [quotaRows, setQuotaRows] = useState<QuotaRow[]>([]);
  const [actividades, setActividades] = useState<Actividade[]>([]);
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [approvals, setApprovals] = useState<ApprovalsMap>({});
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const fail = useCallback((titulo: string, err: unknown) => {
    notifyRef.current("error", titulo, mensagemErro(err));
    return false;
  }, []);

  const reload = useCallback(async () => {
    try {
      const [mil, quo, act, cfg, apr, sub] = await Promise.all([
        fetchAll<MilitanteRow>("militantes", "*", "nome"),
        fetchAll<QuotaRow>("quotas", "id,militante_id,mes,ano,valor,data_pagamento,estado,estornado_em,motivo_estorno", "created_at"),
        fetchAll<ActividadeRow>("actividades", "*", "data"),
        fetchAll<{ chave: string; valor: unknown }>("configuracoes", "chave,valor", "chave"),
        fetchAll<AprovacaoRow>("aprovacoes_distribuicao", "*", "assinado_em"),
        fetchAll<SubmissaoRow>("submissoes_distribuicao", "*", "submetido_em"),
      ]);
      setMilitantesRows(mil);
      setQuotaRows(quo);
      setActividades(act.map(actividadeFromRow));
      setConfig(Object.fromEntries(cfg.map(c => [c.chave, c.valor])));
      setApprovals(approvalsFromRows(apr, sub));
      setLoadError(null);
    } catch (err) {
      setLoadError(mensagemErro(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload, session.id]);

  const todosMilitantes = useMemo(() => militantesRows.map(militanteFromRow), [militantesRows]);
  const militants = useMemo(() => todosMilitantes.filter(m => !m.deletedAt), [todosMilitantes]);
  const militantesEliminados = useMemo(() => todosMilitantes.filter(m => m.deletedAt), [todosMilitantes]);
  const payments = useMemo(() => {
    const nomes = new Map<string, string>(todosMilitantes.map(m => [m.id, m.nome]));
    // Mais recentes primeiro, como na versão anterior.
    return quotaRows.map(q => quotaFromRow(q, nomes)).reverse();
  }, [quotaRows, todosMilitantes]);

  /**
   * Executa uma escrita e recarrega os dados. Em update/delete, as regras RLS
   * filtram linhas sem erro: `expectRows` trata 0 linhas afectadas como recusa.
   */
  const run = useCallback(async (
    titulo: string,
    op: () => PromiseLike<{ error: unknown; data?: unknown }>,
    expectRows = false,
  ) => {
    const { error, data } = await op();
    if (error) return fail(titulo, error);
    if (expectRows && Array.isArray(data) && data.length === 0) {
      return fail(titulo, { code: "42501" });
    }
    await reload();
    return true;
  }, [fail, reload]);

  const value: DataContextValue = {
    loading,
    loadError,
    militants,
    militantesEliminados,
    payments,
    actividades,
    beneficiarios: Array.isArray(config.beneficiarios_partilha) ? (config.beneficiarios_partilha as Beneficiario[]) : BENEFICIARIOS_PADRAO,
    campanhaActiva: config.campanha_activa !== false,
    campanhaConcluida: config.campanha_concluida === true,
    approvals,
    reload,
    addMilitante: m =>
      run("Erro ao registar militante", () =>
        supabase.from("militantes").insert({ ...militanteToRow(m), consentimento_em: m.consentimentoEm ?? null })),
    updateMilitante: m =>
      run("Erro ao actualizar militante", () => supabase.from("militantes").update(militanteToRow(m)).eq("id", m.id).select("id"), true),
    deleteMilitante: (id, motivo) =>
      run("Erro ao eliminar militante", () => supabase.rpc("eliminar_militante", { p_id: id, p_motivo: motivo })),
    addPayments: lote =>
      run("Erro ao registar quota", () =>
        supabase.from("quotas").insert(
          lote.map(q => ({ militante_id: q.militanteId, mes: q.mes, ano: q.ano, valor: q.valor, data_pagamento: q.dataPagamento })),
        )),
    estornarPayment: (id, motivo) =>
      run("Erro ao estornar quota", () => supabase.rpc("estornar_quota", { p_id: id, p_motivo: motivo })),
    addActividade: a => run("Erro ao criar actividade", () => supabase.from("actividades").insert(actividadeToRow(a))),
    updateActividade: (id, a) =>
      run("Erro ao actualizar actividade", () => supabase.from("actividades").update(actividadeToRow(a)).eq("id", id).select("id"), true),
    deleteActividade: id => run("Erro ao eliminar actividade", () => supabase.from("actividades").delete().eq("id", id).select("id"), true),
    setSetting: (chave, valor) =>
      run("Erro ao guardar configuração", () =>
        supabase.from("configuracoes").update({ valor }).eq("chave", chave).select("chave"), true),
    assinar: (mes, ano, etapa) =>
      run("Erro ao assinar", () => supabase.rpc("assinar_distribuicao", { p_mes: mes, p_ano: ano, p_etapa: etapa })),
    anularAssinatura: (mes, ano, etapa) =>
      run("Erro ao anular assinatura", () => supabase.rpc("anular_assinatura", { p_mes: mes, p_ano: ano, p_etapa: etapa })),
    submeter: (mes, ano) =>
      run("Erro ao submeter relatório", () => supabase.rpc("submeter_distribuicao", { p_mes: mes, p_ano: ano })),
    registarExportacao: async (tipo, registos) => {
      const { error } = await supabase.rpc("registar_exportacao", { p_tipo: tipo, p_registos: registos });
      if (error) console.warn("Falha ao registar exportação", error);
    },
    importarMilitantes: async linhas => {
      const res = await inserirEmLote("militantes", linhas, m => ({ ...militanteToRow(m), consentimento_em: m.consentimentoEm ?? null }));
      await supabase.rpc("registar_importacao", { p_tipo: "militantes", p_registos: res.gravados, p_rejeitados: res.falhas.length });
      await reload();
      return res;
    },
    importarQuotas: async linhas => {
      const res = await inserirEmLote("quotas", linhas, q => ({
        militante_id: q.militanteId, mes: q.mes, ano: q.ano, valor: q.valor, data_pagamento: q.dataPagamento,
      }));
      await supabase.rpc("registar_importacao", { p_tipo: "quotas", p_registos: res.gravados, p_rejeitados: res.falhas.length });
      await reload();
      return res;
    },
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData tem de ser usado dentro de <DataProvider>.");
  return ctx;
}
