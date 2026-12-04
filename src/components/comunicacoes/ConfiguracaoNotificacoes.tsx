import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, ExternalLink, Loader2, Save, ChevronDown } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { GUIAS } from "../../lib/fornecedoresCatalogo";
import type { CanalComunicacao, CanalConfig, FornecedorComunicacao, ModeloNotificacao, ParametrosNotificacoes } from "../../types";
import type { Notify } from "./ComunicacoesView";

const NOME_CANAL: Record<CanalComunicacao, string> = { SMS: "SMS", EMAIL: "Email", WHATSAPP: "WhatsApp" };

export interface PassoVerificacao { feito: boolean; texto: string }

/** Lista do que falta para cada canal enviar mensagens reais. */
export function verificarCanal(c: CanalConfig, fornecedores: FornecedorComunicacao[]): PassoVerificacao[] {
  const f = fornecedores.find(x => x.id === c.fornecedor_id);
  return [
    { feito: fornecedores.some(x => x.canais.includes(c.canal) && x.estado !== "Encerrado"), texto: "Fornecedor registado para este canal" },
    { feito: !!f, texto: f ? `Canal ligado a «${f.nome}»` : "Canal ligado a um fornecedor" },
    { feito: !!f && f.estado === "Activo", texto: f ? `Fornecedor em estado «Activo» (actual: ${f.estado})` : "Fornecedor em estado «Activo»" },
    { feito: c.segredo_definido, texto: "Chave API guardada" },
    { feito: c.canal === "WHATSAPP" && c.fornecedor === "meta" ? !!c.parametros?.modelo : true, texto: "Modelo WhatsApp aprovado indicado" },
    { feito: c.activo, texto: "Canal activo" },
    { feito: c.activo && !c.modo_teste, texto: "Modo de teste desligado (envio real)" },
  ].filter((p, i) => i !== 4 || (c.canal === "WHATSAPP" && c.fornecedor === "meta"));
}

