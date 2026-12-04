import React, { useEffect, useState } from "react";
import { BellRing, Cake, CalendarDays, Loader2, Save, ArrowUp, ArrowDown } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { CAMPOS_MODELO, CANAIS, partesSms, preencher } from "../../lib/notificacoes";
import type { CanalComunicacao, CanalConfig, ModeloNotificacao } from "../../types";
import type { Notify } from "./ComunicacoesView";

const INFO: Record<ModeloNotificacao["tipo"], { titulo: string; descricao: string; icone: React.ElementType; exemplo: Record<string, string> }> = {
  COBRANCA: {
    titulo: "Cobrança de quotas", icone: BellRing,
    descricao: "Uma vez por mês, no dia escolhido, a militantes activos com quotas em atraso.",
    exemplo: { nome: "Maria Silva", meses: "3", valor: "30 000 AKZ" },
  },
  ANIVERSARIO: {
    titulo: "Aniversário", icone: Cake,
    descricao: "No dia do aniversário de cada militante activo.",
    exemplo: { nome: "Maria Silva" },
  },
  CONVITE: {
    titulo: "Convite para actividades", icone: CalendarDays,
    descricao: "Alguns dias antes de cada actividade planeada, a todos os militantes activos.",
    exemplo: { nome: "Maria Silva", actividade: "Reunião do Comité", data: "15/12/2026", local: "Sede do CAP-190" },
  },
};

