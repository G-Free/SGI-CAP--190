/**
 * Módulo de Auditoria (só Administrador): consulta de public.audit_log.
 * Filtros por área, operação, utilizador e período; detalhe antes/depois;
 * exportação CSV (que também fica registada).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Download, RefreshCw, ScrollText } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { buildCsv, downloadCsv } from "../../lib/csv";
import { todayISO } from "../../lib/dates";
import {
  ROTULO_OPERACAO, ROTULO_TABELA, descreverOperacao, diferencas, formatarValor, resumir,
} from "../../lib/auditoria";
import { useData } from "../../data/DataProvider";
import type { RegistoAuditoria } from "../../types";

const POR_PAGINA = 50;

interface Filtros {
  tabela: string;
  operacao: string;
  utilizador: string;
  de: string;
  ate: string;
}

const FILTROS_INICIAIS: Filtros = { tabela: "", operacao: "", utilizador: "", de: "", ate: "" };

export function AuditoriaView() {
  const { registarExportacao } = useData();
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIAIS);
  const [pagina, setPagina] = useState(0);
  const [registos, setRegistos] = useState<RegistoAuditoria[]>([]);
  const [total, setTotal] = useState(0);
  const [aCarregar, setACarregar] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  const [nomes, setNomes] = useState<Map<string, string>>(new Map());

  // Nomes dos utilizadores (o Administrador lê todos os perfis)
  useEffect(() => {
    void supabase.from("profiles").select("id,nome").then(({ data }) => {
      setNomes(new Map((data ?? []).map((p: { id: string; nome: string }) => [p.id, p.nome])));
    });
  }, []);

  const consulta = useCallback((f: Filtros) => {
    let q = supabase.from("audit_log").select("*", { count: "exact" }).order("ocorrido_em", { ascending: false });
    if (f.tabela) q = q.eq("tabela", f.tabela);
    if (f.operacao) q = q.eq("operacao", f.operacao);
    if (f.utilizador) q = q.eq("utilizador", f.utilizador);
    if (f.de) q = q.gte("ocorrido_em", `${f.de}T00:00:00`);
    if (f.ate) q = q.lte("ocorrido_em", `${f.ate}T23:59:59.999`);
    return q;
  }, []);

  const carregar = useCallback(async () => {
    setACarregar(true);
    const { data, count, error } = await consulta(filtros).range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
    if (error) setErro(mensagemErro(error));
    else {
      setErro(null);
      setRegistos((data ?? []) as RegistoAuditoria[]);
      setTotal(count ?? 0);
    }
    setACarregar(false);
  }, [consulta, filtros, pagina]);

  useEffect(() => { void carregar(); }, [carregar]);

  const nomeDe = (id: string | null) => (id ? nomes.get(id) ?? `${id.slice(0, 8)}…` : "Sistema");
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const definir = (k: keyof Filtros, v: string) => { setFiltros(f => ({ ...f, [k]: v })); setPagina(0); };

  const exportar = async () => {
    const { data, error } = await consulta(filtros).range(0, 4999);
    if (error) { setErro(mensagemErro(error)); return; }
    const linhas = (data ?? []) as RegistoAuditoria[];
    const rows = linhas.map(r => [
      new Date(r.ocorrido_em).toISOString(),
      nomeDe(r.utilizador),
      ROTULO_TABELA[r.tabela] ?? r.tabela,
      descreverOperacao(r),
      resumir(r),
      diferencas(r).map(d => `${d.campo}: ${formatarValor(d.antes)} → ${formatarValor(d.depois)}`).join(" | "),
    ]);
    downloadCsv(`auditoria_cap190_${todayISO()}.csv`, buildCsv(["Data/hora (UTC)", "Utilizador", "Área", "Operação", "Registo", "Alterações"], rows));
    void registarExportacao("auditoria_csv", rows.length);
  };

  const utilizadores = useMemo(() => Array.from(nomes.entries()).sort((a, b) => a[1].localeCompare(b[1])), [nomes]);
  const sel = "px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg bg-zinc-50 cursor-pointer w-full";

  return (
    <div className="space-y-6" id="auditoria-view">
      <div className="border-b border-zinc-200 pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-zinc-950 uppercase tracking-wide flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-red-700" /> Auditoria
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            Todas as criações, alterações, estornos, assinaturas, exportações e acções sobre contas. O registo não pode ser
            alterado nem apagado a partir da aplicação.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void carregar()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Actualizar
          </button>
          <button type="button" onClick={() => void exportar()} id="auditoria-exportar"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
            <Download className="w-4 h-4" /> Exportar (CSV)
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3" id="auditoria-filtros">
        <label className="space-y-1"><span className="text-[10px] font-extrabold text-zinc-400 uppercase block">Área</span>
          <select value={filtros.tabela} onChange={e => definir("tabela", e.target.value)} className={sel} id="auditoria-filtro-tabela">
            <option value="">Todas</option>
            {Object.entries(ROTULO_TABELA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
        <label className="space-y-1"><span className="text-[10px] font-extrabold text-zinc-400 uppercase block">Operação</span>
          <select value={filtros.operacao} onChange={e => definir("operacao", e.target.value)} className={sel} id="auditoria-filtro-operacao">
            <option value="">Todas</option>
            {Object.entries(ROTULO_OPERACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
        <label className="space-y-1"><span className="text-[10px] font-extrabold text-zinc-400 uppercase block">Utilizador</span>
          <select value={filtros.utilizador} onChange={e => definir("utilizador", e.target.value)} className={sel}>
            <option value="">Todos</option>
            {utilizadores.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select></label>
        <label className="space-y-1"><span className="text-[10px] font-extrabold text-zinc-400 uppercase block">De</span>
          <input type="date" value={filtros.de} onChange={e => definir("de", e.target.value)} className={sel} /></label>
        <label className="space-y-1"><span className="text-[10px] font-extrabold text-zinc-400 uppercase block">Até</span>
          <input type="date" value={filtros.ate} onChange={e => definir("ate", e.target.value)} className={sel} /></label>
        <div className="flex items-end">
          <button type="button" onClick={() => { setFiltros(FILTROS_INICIAIS); setPagina(0); }}
            className="w-full px-3 py-2 text-xs font-black border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">Limpar filtros</button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden">
        {erro && <p className="p-4 text-xs font-bold text-red-700">{erro}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-xs" id="tabela-auditoria">
            <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
              <tr>
                <th className="w-8" />
                <th className="text-left py-3 px-3">Data / hora</th>
                <th className="text-left py-3 px-3">Utilizador</th>
                <th className="text-left py-3 px-3">Área</th>
                <th className="text-left py-3 px-3">Operação</th>
                <th className="text-left py-3 px-3">Registo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {!aCarregar && registos.length === 0 && (
                <tr><td colSpan={6} className="py-8 text-center text-zinc-400 font-bold">Sem registos para estes filtros.</td></tr>
              )}
              {registos.map(r => {
                const alteracoes = diferencas(r);
                const expandido = aberto === r.id;
                return (
                  <React.Fragment key={r.id}>
                    <tr className="hover:bg-zinc-50 cursor-pointer" onClick={() => setAberto(expandido ? null : r.id)} id={`auditoria-${r.id}`}>
                      <td className="pl-3 text-zinc-400">{expandido ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                        {new Date(r.ocorrido_em).toLocaleString("pt-AO", { dateStyle: "short", timeStyle: "medium" })}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-zinc-800">{nomeDe(r.utilizador)}</td>
                      <td className="py-2.5 px-3 text-zinc-600">{ROTULO_TABELA[r.tabela] ?? r.tabela}</td>
                      <td className="py-2.5 px-3"><Etiqueta texto={descreverOperacao(r)} /></td>
                      <td className="py-2.5 px-3 text-zinc-700 max-w-[360px] truncate" title={resumir(r)}>{resumir(r)}</td>
                    </tr>
                    {expandido && (
                      <tr className="bg-zinc-50/70">
                        <td />
                        <td colSpan={5} className="py-3 px-3">
                          {alteracoes.length === 0 ? (
                            <p className="text-[11px] text-zinc-400 font-bold">Sem campos alterados a mostrar.</p>
                          ) : (
                            <table className="text-[11px] w-full max-w-3xl">
                              <thead><tr className="text-zinc-400 uppercase text-[9px]"><th className="text-left py-1 pr-4">Campo</th><th className="text-left py-1 pr-4">Antes</th><th className="text-left py-1">Depois</th></tr></thead>
                              <tbody>
                                {alteracoes.map(a => (
                                  <tr key={a.campo} className="border-t border-zinc-200/60">
                                    <td className="py-1 pr-4 font-mono font-bold text-zinc-700">{a.campo}</td>
                                    <td className="py-1 pr-4 text-red-700 break-all">{formatarValor(a.antes)}</td>
                                    <td className="py-1 text-emerald-700 break-all">{formatarValor(a.depois)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="bg-zinc-50 px-4 py-3 border-t border-zinc-100 flex items-center justify-between text-xs font-bold text-zinc-500">
          <span>{total} registos · página {pagina + 1} de {paginas}</span>
          <div className="flex gap-2">
            <button type="button" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)}
              className="px-3 py-1 border border-zinc-300 rounded bg-white disabled:opacity-40 cursor-pointer">Anterior</button>
            <button type="button" disabled={pagina + 1 >= paginas} onClick={() => setPagina(p => p + 1)}
              className="px-3 py-1 border border-zinc-300 rounded bg-white disabled:opacity-40 cursor-pointer">Seguinte</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Etiqueta({ texto }: { texto: string }) {
  const cor =
    /Estorno|Eliminação|anulada|reposto|reposta/.test(texto) ? "bg-red-50 text-red-700 border-red-200" :
    /Exportação/.test(texto) ? "bg-blue-50 text-blue-700 border-blue-200" :
    /Criação|criada|Assinatura|Submissão/.test(texto) ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
    "bg-amber-50 text-amber-700 border-amber-200";
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${cor}`}>{texto}</span>;
}
