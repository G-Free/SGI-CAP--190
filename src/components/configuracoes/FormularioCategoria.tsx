/** Formulário genérico de uma categoria: campos pelos metadados, guardar/cancelar, predefinidos e alterações críticas. */
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Clock, Loader2, RotateCcw, Save, ShieldAlert, Undo2 } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { igual, textoValor, validarValor, type MetaConfiguracao } from "../../lib/configValidacao";
import { dataHora, ORIGEM, type Contexto } from "./tipos";

function Campo({ m, valor, onChange, disabled }: { m: MetaConfiguracao; valor: unknown; onChange: (v: unknown) => void; disabled: boolean }) {
  const id = `cfg-${m.chave}`;
  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white disabled:bg-zinc-50";
  switch (m.tipo) {
    case "booleano":
      return (
        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input id={id} type="checkbox" checked={valor === true} disabled={disabled} onChange={e => onChange(e.target.checked)} />
          {valor === true ? "Sim" : "Não"}
        </label>
      );
    case "numero":
      return <input id={id} type="number" className={inp} disabled={disabled} value={typeof valor === "number" ? valor : ""}
        min={m.validacao?.min} max={m.validacao?.max} onChange={e => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
    case "lista":
      return (
        <select id={id} className={inp} disabled={disabled} value={String(valor ?? "")} onChange={e => onChange(e.target.value)}>
          {(m.opcoes ?? []).map(o => <option key={o} value={o}>{o === "automatico" ? "automático" : o}</option>)}
        </select>
      );
    case "texto_longo":
      return <textarea id={id} className={`${inp} h-20`} disabled={disabled} maxLength={m.validacao?.max} value={String(valor ?? "")} onChange={e => onChange(e.target.value)} />;
    case "mes":
      return <input id={id} type="month" className={inp} disabled={disabled} value={String(valor ?? "")} onChange={e => onChange(e.target.value)} />;
    case "json":
      return <pre className="text-[10px] bg-zinc-50 border border-zinc-200 rounded p-2 overflow-x-auto max-h-32">{JSON.stringify(valor, null, 1)}</pre>;
    default:
      return <input id={id} type={m.tipo === "email" ? "email" : m.tipo === "url" ? "url" : m.tipo === "telefone" ? "tel" : "text"} className={inp}
        disabled={disabled} maxLength={m.validacao?.max} value={String(valor ?? "")} onChange={e => onChange(e.target.value)} />;
  }
}

export function FormularioCategoria({ ctx, categoria, chaves, destaque }: {
  ctx: Contexto; categoria?: string; chaves?: string[]; destaque?: string | null;
}) {
  const metas = useMemo(
    () => ctx.metas.filter(m => (categoria ? m.categoria === categoria : true) && (!chaves || chaves.includes(m.chave)))
      .sort((a, b) => a.ordem - b.ordem),
    [ctx.metas, categoria, chaves],
  );
  const [rascunho, setRascunho] = useState<Record<string, unknown>>({});
  const [motivo, setMotivo] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [historicoDe, setHistoricoDe] = useState<string | null>(null);
  useEffect(() => { setRascunho({}); setConfirmar(false); }, [categoria]);
  useEffect(() => {
    if (destaque) document.getElementById(`linha-${destaque}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [destaque]);

  const alteradas = metas.filter(m => m.chave in rascunho && !igual(rascunho[m.chave], m.valor));
  const erros = Object.fromEntries(alteradas.map(m => [m.chave, validarValor(m, rascunho[m.chave])]).filter(([, e]) => e));
  const criticas = alteradas.filter(m => m.critico);
  const pendentePor = (chave: string) => ctx.pendentes.find(p => p.chave === chave && p.estado === "PENDENTE");

  const guardar = async () => {
    if (Object.keys(erros).length) return;
    if (criticas.length && !confirmar) { setConfirmar(true); return; }
    setAGuardar(true);
    const resultados: string[] = [];
    let falhou = false;
    for (const m of alteradas) {
      const { data, error } = await supabase.rpc("definir_configuracao", { p_chave: m.chave, p_valor: rascunho[m.chave], p_motivo: motivo || null });
      if (error) {
        falhou = true;
        ctx.notify({ type: "error", title: `Não guardado: ${m.titulo}`, message: mensagemErro(error) });
      } else resultados.push(data === "PENDENTE" ? `${m.titulo} (aguarda aprovação)` : m.titulo);
    }
    setAGuardar(false);
    if (resultados.length) ctx.notify({ type: "success", title: "Configurações guardadas", message: resultados.join("; ") });
    if (!falhou) { setRascunho({}); setMotivo(""); setConfirmar(false); }
    await ctx.recarregar();
  };

  const restaurar = async (m: MetaConfiguracao) => {
    const { data, error } = await supabase.rpc("restaurar_predefinido", { p_chave: m.chave, p_motivo: null });
    if (error) ctx.notify({ type: "error", title: "Não restaurado", message: mensagemErro(error) });
    else ctx.notify({ type: "success", title: "Valor predefinido", message: `${m.titulo}: ${data === "PENDENTE" ? "aguarda aprovação" : data === "SEM_ALTERACAO" ? "já estava no predefinido" : "restaurado"}.` });
    await ctx.recarregar();
  };

  if (metas.length === 0) return null;
  return (
    <div className="bg-white rounded-lg border border-zinc-200 shadow-sm" id={`form-${categoria ?? "parametros"}`}>
      <div className="divide-y divide-zinc-100">
        {metas.map(m => {
          const valor = m.chave in rascunho ? rascunho[m.chave] : m.valor;
          const mudou = m.chave in rascunho && !igual(rascunho[m.chave], m.valor);
          const pend = pendentePor(m.chave);
          const historico = ctx.versoes.filter(v => v.chave === m.chave).slice(0, 5);
          return (
            <div key={m.chave} id={`linha-${m.chave}`} className={`p-4 grid md:grid-cols-[1fr_1.2fr] gap-3 ${destaque === m.chave ? "bg-yellow-50" : ""}`}>
              <div>
                <p className="text-xs font-black text-zinc-900 flex flex-wrap items-center gap-1.5">
                  {m.titulo}
                  {m.critico && <span className="text-[9px] font-black uppercase bg-red-100 text-red-800 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5"><ShieldAlert className="w-3 h-3" />crítico</span>}
                  {mudou && <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">por guardar</span>}
                </p>
                {m.descricao && <p className="text-[11px] text-zinc-500 mt-0.5">{m.descricao}</p>}
                <p className="text-[10px] text-zinc-400 font-mono mt-1">{m.chave} · actualizado {dataHora(m.updated_at)}</p>
                {pend && (
                  <p className="text-[11px] font-bold text-amber-800 mt-1 flex items-center gap-1"><Clock className="w-3 h-3" />
                    Pendente: {textoValor(pend.valor_proposto)} (proposto por {ctx.nomes[pend.proposto_por] ?? "—"})</p>
                )}
              </div>
              <div className="space-y-1.5">
                {m.gerido_em ? (
                  <div className="text-xs">
                    <p className="text-zinc-600">Gerido no seu próprio ecrã.</p>
                    <button type="button" onClick={() => ctx.irPara(m.gerido_em as never)} className="text-[11px] font-black text-red-700 cursor-pointer">Abrir {m.gerido_em.toLowerCase()} →</button>
                  </div>
                ) : (
                  <Campo m={m} valor={valor} disabled={!ctx.podeGerir || !!pend} onChange={v => setRascunho(r => ({ ...r, [m.chave]: v }))} />
                )}
                {erros[m.chave] && <p className="text-[11px] font-bold text-red-700" role="alert">{erros[m.chave]}</p>}
                <div className="flex flex-wrap gap-3 text-[10px] font-black text-zinc-500">
                  {ctx.podeGerir && !m.gerido_em && m.valor_predefinido !== null && !igual(m.valor, m.valor_predefinido) && !pend && (
                    <button type="button" onClick={() => void restaurar(m)} className="flex items-center gap-1 hover:text-zinc-900 cursor-pointer" id={`restaurar-${m.chave}`}>
                      <RotateCcw className="w-3 h-3" /> Predefinido ({textoValor(m.valor_predefinido)})
                    </button>
                  )}
                  {mudou && (
                    <button type="button" onClick={() => setRascunho(r => { const n = { ...r }; delete n[m.chave]; return n; })} className="flex items-center gap-1 hover:text-zinc-900 cursor-pointer">
                      <Undo2 className="w-3 h-3" /> Desfazer
                    </button>
                  )}
                  {historico.length > 0 && (
                    <button type="button" onClick={() => setHistoricoDe(h => (h === m.chave ? null : m.chave))} className="hover:text-zinc-900 cursor-pointer">
                      Histórico ({ctx.versoes.filter(v => v.chave === m.chave).length})
                    </button>
                  )}
                </div>
                {historicoDe === m.chave && (
                  <ul className="text-[10px] text-zinc-600 bg-zinc-50 border border-zinc-200 rounded p-2 space-y-0.5">
                    {historico.map(v => (
                      <li key={v.id}>{dataHora(v.alterado_em)} · {textoValor(v.valor_anterior)} → <strong>{textoValor(v.valor_novo)}</strong> · {ctx.nomes[v.alterado_por ?? ""] ?? "—"} · {ORIGEM[v.origem] ?? v.origem}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {ctx.podeGerir && alteradas.length > 0 && (
        <div className="sticky bottom-0 bg-white border-t border-zinc-200 p-4 space-y-3 rounded-b-lg" id="barra-guardar">
          {confirmar && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2" id="confirmacao-critica">
              <p className="text-xs font-black text-red-900 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Alterações críticas</p>
              <ul className="text-[11px] text-red-900 list-disc pl-5">
                {criticas.map(m => <li key={m.chave}>{m.titulo}: {textoValor(m.valor)} → <strong>{textoValor(rascunho[m.chave])}</strong></li>)}
              </ul>
              <p className="text-[11px] text-red-900">Se houver outro aprovador, ficam pendentes até serem aprovadas. Indique o motivo:</p>
              <textarea className="w-full text-xs border border-red-200 rounded p-2" maxLength={500} value={motivo} onChange={e => setMotivo(e.target.value)} id="motivo-critico" />
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-zinc-700">{alteradas.length} alteração(ões) por guardar</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setRascunho({}); setConfirmar(false); }} className="px-3 py-2 text-xs font-black bg-zinc-100 rounded-lg cursor-pointer" id="cancelar-config">Cancelar</button>
              <button type="button" onClick={() => void guardar()} disabled={aGuardar || Object.keys(erros).length > 0 || (confirmar && motivo.trim().length < 5)} id="guardar-config"
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer">
                {aGuardar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {confirmar ? "Confirmar e guardar" : "Guardar alterações"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
