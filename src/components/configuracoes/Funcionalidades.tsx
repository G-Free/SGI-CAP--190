import React, { useEffect, useState } from "react";
import { FlaskConical, Loader2, Save } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { dataHora, type Contexto, type Funcionalidade } from "./tipos";

const paraLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const deLocal = (v: string) => (v ? new Date(v).toISOString() : null);

export function estadoFuncionalidade(f: Funcionalidade, agora = new Date()): { rotulo: string; cls: string } {
  if (!f.activo) return { rotulo: "Desactivada", cls: "bg-zinc-200 text-zinc-600" };
  if (f.activar_em && new Date(f.activar_em) > agora) return { rotulo: "Agendada", cls: "bg-blue-100 text-blue-800" };
  if (f.desactivar_em && new Date(f.desactivar_em) <= agora) return { rotulo: "Expirada", cls: "bg-zinc-200 text-zinc-600" };
  if (f.experimental) return { rotulo: "Experimental", cls: "bg-purple-100 text-purple-800" };
  return { rotulo: "Activa", cls: "bg-green-100 text-green-800" };
}

function Linha({ f, ctx }: { f: Funcionalidade; ctx: Contexto }) {
  const [r, setR] = useState(f);
  const [aGuardar, setAGuardar] = useState(false);
  useEffect(() => setR(f), [f]);
  const mudou = JSON.stringify(r) !== JSON.stringify(f);
  const est = estadoFuncionalidade(f);

  const guardar = async () => {
    setAGuardar(true);
    const { error } = await supabase.rpc("guardar_funcionalidade", {
      p_codigo: r.codigo, p_activo: r.activo, p_experimental: r.experimental, p_perfis: r.perfis,
      p_activar_em: r.activar_em, p_desactivar_em: r.desactivar_em,
    });
    setAGuardar(false);
    if (error) ctx.notify({ type: "error", title: "Não guardado", message: mensagemErro(error) });
    else ctx.notify({ type: "success", title: "Funcionalidade guardada", message: `${r.nome}: ${r.activo ? "activa" : "desactivada"}. Os dados não são apagados.` });
    await ctx.recarregar();
  };

  const inp = "text-xs border border-zinc-300 rounded-lg px-2 py-1.5 bg-white disabled:bg-zinc-50";
  return (
    <div className="p-4 space-y-3" id={`func-${f.codigo}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black text-zinc-900 flex items-center gap-2">{f.nome}
            <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${est.cls}`}>{est.rotulo}</span></p>
          <p className="text-[11px] text-zinc-500">{f.descricao}</p>
          <p className="text-[10px] text-zinc-400">Alterada {dataHora(f.updated_at)}</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
          <input type="checkbox" id={`func-${f.codigo}-activo`} checked={r.activo} disabled={!ctx.podeGerir} onChange={e => setR({ ...r, activo: e.target.checked })} />
          {r.activo ? "Activa" : "Desactivada"}
        </label>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
        <label className="flex items-center gap-2 font-bold cursor-pointer">
          <input type="checkbox" checked={r.experimental} disabled={!ctx.podeGerir} onChange={e => setR({ ...r, experimental: e.target.checked })} />
          <FlaskConical className="w-3.5 h-3.5" /> Experimental (só quem gere vê)
        </label>
        <label className="flex flex-col gap-1 font-bold">Activar em
          <input type="datetime-local" className={inp} disabled={!ctx.podeGerir} value={paraLocal(r.activar_em)} onChange={e => setR({ ...r, activar_em: deLocal(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1 font-bold">Desactivar em
          <input type="datetime-local" className={inp} disabled={!ctx.podeGerir} value={paraLocal(r.desactivar_em)} onChange={e => setR({ ...r, desactivar_em: deLocal(e.target.value) })} />
        </label>
        <div className="font-bold">
          <span>Disponível para</span>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
            {ctx.perfis.map(p => (
              <label key={p.id} className="flex items-center gap-1 font-semibold cursor-pointer">
                <input type="checkbox" disabled={!ctx.podeGerir} checked={r.perfis.includes(p.id)}
                  onChange={() => setR({ ...r, perfis: r.perfis.includes(p.id) ? r.perfis.filter(x => x !== p.id) : [...r.perfis, p.id] })} />
                {p.nome}
              </label>
            ))}
          </div>
          <span className="text-[10px] text-zinc-400 font-semibold">{r.perfis.length === 0 ? "Todos os perfis (com permissão para o módulo)." : "Só os perfis marcados."}</span>
        </div>
      </div>
      {ctx.podeGerir && mudou && (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setR(f)} className="px-3 py-1.5 text-xs font-black bg-zinc-100 rounded-lg cursor-pointer">Cancelar</button>
          <button type="button" onClick={() => void guardar()} disabled={aGuardar} id={`func-${f.codigo}-guardar`}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-black text-white bg-red-700 rounded-lg disabled:opacity-50 cursor-pointer">
            {aGuardar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar
          </button>
        </div>
      )}
    </div>
  );
}

export function Funcionalidades({ ctx }: { ctx: Contexto }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-zinc-600">
        Desactivar um módulo esconde-o do menu e pára os processos automáticos (ex.: Comunicações deixa de enviar). Os dados ficam
        guardados e voltam a aparecer quando o módulo é reactivado. As permissões de cada perfil continuam a aplicar-se.
        Painel, Militantes, Quotas, Utilizadores, Auditoria e Configurações são essenciais e não podem ser desactivados.
      </p>
      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm divide-y divide-zinc-100" id="lista-funcionalidades">
        {ctx.funcionalidades.map(f => <React.Fragment key={f.codigo}><Linha f={f} ctx={ctx} /></React.Fragment>)}
      </div>
    </div>
  );
}