function CartaoModelo({ modelo, canais, editavel, onGuardado, onAddNotification }: {
  modelo: ModeloNotificacao; canais: CanalConfig[]; editavel: boolean; onGuardado: () => void; onAddNotification: Notify;
}) {
  const [m, setM] = useState(modelo);
  const [aGuardar, setAGuardar] = useState(false);
  useEffect(() => setM(modelo), [modelo]);
  const info = INFO[m.tipo];
  const Icone = info.icone;
  const alterado = JSON.stringify(m) !== JSON.stringify(modelo);
  const previa = preencher(m.corpo, info.exemplo);
  const activoNoCanal = (c: CanalComunicacao) => canais.find(x => x.canal === c)?.activo;

  const alternarCanal = (c: CanalComunicacao) =>
    setM(x => ({ ...x, canais: x.canais.includes(c) ? x.canais.filter(y => y !== c) : [...x.canais, c] }));
  const mover = (i: number, d: -1 | 1) => setM(x => {
    const c = [...x.canais];
    const j = i + d;
    if (j < 0 || j >= c.length) return x;
    [c[i], c[j]] = [c[j], c[i]];
    return { ...x, canais: c };
  });
  const param = (k: string, v: number) => setM(x => ({ ...x, parametros: { ...x.parametros, [k]: v } }));

  const guardar = async () => {
    setAGuardar(true);
    const { error } = await supabase.rpc("guardar_modelo_notificacao", {
      p_tipo: m.tipo, p_activo: m.activo, p_canais: m.canais, p_assunto: m.assunto, p_corpo: m.corpo, p_parametros: m.parametros,
    });
    setAGuardar(false);
    if (error) onAddNotification({ type: "error", title: "Erro ao guardar", message: mensagemErro(error) });
    else {
      onAddNotification({ type: "success", title: "Mensagem automática guardada", message: `${info.titulo}: ${m.activo ? "activa" : "desligada"}.` });
      onGuardado();
    }
  };

  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white disabled:bg-zinc-50";
  const lbl = "block text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1";
  return (
    <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4" id={`modelo-${m.tipo.toLowerCase()}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icone className="w-5 h-5 text-red-700 mt-0.5" />
          <div>
            <h3 className="text-sm font-black text-zinc-900">{info.titulo}</h3>
            <p className="text-xs text-zinc-500">{info.descricao}</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
          <input type="checkbox" checked={m.activo} disabled={!editavel} id={`modelo-${m.tipo.toLowerCase()}-activo`}
            onChange={e => setM(x => ({ ...x, activo: e.target.checked }))} />
          {m.activo ? "Activa" : "Desligada"}
        </label>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {m.tipo === "COBRANCA" && (
          <>
            <div>
              <label className={lbl}>Dia do mês</label>
              <input type="number" min={1} max={28} className={inp} disabled={!editavel} value={m.parametros.dia_do_mes ?? 5}
                onChange={e => param("dia_do_mes", Number(e.target.value))} />
            </div>
            <div>
              <label className={lbl}>Mínimo de meses em atraso</label>
              <input type="number" min={1} max={24} className={inp} disabled={!editavel} value={m.parametros.meses_minimos ?? 1}
                onChange={e => param("meses_minimos", Number(e.target.value))} />
            </div>
          </>
        )}
        {m.tipo === "CONVITE" && (
          <div>
            <label className={lbl}>Dias antes da actividade</label>
            <input type="number" min={0} max={30} className={inp} disabled={!editavel} value={m.parametros.dias_antes ?? 2}
              onChange={e => param("dias_antes", Number(e.target.value))} />
          </div>
        )}
      </div>

      <div>
        <span className={lbl}>Canais (por ordem de preferência)</span>
        <p className="text-[10px] text-zinc-500 mb-2">Cada militante recebe pelo primeiro canal activo para o qual tem contacto.</p>
        <div className="space-y-1">
          {m.canais.map((c, i) => (
            <div key={c} className="flex items-center gap-2 text-xs font-bold">
              <span className="w-5 text-zinc-400">{i + 1}.</span>
              <span className="flex-1">{CANAIS.find(x => x.id === c)?.nome}{!activoNoCanal(c) && <span className="text-amber-700 font-semibold"> (canal desligado)</span>}</span>
              {editavel && (
                <>
                  <button type="button" aria-label="Subir" onClick={() => mover(i, -1)} className="text-zinc-400 hover:text-zinc-900 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label="Descer" onClick={() => mover(i, 1)} className="text-zinc-400 hover:text-zinc-900 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => alternarCanal(c)} disabled={m.canais.length === 1}
                    className="text-[10px] font-black text-red-700 disabled:opacity-30 cursor-pointer">Retirar</button>
                </>
              )}
            </div>
          ))}
          {editavel && CANAIS.filter(c => !m.canais.includes(c.id)).map(c => (
            <button key={c.id} type="button" onClick={() => alternarCanal(c.id)} className="text-[10px] font-black text-zinc-600 mr-3 cursor-pointer">+ {c.nome}</button>
          ))}
        </div>
      </div>

      {m.canais.includes("EMAIL") && (
        <div>
          <label className={lbl}>Assunto (email)</label>
          <input className={inp} maxLength={160} disabled={!editavel} value={m.assunto} onChange={e => setM(x => ({ ...x, assunto: e.target.value }))} />
        </div>
      )}
      <div>
        <label className={lbl}>Mensagem</label>
        <textarea className={`${inp} h-28`} maxLength={1000} disabled={!editavel} value={m.corpo} id={`modelo-${m.tipo.toLowerCase()}-corpo`}
          onChange={e => setM(x => ({ ...x, corpo: e.target.value }))} />
        <p className="text-[10px] text-zinc-500 mt-1">
          Campos: {CAMPOS_MODELO[m.tipo].map(c => `{${c.chave}} ${c.descricao}`).join(" · ")} · {partesSms(previa)} SMS
        </p>
      </div>
      <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-3">
        <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1">Exemplo</p>
        <p className="text-xs whitespace-pre-wrap">{previa}</p>
      </div>
      {editavel && (
        <div className="flex justify-end">
          <button type="button" disabled={!alterado || aGuardar} onClick={() => void guardar()} id={`modelo-${m.tipo.toLowerCase()}-guardar`}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-40 cursor-pointer">
            {aGuardar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
          </button>
        </div>
      )}
    </div>
  );
}

export function MensagensAutomaticas({ modelos, canais, editavel, onGuardado, onAddNotification }: {
  modelos: ModeloNotificacao[]; canais: CanalConfig[]; editavel: boolean; onGuardado: () => void; onAddNotification: Notify;
}) {
  const ordem: ModeloNotificacao["tipo"][] = ["COBRANCA", "ANIVERSARIO", "CONVITE"];
  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-600">
        As mensagens automáticas são geradas todos os dias à hora definida em «Configuração» (hora de Luanda) e enviadas logo a seguir, sem aprovação.
        Cada militante recebe no máximo uma cobrança por mês, uma mensagem de aniversário por ano e um convite por actividade.
      </p>
      <div className="grid xl:grid-cols-3 gap-4">
        {ordem.map(t => modelos.find(m => m.tipo === t)).filter(Boolean).map(m => (
          <React.Fragment key={m!.tipo}><CartaoModelo modelo={m!} canais={canais} editavel={editavel} onGuardado={onGuardado} onAddNotification={onAddNotification} /></React.Fragment>
        ))}
      </div>
    </div>
  );
}
