import React, { useMemo, useRef, useState } from "react";
import { Check, Download, RotateCcw, Upload, X } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { buildCsv, downloadCsv } from "../../lib/csv";
import { CATEGORIAS, igual, textoValor, validarValor } from "../../lib/configValidacao";
import { todayISO } from "../../lib/dates";
import { dataHora, ORIGEM, type Contexto } from "./tipos";

const POR_PAGINA = 25;

export function Historico({ ctx }: { ctx: Contexto }) {
  const [filtros, setFiltros] = useState({ categoria: "", utilizador: "", desde: "", ate: "", criticas: false, texto: "" });
  const [pagina, setPagina] = useState(0);
  const [importacao, setImportacao] = useState<{ chave: string; titulo: string; de: unknown; para: unknown; erro: string | null }[] | null>(null);
  const ficheiro = useRef<HTMLInputElement>(null);
  const meta = (chave: string) => ctx.metas.find(m => m.chave === chave);

  const versoes = useMemo(() => ctx.versoes.filter(v => {
    const m = meta(v.chave);
    if (filtros.categoria && m?.categoria !== filtros.categoria) return false;
    if (filtros.utilizador && v.alterado_por !== filtros.utilizador) return false;
    if (filtros.desde && v.alterado_em.slice(0, 10) < filtros.desde) return false;
    if (filtros.ate && v.alterado_em.slice(0, 10) > filtros.ate) return false;
    if (filtros.criticas && !m?.critico) return false;
    if (filtros.texto && !`${v.chave} ${m?.titulo ?? ""}`.toLowerCase().includes(filtros.texto.toLowerCase())) return false;
    return true;
  }), [ctx.versoes, filtros]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendentes = ctx.pendentes.filter(p => p.estado === "PENDENTE");
  const decididas = ctx.pendentes.filter(p => p.estado !== "PENDENTE").slice(0, 20);
  const autores = Array.from(new Set(ctx.versoes.map(v => v.alterado_por).filter(Boolean))) as string[];

  const rpc = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) ctx.notify({ type: "error", title: "Operação recusada", message: mensagemErro(error) });
    else ctx.notify({ type: "success", title: ok, message: data === "PENDENTE" ? "Aguarda aprovação de outro utilizador." : "" });
    await ctx.recarregar();
  };

  const exportarCsv = () => {
    downloadCsv(`historico_configuracoes_${todayISO()}.csv`, buildCsv(
      ["Data/hora", "Categoria", "Parâmetro", "Chave", "Valor anterior", "Novo valor", "Utilizador", "Origem", "Motivo", "Aprovado por"],
      versoes.map(v => [dataHora(v.alterado_em), CATEGORIAS.find(c => c.id === meta(v.chave)?.categoria)?.nome ?? "", meta(v.chave)?.titulo ?? "",
        v.chave, textoValor(v.valor_anterior), textoValor(v.valor_novo), ctx.nomes[v.alterado_por ?? ""] ?? v.alterado_por ?? "",
        ORIGEM[v.origem] ?? v.origem, v.motivo ?? "", ctx.nomes[v.aprovado_por ?? ""] ?? v.aprovado_por ?? ""]),
    ));
  };

  const exportarJson = () => {
    const dados = {
      aplicacao: "SGI CAP-190", exportado_em: new Date().toISOString(), versao: __APP_VERSION__,
      configuracoes: Object.fromEntries(ctx.metas.filter(m => !m.gerido_em).map(m => [m.chave, m.valor])),
      funcionalidades: ctx.funcionalidades.map(({ codigo, activo, experimental }) => ({ codigo, activo, experimental })),
      listas: ctx.listas.map(({ lista, valor, ordem, activo }) => ({ lista, valor, ordem, activo })),
    };
    const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `configuracoes_sgi_${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const lerImportacao = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 1024 * 1024) throw new Error("Ficheiro demasiado grande.");
      const j = JSON.parse(await f.text()) as { configuracoes?: Record<string, unknown> };
      if (!j.configuracoes || typeof j.configuracoes !== "object") throw new Error("O ficheiro não tem a secção «configuracoes».");
      const linhas = Object.entries(j.configuracoes).flatMap(([chave, para]) => {
        const m = meta(chave);
        if (!m || m.gerido_em || igual(m.valor, para)) return [];
        return [{ chave, titulo: m.titulo, de: m.valor, para, erro: validarValor(m, para) }];
      });
      setImportacao(linhas);
    } catch (e) {
      ctx.notify({ type: "error", title: "Importação inválida", message: (e as Error).message });
    } finally {
      if (ficheiro.current) ficheiro.current.value = "";
    }
  };

  const aplicarImportacao = async () => {
    if (!importacao) return;
    let ok = 0; let pend = 0;
    for (const l of importacao.filter(x => !x.erro)) {
      const { data, error } = await supabase.rpc("definir_configuracao", { p_chave: l.chave, p_valor: l.para, p_motivo: "Importação de configurações" });
      if (error) ctx.notify({ type: "error", title: `Não importado: ${l.titulo}`, message: mensagemErro(error) });
      else if (data === "PENDENTE") pend++; else ok++;
    }
    ctx.notify({ type: "success", title: "Importação concluída", message: `${ok} aplicada(s), ${pend} a aguardar aprovação.` });
    setImportacao(null);
    await ctx.recarregar();
  };

  const sel = "text-xs font-semibold border border-zinc-300 rounded-lg px-2 py-1.5 bg-white";
  const visiveis = versoes.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  return (
    <div className="space-y-6" id="historico-configuracoes">
      {/* Aprovações */}
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-4 space-y-3" id="aprovacoes">
        <h3 className="text-sm font-black text-zinc-900">Alterações críticas pendentes ({pendentes.length})</h3>
        {pendentes.length === 0 && <p className="text-xs text-zinc-500">Nenhuma alteração à espera de aprovação.</p>}
        {pendentes.map(p => {
          const proprio = p.proposto_por === ctx.user.id;
          return (
            <div key={p.id} className="border border-amber-200 bg-amber-50 rounded-lg p-3 text-xs space-y-1" id={`pendente-${p.chave}`}>
              <p className="font-black">{meta(p.chave)?.titulo ?? p.chave}: {textoValor(p.valor_actual)} → {textoValor(p.valor_proposto)}</p>
              <p className="text-zinc-600">Proposto por {ctx.nomes[p.proposto_por] ?? "—"} em {dataHora(p.proposto_em)}{p.motivo && ` · Motivo: ${p.motivo}`}</p>
              <div className="flex gap-2 pt-1">
                {ctx.podeAprovar && !proprio && (
                  <>
                    <button type="button" onClick={() => void rpc("decidir_alteracao_configuracao", { p_id: p.id, p_aprovar: true, p_comentario: null }, "Alteração aprovada")} id={`aprovar-${p.chave}`}
                      className="flex items-center gap-1 px-3 py-1.5 font-black text-white bg-green-700 rounded-lg cursor-pointer"><Check className="w-3.5 h-3.5" /> Aprovar</button>
                    <button type="button" onClick={() => void rpc("decidir_alteracao_configuracao", { p_id: p.id, p_aprovar: false, p_comentario: null }, "Alteração rejeitada")}
                      className="flex items-center gap-1 px-3 py-1.5 font-black text-white bg-red-700 rounded-lg cursor-pointer"><X className="w-3.5 h-3.5" /> Rejeitar</button>
                  </>
                )}
                {(proprio || ctx.podeAprovar) && (
                  <button type="button" onClick={() => void rpc("cancelar_alteracao_configuracao", { p_id: p.id }, "Alteração cancelada")}
                    className="px-3 py-1.5 font-black bg-white border border-zinc-300 rounded-lg cursor-pointer">Cancelar proposta</button>
                )}
                {proprio && !ctx.podeAprovar && <span className="text-zinc-500 self-center">Aguarda outro aprovador.</span>}
                {proprio && ctx.podeAprovar && <span className="text-zinc-500 self-center">Foi proposta por si: tem de ser aprovada por outro utilizador.</span>}
              </div>
            </div>
          );
        })}
        {decididas.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer font-bold text-zinc-600">Decisões recentes</summary>
            <ul className="mt-2 space-y-0.5 text-zinc-600">
              {decididas.map(p => <li key={p.id}>{dataHora(p.decidido_em)} · {meta(p.chave)?.titulo ?? p.chave} → {textoValor(p.valor_proposto)} · <strong>{p.estado.toLowerCase()}</strong> por {ctx.nomes[p.decidido_por ?? ""] ?? "—"}</li>)}
            </ul>
          </details>
        )}
      </section>

      {/* Versões */}
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-zinc-100 flex flex-wrap gap-2 items-center">
          <select className={sel} value={filtros.categoria} onChange={e => { setFiltros(f => ({ ...f, categoria: e.target.value })); setPagina(0); }} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            {CATEGORIAS.filter(c => ctx.metas.some(m => m.categoria === c.id)).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <select className={sel} value={filtros.utilizador} onChange={e => { setFiltros(f => ({ ...f, utilizador: e.target.value })); setPagina(0); }} aria-label="Utilizador">
            <option value="">Todos os utilizadores</option>
            {autores.map(a => <option key={a} value={a}>{ctx.nomes[a] ?? a.slice(0, 8)}</option>)}
          </select>
          <input type="date" className={sel} value={filtros.desde} onChange={e => setFiltros(f => ({ ...f, desde: e.target.value }))} aria-label="Desde" />
          <input type="date" className={sel} value={filtros.ate} onChange={e => setFiltros(f => ({ ...f, ate: e.target.value }))} aria-label="Até" />
          <label className="text-xs font-bold flex items-center gap-1"><input type="checkbox" checked={filtros.criticas} onChange={e => setFiltros(f => ({ ...f, criticas: e.target.checked }))} /> Só críticas</label>
          <input className={`${sel} flex-1 min-w-32`} placeholder="Parâmetro" value={filtros.texto} onChange={e => setFiltros(f => ({ ...f, texto: e.target.value }))} aria-label="Pesquisar parâmetro" />
          <button type="button" onClick={exportarCsv} className="flex items-center gap-1 px-3 py-1.5 text-xs font-black border border-zinc-300 rounded-lg bg-white cursor-pointer"><Download className="w-3.5 h-3.5" /> CSV</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs" id="tabela-versoes">
            <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
              <tr><th className="text-left py-2 px-3">Data</th><th className="text-left py-2 px-3">Parâmetro</th><th className="text-left py-2 px-3">Antes</th><th className="text-left py-2 px-3">Depois</th><th className="text-left py-2 px-3">Utilizador / origem</th><th className="py-2 px-3" /></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visiveis.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-zinc-400 font-bold">Sem alterações.</td></tr>}
              {visiveis.map(v => {
                const m = meta(v.chave);
                return (
                  <tr key={v.id}>
                    <td className="py-2 px-3 whitespace-nowrap font-mono text-zinc-500">{dataHora(v.alterado_em)}</td>
                    <td className="py-2 px-3"><span className="font-bold block">{m?.titulo ?? v.chave}</span>{m?.critico && <span className="text-[9px] font-black text-red-700 uppercase">crítico</span>}</td>
                    <td className="py-2 px-3 text-zinc-500 max-w-48 truncate" title={textoValor(v.valor_anterior)}>{textoValor(v.valor_anterior)}</td>
                    <td className="py-2 px-3 font-bold max-w-48 truncate" title={textoValor(v.valor_novo)}>{textoValor(v.valor_novo)}</td>
                    <td className="py-2 px-3">{ctx.nomes[v.alterado_por ?? ""] ?? "—"}<span className="block text-[10px] text-zinc-400">{ORIGEM[v.origem] ?? v.origem}{v.aprovado_por && ` · aprovado por ${ctx.nomes[v.aprovado_por] ?? "—"}`}{v.motivo && ` · ${v.motivo}`}</span></td>
                    <td className="py-2 px-3 text-right">
                      {ctx.podeGerir && m && !m.gerido_em && v.valor_anterior !== null && !igual(m.valor, v.valor_anterior) && (
                        <button type="button" title="Repor o valor anterior" aria-label="Repor valor anterior" id={`restaurar-versao-${v.id}`}
                          onClick={() => { if (window.confirm(`Repor «${m.titulo}» para ${textoValor(v.valor_anterior)}?`)) void rpc("restaurar_versao_configuracao", { p_versao: v.id, p_motivo: null }, "Versão reposta"); }}
                          className="text-zinc-500 hover:text-zinc-900 cursor-pointer"><RotateCcw className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {versoes.length > POR_PAGINA && (
          <div className="flex items-center justify-end gap-2 p-3 text-xs font-bold text-zinc-600">
            <button type="button" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)} className="px-2 py-1 border rounded disabled:opacity-40 cursor-pointer">‹</button>
            {pagina + 1} / {Math.ceil(versoes.length / POR_PAGINA)}
            <button type="button" disabled={(pagina + 1) * POR_PAGINA >= versoes.length} onClick={() => setPagina(p => p + 1)} className="px-2 py-1 border rounded disabled:opacity-40 cursor-pointer">›</button>
          </div>
        )}
      </section>

      {/* Exportar / importar */}
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-4 space-y-3">
        <h3 className="text-sm font-black text-zinc-900">Exportar e importar configurações</h3>
        <p className="text-xs text-zinc-600">O ficheiro JSON contém parâmetros, funcionalidades e listas (nunca chaves de API). Ao importar, só os parâmetros são aplicados, com a mesma validação; os críticos ficam pendentes de aprovação.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportarJson} id="exportar-config" className="flex items-center gap-1 px-3 py-2 text-xs font-black border border-zinc-300 rounded-lg bg-white cursor-pointer"><Download className="w-4 h-4" /> Exportar JSON</button>
          {ctx.podeGerir && (
            <label className="flex items-center gap-1 px-3 py-2 text-xs font-black border border-zinc-300 rounded-lg bg-white cursor-pointer">
              <Upload className="w-4 h-4" /> Importar JSON
              <input ref={ficheiro} type="file" accept="application/json,.json" className="sr-only" id="importar-config" onChange={e => void lerImportacao(e.target.files?.[0])} />
            </label>
          )}
        </div>
        {importacao && (
          <div className="border border-zinc-200 rounded-lg p-3 space-y-2" id="comparacao-importacao">
            <p className="text-xs font-black">Comparação com os valores actuais ({importacao.length} diferença(s))</p>
            <ul className="text-[11px] space-y-0.5">
              {importacao.map(l => <li key={l.chave} className={l.erro ? "text-red-700" : ""}>{l.titulo}: {textoValor(l.de)} → <strong>{textoValor(l.para)}</strong>{l.erro && ` — ignorado: ${l.erro}`}</li>)}
            </ul>
            <div className="flex gap-2">
              <button type="button" onClick={() => setImportacao(null)} className="px-3 py-1.5 text-xs font-black bg-zinc-100 rounded-lg cursor-pointer">Cancelar</button>
              <button type="button" disabled={!importacao.some(l => !l.erro)} onClick={() => void aplicarImportacao()} id="aplicar-importacao"
                className="px-3 py-1.5 text-xs font-black text-white bg-red-700 rounded-lg disabled:opacity-40 cursor-pointer">Aplicar {importacao.filter(l => !l.erro).length}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
