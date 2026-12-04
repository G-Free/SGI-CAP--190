/**
 * Central de Configurações: um único sítio para todos os parâmetros do SGI.
 * Reutiliza os módulos existentes (Utilizadores, Quotas, Comunicações, Auditoria)
 * e acrescenta parâmetros, funcionalidades, tabelas de referência, histórico,
 * aprovações e administração técnica.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Settings2 } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { usePode } from "../../auth/sessao";
import { useConfigContexto } from "../../config/ConfigProvider";
import { CATEGORIAS, type MetaConfiguracao } from "../../lib/configValidacao";
import { FormularioCategoria } from "./FormularioCategoria";
import { Funcionalidades, estadoFuncionalidade } from "./Funcionalidades";
import { TabelasReferencia } from "./TabelasReferencia";
import { Historico } from "./Historico";
import { Integracoes, ManutencaoTecnica, Regional, ResumoAcessos, ResumoComunicacoes, ResumoNegocio, useIntegridade } from "./Tecnico";
import { dataHora, type Contexto, type Funcionalidade, type ItemLista, type Notify, type Pendente, type Versao } from "./tipos";
import type { ActiveTab, UserSession } from "../../types";

export function ConfiguracoesView({ userSession, onAddNotification, onNavigate }: {
  userSession: UserSession; onAddNotification: Notify; onNavigate: (t: ActiveTab) => void;
}) {
  const pode = usePode();
  const sessaoConfig = useConfigContexto();
  const [categoria, setCategoria] = useState("inicio");
  const [pesquisa, setPesquisa] = useState("");
  const [destaque, setDestaque] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [dados, setDados] = useState<Omit<Contexto, "user" | "podeGerir" | "podeAprovar" | "recarregar" | "notify" | "irPara" | "abrirCategoria"> | null>(null);

  const recarregar = useCallback(async () => {
    const [c, v, p, f, l, pf, pr] = await Promise.all([
      supabase.from("configuracoes").select("*").order("ordem"),
      supabase.from("configuracoes_versoes").select("*").order("id", { ascending: false }).limit(500),
      supabase.from("alteracoes_configuracao").select("*").order("proposto_em", { ascending: false }).limit(100),
      supabase.from("funcionalidades").select("*").order("ordem"),
      supabase.from("listas_referencia").select("*"),
      supabase.from("perfis").select("id,nome").order("nome"),
      supabase.from("profiles").select("id,nome"),
    ]);
    const e = c.error ?? v.error ?? p.error ?? f.error ?? l.error;
    if (e) { setErro(mensagemErro(e)); return; }
    setErro(null);
    setDados({
      metas: (c.data ?? []) as MetaConfiguracao[],
      versoes: (v.data ?? []) as Versao[],
      pendentes: (p.data ?? []) as Pendente[],
      funcionalidades: (f.data ?? []) as Funcionalidade[],
      listas: (l.data ?? []) as ItemLista[],
      perfis: (pf.data ?? []) as { id: string; nome: string }[],
      nomes: Object.fromEntries(((pr.data ?? []) as { id: string; nome: string }[]).map(x => [x.id, x.nome])),
    });
    void sessaoConfig.recarregar();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void recarregar(); }, [recarregar]);

  const ctx: Contexto | null = dados && {
    ...dados, user: userSession, podeGerir: pode("configuracoes.gerir"), podeAprovar: pode("configuracoes.aprovar"),
    recarregar, notify: onAddNotification, irPara: onNavigate,
    abrirCategoria: (id: string) => { setCategoria(id); setDestaque(null); setPesquisa(""); },
  };

  const resultados = useMemo(() => {
    const t = pesquisa.trim().toLowerCase();
    if (!t || !dados) return [];
    const params = dados.metas.filter(m => `${m.titulo} ${m.descricao ?? ""} ${m.chave}`.toLowerCase().includes(t))
      .map(m => ({ id: m.chave, titulo: m.titulo, sub: CATEGORIAS.find(c => c.id === m.categoria)?.nome ?? m.categoria, categoria: m.categoria, chave: m.chave as string | null }));
    const cats = CATEGORIAS.filter(c => `${c.nome} ${c.descricao}`.toLowerCase().includes(t))
      .map(c => ({ id: `cat-${c.id}`, titulo: c.nome, sub: c.descricao, categoria: c.id, chave: null }));
    const funcs = dados.funcionalidades.filter(f => `${f.nome} ${f.descricao}`.toLowerCase().includes(t))
      .map(f => ({ id: `f-${f.codigo}`, titulo: f.nome, sub: "Funcionalidades", categoria: "funcionalidades", chave: null }));
    return [...cats, ...params, ...funcs].slice(0, 30);
  }, [pesquisa, dados]);

  const contagem = (id: string) => dados?.metas.filter(m => m.categoria === id).length ?? 0;
  const pendentes = dados?.pendentes.filter(p => p.estado === "PENDENTE").length ?? 0;

  return (
    <div className="space-y-5" id="configuracoes-view">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-zinc-900 uppercase tracking-tight flex items-center gap-2"><Settings2 className="w-6 h-6 text-red-700" /> Central de Configurações</h2>
          <p className="text-xs font-semibold text-zinc-500 mt-1">Todos os parâmetros, funcionalidades e dados de referência do SGI num só lugar.</p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={pesquisa} onChange={e => setPesquisa(e.target.value)} placeholder="Pesquisar configuração…" id="pesquisa-config"
            className="w-full text-xs font-semibold border border-zinc-300 rounded-lg pl-9 pr-3 py-2 bg-white" aria-label="Pesquisar configurações" />
          {resultados.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full bg-white border border-zinc-200 rounded-lg shadow-lg max-h-80 overflow-y-auto" id="resultados-pesquisa">
              {resultados.map(r => (
                <li key={r.id}>
                  <button type="button" className="w-full text-left px-3 py-2 hover:bg-zinc-50 cursor-pointer"
                    onClick={() => { setCategoria(r.categoria); setDestaque(r.chave); setPesquisa(""); }}>
                    <span className="block text-xs font-bold">{r.titulo}</span><span className="block text-[10px] text-zinc-500">{r.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {erro && <p className="text-xs font-bold text-red-700" role="alert">{erro}</p>}

      <div className="flex flex-col lg:flex-row gap-5">
        <nav className="lg:w-60 shrink-0 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1" aria-label="Categorias de configuração">
          {CATEGORIAS.map(c => (
            <button key={c.id} type="button" onClick={() => { setCategoria(c.id); setDestaque(null); }} id={`cat-${c.id}`}
              className={`text-left px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center justify-between gap-2 cursor-pointer ${
                categoria === c.id ? "bg-red-700 text-white" : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"}`}>
              {c.nome}
              {c.id === "historico" && pendentes > 0 && <span className="text-[9px] font-black bg-amber-400 text-zinc-900 rounded-full px-1.5">{pendentes}</span>}
              {contagem(c.id) > 0 && c.id !== "historico" && <span className={`text-[9px] ${categoria === c.id ? "text-white/70" : "text-zinc-400"}`}>{contagem(c.id)}</span>}
            </button>
          ))}
        </nav>

        <div className="flex-1 min-w-0 space-y-4">
          {!ctx && !erro && <p className="text-xs font-bold text-zinc-400">A carregar configurações…</p>}
          {ctx && (
            <>
              <div>
                <h3 className="text-base font-black text-zinc-900">{CATEGORIAS.find(c => c.id === categoria)?.nome}</h3>
                <p className="text-xs text-zinc-500">{CATEGORIAS.find(c => c.id === categoria)?.descricao}</p>
                {!ctx.podeGerir && categoria !== "inicio" && <p className="text-[11px] font-bold text-amber-700 mt-1">Só consulta: o seu perfil não pode alterar configurações.</p>}
              </div>
              {categoria === "inicio" && <Inicio ctx={ctx} />}
              {categoria === "geral" && <FormularioCategoria ctx={ctx} categoria="geral" destaque={destaque} />}
              {categoria === "acessos" && <ResumoAcessos ctx={ctx} />}
              {categoria === "negocio" && <><FormularioCategoria ctx={ctx} categoria="negocio" destaque={destaque} /><ResumoNegocio ctx={ctx} /></>}
              {categoria === "comunicacoes" && <ResumoComunicacoes ctx={ctx} />}
              {categoria === "regional" && <Regional ctx={ctx} />}
              {categoria === "aparencia" && <FormularioCategoria ctx={ctx} categoria="aparencia" destaque={destaque} />}
              {categoria === "seguranca" && (
                <>
                  <FormularioCategoria ctx={ctx} categoria="seguranca" destaque={destaque} />
                  <p className="text-[11px] text-zinc-500">
                    Protecção de dados (Lei n.º 22/11): consentimento obrigatório no registo de militantes, eliminação lógica com motivo, auditoria
                    de todas as operações e acesso mínimo por permissões — aplicados na base de dados e não desactiváveis.
                  </p>
                </>
              )}
              {categoria === "relatorios" && <FormularioCategoria ctx={ctx} categoria="relatorios" destaque={destaque} />}
              {categoria === "funcionalidades" && <Funcionalidades ctx={ctx} />}
              {categoria === "referencia" && <TabelasReferencia ctx={ctx} />}
              {categoria === "integracoes" && <Integracoes ctx={ctx} />}
              {categoria === "manutencao" && <><FormularioCategoria ctx={ctx} categoria="manutencao" destaque={destaque} /><ManutencaoTecnica ctx={ctx} /></>}
              {categoria === "historico" && <Historico ctx={ctx} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Indicador({ titulo, valor, nota, alerta, onClick, id }: { titulo: string; valor: React.ReactNode; nota?: string; alerta?: boolean; onClick?: () => void; id?: string }) {
  return (
    <button type="button" onClick={onClick} id={id} className={`text-left bg-white rounded-lg border p-4 shadow-sm ${onClick ? "cursor-pointer hover:border-red-300" : "cursor-default"} ${alerta ? "border-amber-300" : "border-zinc-200"}`}>
      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">{titulo}</p>
      <p className={`text-2xl font-black ${alerta ? "text-amber-700" : "text-zinc-900"}`}>{valor}</p>
      {nota && <p className="text-[10px] text-zinc-500 mt-0.5">{nota}</p>}
    </button>
  );
}

function Inicio({ ctx }: { ctx: Contexto }) {
  const { itens } = useIntegridade();
  const [canais, setCanais] = useState<number | null>(null);
  useEffect(() => { void supabase.from("canais_comunicacao").select("canal").eq("activo", true).then(({ data }) => setCanais(data ? data.length : null)); }, []);
  const semana = Date.now() - 7 * 86400000;
  const recentes = ctx.versoes.filter(v => new Date(v.alterado_em).getTime() > semana);
  const pend = ctx.pendentes.filter(p => p.estado === "PENDENTE");
  const funcs = ctx.funcionalidades.map(f => estadoFuncionalidade(f).rotulo);
  const manutencao = ctx.metas.find(m => m.chave === "modo_manutencao")?.valor === true;
  const problemas = (itens ?? []).filter(i => i.estado !== "ok");
  const editaveis = ctx.metas.filter(m => !m.gerido_em);
  const alteradas = editaveis.filter(m => m.valor_predefinido !== null && JSON.stringify(m.valor) !== JSON.stringify(m.valor_predefinido));
  const titulo = (chave: string) => ctx.metas.find(m => m.chave === chave)?.titulo ?? chave;

  return (
    <div className="space-y-4" id="inicio-config">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Indicador titulo="Estado geral" id="estado-geral" alerta={manutencao || problemas.some(p => p.estado === "erro")}
          valor={manutencao ? "Manutenção" : problemas.some(p => p.estado === "erro") ? "Atenção" : "Operacional"}
          nota={itens ? `${problemas.length} aviso(s) de integridade` : "A verificar…"} onClick={() => ctx.abrirCategoria("manutencao")} />
        <Indicador titulo="Configurações" valor={ctx.metas.length} nota={`${alteradas.length} diferente(s) do predefinido`} />
        <Indicador titulo="Funcionalidades activas" valor={`${funcs.filter(f => f === "Activa" || f === "Experimental").length}/${funcs.length}`}
          nota={`${funcs.filter(f => f === "Desactivada" || f === "Expirada").length} desactivada(s) · ${funcs.filter(f => f === "Agendada").length} agendada(s)`} onClick={() => ctx.abrirCategoria("funcionalidades")} />
        <Indicador titulo="Alterações pendentes" valor={pend.length} alerta={pend.length > 0} nota="Críticas a aguardar aprovação" onClick={() => ctx.abrirCategoria("historico")} id="indicador-pendentes" />
        <Indicador titulo="Alterações (7 dias)" valor={recentes.length} onClick={() => ctx.abrirCategoria("historico")} />
        <Indicador titulo="Integrações activas" valor={canais ?? "—"} nota="Canais de comunicação activos" onClick={() => ctx.abrirCategoria("integracoes")} />
        <Indicador titulo="Tabelas de referência" valor={ctx.listas.filter(l => l.activo).length} nota="Valores activos" onClick={() => ctx.abrirCategoria("referencia")} />
        <Indicador titulo="Perfis de acesso" valor={ctx.perfis.length} onClick={() => ctx.abrirCategoria("acessos")} />
      </div>
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-4">
        <h3 className="text-sm font-black text-zinc-900 mb-2">Alterações recentes</h3>
        {ctx.versoes.length === 0 && <p className="text-xs text-zinc-500">Ainda não há alterações registadas.</p>}
        <ul className="divide-y divide-zinc-100">
          {ctx.versoes.slice(0, 8).map(v => (
            <li key={v.id} className="py-1.5 text-xs flex justify-between gap-3">
              <span><strong>{titulo(v.chave)}</strong> <span className="text-zinc-500">por {ctx.nomes[v.alterado_por ?? ""] ?? "—"}</span></span>
              <span className="text-zinc-400 whitespace-nowrap">{dataHora(v.alterado_em)}</span>
            </li>
          ))}
        </ul>
      </section>
      {problemas.length > 0 && (
        <section className="bg-white rounded-lg border border-amber-200 shadow-sm p-4">
          <h3 className="text-sm font-black text-zinc-900 mb-2">A rever</h3>
          <ul className="text-xs space-y-1">{problemas.map(p => <li key={p.verificacao}><strong>{p.verificacao}</strong> — {p.detalhe}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
