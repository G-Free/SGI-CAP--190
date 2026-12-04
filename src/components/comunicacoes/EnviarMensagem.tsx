import React, { useMemo, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { useData } from "../../data/DataProvider";
import { mesesEmAtraso } from "../../lib/quotas";
import { CAMPOS_MODELO, descreverResultado, enviarMensagens, partesSms, preencher } from "../../lib/notificacoes";
import { EMAIL_RE } from "../../lib/validation";
import type { CanalComunicacao, CanalConfig, Militante } from "../../types";
import type { Notify } from "./ComunicacoesView";

type Grupo = "ACTIVOS" | "DEVEDORES" | "BAIRRO" | "ESCOLHER";

export function temContacto(m: Pick<Militante, "telefone" | "email">, canal: CanalComunicacao): boolean {
  if (canal === "EMAIL") return !!m.email && EMAIL_RE.test(m.email.trim());
  return (m.telefone ?? "").replace(/\D/g, "").length >= 9;
}

export function EnviarMensagem({ canais, onAddNotification, onEnviado }: {
  canais: CanalConfig[]; onAddNotification: Notify; onEnviado: () => void;
}) {
  const { militants, payments } = useData();
  const activos = canais.filter(c => c.activo);
  const [canal, setCanal] = useState<CanalComunicacao | "">(activos[0]?.canal ?? "");
  const [grupo, setGrupo] = useState<Grupo>("ACTIVOS");
  const [minMeses, setMinMeses] = useState(3);
  const [bairro, setBairro] = useState("");
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [pesquisa, setPesquisa] = useState("");
  const [assunto, setAssunto] = useState("");
  const [corpo, setCorpo] = useState("Caro(a) camarada {nome}, ");
  const [aEnviar, setAEnviar] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const elegiveis = useMemo(() => militants.filter(m => m.estado === "Activo" && m.consentimentoEm), [militants]);
  const bairros = useMemo(() => Array.from(new Set(elegiveis.map(m => m.bairro).filter(Boolean))).sort(), [elegiveis]);

  const seleccionados = useMemo(() => {
    switch (grupo) {
      case "ACTIVOS": return elegiveis;
      case "DEVEDORES": return elegiveis.filter(m => mesesEmAtraso(m, payments) >= minMeses);
      case "BAIRRO": return elegiveis.filter(m => m.bairro === bairro);
      case "ESCOLHER": return elegiveis.filter(m => escolhidos.has(m.id));
    }
  }, [grupo, elegiveis, payments, minMeses, bairro, escolhidos]);

  const comContacto = canal ? seleccionados.filter(m => temContacto(m, canal)) : [];
  const exemplo = seleccionados[0]?.nome ?? "Maria Silva";
  const previa = preencher(corpo, { nome: exemplo });
  const listaEscolha = useMemo(() => {
    const t = pesquisa.trim().toLowerCase();
    return elegiveis.filter(m => !t || `${m.nome} ${m.numeroCartao}`.toLowerCase().includes(t)).slice(0, 200);
  }, [elegiveis, pesquisa]);

  const enviar = async () => {
    if (!canal || comContacto.length === 0) return;
    setConfirmar(false);
    setAEnviar(true);
    const r = await enviarMensagens(comContacto.map(m => m.id), canal, assunto, corpo);
    setAEnviar(false);
    onAddNotification({ type: r.erro ? "error" : "success", title: r.erro ? "Mensagens não enviadas" : "Mensagens enviadas", message: descreverResultado(r) });
    if (!r.erro) onEnviado();
  };

  if (activos.length === 0) {
    return <p className="text-sm font-bold text-zinc-500 p-4 bg-white border border-zinc-200 rounded-lg">Nenhum canal activo. Active um canal em «Canais e APIs» para enviar mensagens.</p>;
  }

  const lbl = "block text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1";
  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white";
  return (
    <div className="grid lg:grid-cols-2 gap-4" id="enviar-mensagem">
      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4">
        <div>
          <span className={lbl}>Canal</span>
          <div className="flex gap-2">
            {activos.map(c => (
              <button key={c.canal} type="button" onClick={() => setCanal(c.canal)} id={`enviar-canal-${c.canal.toLowerCase()}`}
                className={`px-3 py-1.5 text-xs font-black rounded-lg border cursor-pointer ${canal === c.canal ? "bg-zinc-900 text-white border-zinc-900" : "bg-white border-zinc-300 text-zinc-700"}`}>
                {c.canal === "WHATSAPP" ? "WhatsApp" : c.canal === "EMAIL" ? "Email" : "SMS"}{c.modo_teste ? " (teste)" : ""}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={lbl} htmlFor="enviar-grupo">Destinatários</label>
          <select id="enviar-grupo" className={inp} value={grupo} onChange={e => setGrupo(e.target.value as Grupo)}>
            <option value="ACTIVOS">Todos os militantes activos</option>
            <option value="DEVEDORES">Militantes com quotas em atraso</option>
            <option value="BAIRRO">Militantes de um bairro</option>
            <option value="ESCOLHER">Escolher militantes</option>
          </select>
        </div>
        {grupo === "DEVEDORES" && (
          <div>
            <label className={lbl} htmlFor="enviar-min-meses">Com pelo menos (meses em atraso)</label>
            <input id="enviar-min-meses" type="number" min={1} max={24} className={inp} value={minMeses} onChange={e => setMinMeses(Math.max(1, Number(e.target.value) || 1))} />
          </div>
        )}
        {grupo === "BAIRRO" && (
          <select className={inp} value={bairro} onChange={e => setBairro(e.target.value)} aria-label="Bairro">
            <option value="">Escolha o bairro</option>
            {bairros.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        )}
        {grupo === "ESCOLHER" && (
          <div className="border border-zinc-200 rounded-lg">
            <input value={pesquisa} onChange={e => setPesquisa(e.target.value)} placeholder="Pesquisar nome ou cartão" aria-label="Pesquisar militantes"
              className="w-full text-xs font-semibold px-3 py-2 border-b border-zinc-200" />
            <div className="max-h-48 overflow-y-auto divide-y divide-zinc-100">
              {listaEscolha.map(m => (
                <label key={m.id} className="flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-zinc-50">
                  <input type="checkbox" checked={escolhidos.has(m.id)} onChange={() => setEscolhidos(s => {
                    const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n;
                  })} />
                  <span className="font-bold">{m.nome}</span><span className="text-zinc-400 font-mono">{m.numeroCartao}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        <p className="text-xs font-bold text-zinc-700" id="enviar-contagem">
          {seleccionados.length} militante(s) seleccionado(s) · <span className="text-green-700">{comContacto.length} com {canal === "EMAIL" ? "email" : "telefone"}</span>
          {seleccionados.length > comContacto.length && <span className="text-amber-700"> · {seleccionados.length - comContacto.length} sem contacto (ignorados)</span>}
        </p>
        <p className="text-[10px] text-zinc-500">Só recebem mensagens militantes activos com consentimento registado (Lei n.º 22/11).</p>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4">
        {canal === "EMAIL" && (
          <div>
            <label className={lbl} htmlFor="enviar-assunto">Assunto</label>
            <input id="enviar-assunto" className={inp} maxLength={160} value={assunto} onChange={e => setAssunto(e.target.value)} />
          </div>
        )}
        <div>
          <label className={lbl} htmlFor="enviar-corpo">Mensagem</label>
          <textarea id="enviar-corpo" className={`${inp} h-36`} maxLength={1000} value={corpo} onChange={e => setCorpo(e.target.value)} />
          <p className="text-[10px] text-zinc-500 mt-1">
            Campos: {CAMPOS_MODELO.MANUAL.map(c => `{${c.chave}}`).join(", ")} · {corpo.length}/1000 caracteres
            {canal === "SMS" && ` · ${partesSms(previa)} SMS por destinatário`}
          </p>
        </div>
        <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-3">
          <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1">Pré-visualização</p>
          <p className="text-xs whitespace-pre-wrap" id="enviar-previa">{previa}</p>
        </div>
        {!confirmar ? (
          <button type="button" onClick={() => setConfirmar(true)} disabled={aEnviar || !canal || comContacto.length === 0 || corpo.trim().length < 5}
            id="enviar-mensagem-btn"
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer">
            {aEnviar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-yellow-400" />}
            Enviar a {comContacto.length} militante(s)
          </button>
        ) : (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2" id="enviar-confirmacao">
            <p className="text-xs font-bold text-red-900">
              Confirma o envio de {comContacto.length} mensagem(ns) por {canal === "WHATSAPP" ? "WhatsApp" : canal === "EMAIL" ? "Email" : "SMS"}?
              {activos.find(c => c.canal === canal)?.modo_teste && " (modo de teste: nada será entregue)"}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmar(false)} className="flex-1 px-3 py-2 text-xs font-black bg-white border border-zinc-300 rounded-lg cursor-pointer">Voltar</button>
              <button type="button" onClick={() => void enviar()} id="enviar-confirmar-btn"
                className="flex-1 px-3 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer">Confirmar envio</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
