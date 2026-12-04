import React, { useMemo, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { useData } from "../../data/DataProvider";
import type { Contexto, ItemLista } from "./tipos";

const LISTAS: { id: ItemLista["lista"]; nome: string; campo: "cargo" | "bairro" | "setor" | "zona" }[] = [
  { id: "cargos", nome: "Cargos", campo: "cargo" },
  { id: "bairros", nome: "Bairros", campo: "bairro" },
  { id: "sectores", nome: "Sectores", campo: "setor" },
  { id: "zonas", nome: "Zonas", campo: "zona" },
];

export function TabelasReferencia({ ctx }: { ctx: Contexto }) {
  const { militants } = useData();
  const [lista, setLista] = useState<ItemLista["lista"]>("cargos");
  const [novo, setNovo] = useState("");
  const [edicao, setEdicao] = useState<Record<string, Partial<ItemLista>>>({});
  const [pesquisa, setPesquisa] = useState("");
  const def = LISTAS.find(l => l.id === lista)!;

  const usos = useMemo(() => {
    const c: Record<string, number> = {};
    militants.forEach(m => {
      const v = String(m[def.campo] ?? "").trim().toLowerCase();
      if (v) c[v] = (c[v] ?? 0) + 1;
    });
    return c;
  }, [militants, def.campo]);

  const itens = ctx.listas.filter(i => i.lista === lista && (!pesquisa || i.valor.toLowerCase().includes(pesquisa.toLowerCase())))
    .sort((a, b) => a.ordem - b.ordem || a.valor.localeCompare(b.valor, "pt"));
  const semLista = Object.keys(usos).filter(v => !ctx.listas.some(i => i.lista === lista && i.valor.trim().toLowerCase() === v));

  const chamar = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { error } = await supabase.rpc(fn, args);
    if (error) ctx.notify({ type: "error", title: "Não guardado", message: mensagemErro(error) });
    else ctx.notify({ type: "success", title: ok, message: def.nome });
    await ctx.recarregar();
    return !error;
  };

  const inp = "text-xs font-semibold border border-zinc-300 rounded-lg px-2 py-1.5 bg-white disabled:bg-zinc-50";
  return (
    <div className="space-y-3" id="tabelas-referencia">
      <p className="text-xs text-zinc-600">
        Listas usadas nos formulários (ficha do militante e modelos de importação). Alterar um valor aqui não altera os militantes já
        registados; valores em uso só podem ser desactivados.
      </p>
      <div className="flex flex-wrap gap-1 border-b border-zinc-200">
        {LISTAS.map(l => (
          <button key={l.id} type="button" onClick={() => setLista(l.id)} id={`lista-${l.id}`}
            className={`px-3 py-2 text-xs font-black uppercase border-b-2 cursor-pointer ${lista === l.id ? "border-red-700 text-red-700" : "border-transparent text-zinc-500"}`}>
            {l.nome} ({ctx.listas.filter(i => i.lista === l.id && i.activo).length})
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <input className={`${inp} flex-1 min-w-40`} placeholder="Pesquisar" value={pesquisa} onChange={e => setPesquisa(e.target.value)} aria-label="Pesquisar na lista" />
        {ctx.podeGerir && (
          <>
            <input className={`${inp} flex-1 min-w-40`} placeholder={`Novo valor em ${def.nome.toLowerCase()}`} value={novo} onChange={e => setNovo(e.target.value)} id="lista-novo-valor" maxLength={120} />
            <button type="button" disabled={!novo.trim()} id="lista-adicionar"
              onClick={async () => { if (await chamar("guardar_item_lista", { p_id: null, p_lista: lista, p_valor: novo, p_ordem: 100, p_activo: true }, "Valor adicionado")) setNovo(""); }}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-black text-white bg-red-700 rounded-lg disabled:opacity-40 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Adicionar
            </button>
          </>
        )}
      </div>
      {semLista.length > 0 && ctx.podeGerir && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
          Valores usados por militantes que não estão na lista: {semLista.slice(0, 10).join(", ")}{semLista.length > 10 ? "…" : ""}.
        </p>
      )}
      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
            <tr><th className="text-left py-2 px-3">Valor</th><th className="text-left py-2 px-3 w-24">Ordem</th><th className="text-left py-2 px-3 w-24">Activo</th><th className="text-left py-2 px-3 w-28">Militantes</th><th className="py-2 px-3 w-28" /></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {itens.map(i => {
              const e = { ...i, ...edicao[i.id] };
              const mudou = !!edicao[i.id] && (e.valor !== i.valor || e.ordem !== i.ordem || e.activo !== i.activo);
              const n = usos[i.valor.trim().toLowerCase()] ?? 0;
              return (
                <tr key={i.id} className={!i.activo ? "opacity-60" : ""}>
                  <td className="py-1.5 px-3"><input className={`${inp} w-full`} disabled={!ctx.podeGerir} value={e.valor} onChange={ev => setEdicao(x => ({ ...x, [i.id]: { ...x[i.id], valor: ev.target.value } }))} /></td>
                  <td className="py-1.5 px-3"><input type="number" className={`${inp} w-20`} disabled={!ctx.podeGerir} value={e.ordem} onChange={ev => setEdicao(x => ({ ...x, [i.id]: { ...x[i.id], ordem: Number(ev.target.value) } }))} /></td>
                  <td className="py-1.5 px-3"><input type="checkbox" disabled={!ctx.podeGerir} checked={e.activo} onChange={ev => setEdicao(x => ({ ...x, [i.id]: { ...x[i.id], activo: ev.target.checked } }))} /></td>
                  <td className="py-1.5 px-3 text-zinc-500">{n}</td>
                  <td className="py-1.5 px-3 text-right whitespace-nowrap">
                    {mudou && (
                      <button type="button" aria-label="Guardar" className="text-red-700 mr-2 cursor-pointer"
                        onClick={async () => { if (await chamar("guardar_item_lista", { p_id: i.id, p_lista: lista, p_valor: e.valor, p_ordem: e.ordem, p_activo: e.activo }, "Valor actualizado")) setEdicao(x => { const y = { ...x }; delete y[i.id]; return y; }); }}>
                        <Save className="w-4 h-4" />
                      </button>
                    )}
                    {ctx.podeGerir && n === 0 && (
                      <button type="button" aria-label={`Eliminar ${i.valor}`} className="text-zinc-400 hover:text-red-700 cursor-pointer"
                        onClick={() => void chamar("eliminar_item_lista", { p_id: i.id }, "Valor eliminado")}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {itens.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-zinc-400 font-bold">Lista vazia.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