export function ConfiguracaoNotificacoes({ parametros, canais, fornecedores, modelos, editavel, onGuardado, onAddNotification, onIrPara }: {
  parametros: ParametrosNotificacoes | null; canais: CanalConfig[]; fornecedores: FornecedorComunicacao[]; modelos: ModeloNotificacao[];
  editavel: boolean; onGuardado: () => void; onAddNotification: Notify; onIrPara: (aba: "FORNECEDORES" | "CANAIS" | "AUTOMATICAS") => void;
}) {
  const [p, setP] = useState<ParametrosNotificacoes | null>(parametros);
  const [aGuardar, setAGuardar] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => setP(parametros), [parametros]);

  const guardar = async () => {
    if (!p) return;
    setAGuardar(true);
    const { error } = await supabase.rpc("guardar_parametros_notificacoes", {
      p_hora_envio: p.hora_envio, p_janela_inicio: p.janela_inicio, p_janela_fim: p.janela_fim,
      p_max_tentativas: p.max_tentativas, p_indicativo: p.indicativo,
    });
    setAGuardar(false);
    if (error) onAddNotification({ type: "error", title: "Erro ao guardar", message: mensagemErro(error) });
    else { onAddNotification({ type: "success", title: "Configuração guardada", message: `Envio diário às ${String(p.hora_envio).padStart(2, "0")}:00.` }); onGuardado(); }
  };

  const horas = Array.from({ length: 24 }, (_, h) => h);
  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white disabled:bg-zinc-50";
  const lbl = "block text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1";
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const automaticasActivas = modelos.filter(m => m.activo).length;

  return (
    <div className="space-y-6" id="configuracao-notificacoes">
      {/* 1. Estado da configuração */}
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4">
        <div>
          <h3 className="text-sm font-black text-zinc-900">Estado da configuração</h3>
          <p className="text-xs text-zinc-500">O que falta para cada canal entregar mensagens reais. Ordem recomendada: registar o fornecedor → ligar o canal e colar a chave → testar → desligar o modo de teste → activar as mensagens automáticas.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {(["SMS", "EMAIL", "WHATSAPP"] as CanalComunicacao[]).map(k => canais.find(c => c.canal === k)).filter(Boolean).map(c => {
            const passos = verificarCanal(c!, fornecedores);
            const feitos = passos.filter(x => x.feito).length;
            return (
              <div key={c!.canal} className="border border-zinc-200 rounded-lg p-3" id={`estado-${c!.canal.toLowerCase()}`}>
                <p className="text-xs font-black flex justify-between">{NOME_CANAL[c!.canal]}
                  <span className={feitos === passos.length ? "text-green-700" : "text-amber-700"}>{feitos}/{passos.length}</span></p>
                <ul className="mt-2 space-y-1">
                  {passos.map(x => (
                    <li key={x.texto} className={`text-[11px] flex items-start gap-1.5 ${x.feito ? "text-zinc-700" : "text-zinc-400"}`}>
                      {x.feito ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-px" /> : <Circle className="w-3.5 h-3.5 shrink-0 mt-px" />}{x.texto}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-black">
          <button type="button" onClick={() => onIrPara("FORNECEDORES")} className="px-3 py-1.5 border border-zinc-300 rounded-lg cursor-pointer">1. Fornecedores ({fornecedores.length})</button>
          <button type="button" onClick={() => onIrPara("CANAIS")} className="px-3 py-1.5 border border-zinc-300 rounded-lg cursor-pointer">2. Canais e APIs</button>
          <button type="button" onClick={() => onIrPara("AUTOMATICAS")} className="px-3 py-1.5 border border-zinc-300 rounded-lg cursor-pointer">3. Mensagens automáticas ({automaticasActivas}/3 activas)</button>
        </div>
      </section>

      {/* 2. Parâmetros gerais */}
      {p && (
        <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4" id="parametros-notificacoes">
          <div>
            <h3 className="text-sm font-black text-zinc-900">Parâmetros gerais</h3>
            <p className="text-xs text-zinc-500">Horas de Luanda. Fora do horário permitido nenhuma mensagem sai (ficam para o dia seguinte); as mensagens de teste saem sempre.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className={lbl} htmlFor="param-hora">Envio diário das automáticas</label>
              <select id="param-hora" className={inp} disabled={!editavel} value={p.hora_envio} onChange={e => setP({ ...p, hora_envio: Number(e.target.value) })}>
                {horas.map(h => <option key={h} value={h}>{hh(h)}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl} htmlFor="param-inicio">Horário permitido: de</label>
              <select id="param-inicio" className={inp} disabled={!editavel} value={p.janela_inicio} onChange={e => setP({ ...p, janela_inicio: Number(e.target.value) })}>
                {horas.map(h => <option key={h} value={h}>{hh(h)}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl} htmlFor="param-fim">até</label>
              <select id="param-fim" className={inp} disabled={!editavel} value={p.janela_fim} onChange={e => setP({ ...p, janela_fim: Number(e.target.value) })}>
                {horas.map(h => h + 1).map(h => <option key={h} value={h}>{h === 24 ? "24:00" : hh(h)}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl} htmlFor="param-tentativas">Tentativas por mensagem</label>
              <input id="param-tentativas" type="number" min={1} max={10} className={inp} disabled={!editavel} value={p.max_tentativas}
                onChange={e => setP({ ...p, max_tentativas: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} />
            </div>
            <div>
              <label className={lbl} htmlFor="param-indicativo">Indicativo do país</label>
              <input id="param-indicativo" className={inp} disabled={!editavel} value={p.indicativo} maxLength={4}
                onChange={e => setP({ ...p, indicativo: e.target.value.replace(/\D/g, "") })} />
              <p className="text-[10px] text-zinc-500 mt-0.5">Acrescentado aos números de 9 dígitos (Angola: 244).</p>
            </div>
          </div>
          {p.hora_envio < p.janela_inicio || p.hora_envio >= p.janela_fim ? (
            <p className="text-xs font-bold text-red-700">A hora do envio diário tem de estar dentro do horário permitido.</p>
          ) : null}
          {editavel && (
            <div className="flex justify-end">
              <button type="button" onClick={() => void guardar()} id="param-guardar"
                disabled={aGuardar || JSON.stringify(p) === JSON.stringify(parametros) || p.janela_fim <= p.janela_inicio || p.hora_envio < p.janela_inicio || p.hora_envio >= p.janela_fim}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-40 cursor-pointer">
                {aGuardar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
              </button>
            </div>
          )}
        </section>
      )}

      {/* 3. Guias por fornecedor */}
      <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-3" id="guias-fornecedores">
        <div>
          <h3 className="text-sm font-black text-zinc-900">Guias de configuração por fornecedor</h3>
          <p className="text-xs text-zinc-500">Onde criar a conta, onde encontrar cada dado e onde o colar no SGI. Os painéis dos fornecedores mudam com o tempo: confirme na documentação oficial.</p>
        </div>
        {GUIAS.map(g => (
          <div key={g.id} className="border border-zinc-200 rounded-lg" id={`guia-${g.id}`}>
            <button type="button" onClick={() => setAberto(a => (a === g.id ? null : g.id))}
              className="w-full flex items-center justify-between px-4 py-3 text-left cursor-pointer">
              <span>
                <span className="text-xs font-black text-zinc-900">{g.nome}</span>
                <span className="text-[11px] text-zinc-500 font-semibold"> · {g.canais.map(c => NOME_CANAL[c]).join(", ")}</span>
              </span>
              <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform ${aberto === g.id ? "rotate-180" : ""}`} />
            </button>
            {aberto === g.id && (
              <div className="px-4 pb-4 space-y-3 text-xs">
                <p className="text-zinc-600">{g.resumo}</p>
                <table className="w-full text-[11px]">
                  <tbody className="divide-y divide-zinc-100">
                    <tr><td className="py-1 pr-3 text-zinc-500 w-48">Identificador da conta</td><td className="py-1 font-bold">{g.conta.rotulo}</td></tr>
                    <tr><td className="py-1 pr-3 text-zinc-500">Chave (em Canais e APIs)</td><td className="py-1 font-bold">{g.chave}</td></tr>
                    <tr><td className="py-1 pr-3 text-zinc-500">Remetente</td><td className="py-1 font-bold">{g.remetente}</td></tr>
                  </tbody>
                </table>
                <ol className="list-decimal pl-5 space-y-1 text-zinc-700">{g.passos.map(x => <li key={x}>{x}</li>)}</ol>
                {g.notas.length > 0 && <ul className="list-disc pl-5 space-y-0.5 text-zinc-500">{g.notas.map(x => <li key={x}>{x}</li>)}</ul>}
                <div className="flex gap-4 font-bold">
                  {[["Site", g.site], ["Painel", g.painel], ["Documentação", g.documentacao]].map(([r, u]) => (
                    <a key={r} href={u} target="_blank" rel="noopener noreferrer" className="text-zinc-600 hover:text-red-700 flex items-center gap-1">{r} <ExternalLink className="w-3 h-3" /></a>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
