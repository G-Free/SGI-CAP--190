import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, Mail, MessageCircle, Save, Send, Smartphone, Trash2, CheckCircle2 } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { FORNECEDORES, processarFila } from "../../lib/notificacoes";
import { guia } from "../../lib/fornecedoresCatalogo";
import type { CanalComunicacao, CanalConfig, FornecedorComunicacao } from "../../types";
import type { Notify } from "./ComunicacoesView";

const ICONE: Record<CanalComunicacao, React.ElementType> = { SMS: Smartphone, EMAIL: Mail, WHATSAPP: MessageCircle };
const NOME: Record<CanalComunicacao, string> = { SMS: "SMS", EMAIL: "Email", WHATSAPP: "WhatsApp" };

function CartaoCanal({ canal, fornecedores, editavel, onGuardado, onAddNotification, onRegistar }: {
  canal: CanalConfig; fornecedores: FornecedorComunicacao[]; editavel: boolean; onGuardado: () => void; onAddNotification: Notify;
  onRegistar: () => void;
}) {
  const [c, setC] = useState(canal);
  const [chave, setChave] = useState("");
  const [destinoTeste, setDestinoTeste] = useState("");
  const [ocupado, setOcupado] = useState<"" | "guardar" | "chave" | "teste">("");
  useEffect(() => setC(canal), [canal]);

  const forn = FORNECEDORES[c.canal].find(f => f.id === c.fornecedor) ?? FORNECEDORES[c.canal][0];
  const disponiveis = fornecedores.filter(f => f.canais.includes(c.canal) && (f.estado !== "Encerrado" || f.id === c.fornecedor_id));
  const registado = fornecedores.find(f => f.id === c.fornecedor_id);

  const escolherFornecedor = (id: string) => {
    const f = fornecedores.find(x => x.id === id);
    if (!f) {
      setC(x => ({ ...x, fornecedor_id: null, fornecedor: "teste", modo_teste: true, parametros: {} }));
      return;
    }
    const g = guia(f.tipo_api);
    setC(x => {
      const mesmoTipo = x.fornecedor === f.tipo_api;
      const parametros: Record<string, string> = mesmoTipo ? { ...x.parametros } : {};
      if (g?.conta.parametro && !parametros[g.conta.parametro] && f.conta_identificador) parametros[g.conta.parametro] = f.conta_identificador;
      const remetente = (mesmoTipo && x.remetente) || f.remetentes_aprovados.split(",")[0]?.trim() || "";
      return { ...x, fornecedor_id: f.id, fornecedor: f.tipo_api, parametros, remetente,
               modo_teste: f.estado === "Suspenso" || f.estado === "Encerrado" ? true : x.modo_teste };
    });
  };
  const Icone = ICONE[c.canal];
  const alterado = JSON.stringify(c) !== JSON.stringify(canal);
  const id = c.canal.toLowerCase();

  const guardar = async () => {
    setOcupado("guardar");
    const parametros = Object.fromEntries(forn.parametros.map(p => [p.chave, String(c.parametros?.[p.chave] ?? "").trim()]).filter(([, v]) => v));
    const { error } = await supabase.rpc("guardar_canal", {
      p_canal: c.canal, p_fornecedor_id: c.fornecedor_id, p_activo: c.activo, p_modo_teste: c.modo_teste,
      p_remetente: c.remetente, p_parametros: parametros, p_limite_diario: c.limite_diario,
    });
    setOcupado("");
    if (error) onAddNotification({ type: "error", title: "Erro ao guardar canal", message: mensagemErro(error) });
    else {
      const semChave = c.activo && !c.modo_teste && c.fornecedor !== "teste" && !canal.segredo_definido;
      onAddNotification({
        type: semChave ? "warning" : "success",
        title: `Canal ${NOME[c.canal]} guardado`,
        message: !c.activo ? "Desligado." : c.modo_teste || c.fornecedor === "teste" ? "Activo em modo de teste."
          : semChave ? "Activo, mas falta a chave API: as mensagens vão falhar até a colar abaixo." : "Activo: envio real.",
      });
      onGuardado();
    }
  };

  const definirChave = async (valor: string) => {
    setOcupado("chave");
    const { error } = await supabase.rpc("definir_chave_canal", { p_canal: c.canal, p_chave: valor });
    setOcupado("");
    setChave("");
    if (error) onAddNotification({ type: "error", title: "Erro ao guardar a chave", message: mensagemErro(error) });
    else { onAddNotification({ type: "success", title: valor ? "Chave API guardada" : "Chave API removida", message: `Canal ${NOME[c.canal]}.` }); onGuardado(); }
  };

  const testar = async () => {
    setOcupado("teste");
    const { data, error } = await supabase.rpc("enviar_mensagem_teste", { p_canal: c.canal, p_destino: destinoTeste, p_corpo: "" });
    if (error) {
      setOcupado("");
      onAddNotification({ type: "error", title: "Teste não enviado", message: mensagemErro(error) });
      return;
    }
    await processarFila();
    const { data: m } = await supabase.from("mensagens").select("estado,erro").eq("id", data as string).maybeSingle();
    setOcupado("");
    const estado = (m as { estado?: string } | null)?.estado;
    onAddNotification({
      type: estado === "ENVIADA" ? "success" : estado === "SIMULADA" ? "info" : "warning",
      title: "Mensagem de teste",
      message: estado === "ENVIADA" ? "Enviada pelo fornecedor. Confirme a recepção."
        : estado === "SIMULADA" ? "Simulada (modo de teste): nada foi entregue."
        : `Estado: ${estado ?? "em fila"}${(m as { erro?: string } | null)?.erro ? ` — ${(m as { erro?: string }).erro}` : ""}`,
    });
  };

  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white disabled:bg-zinc-50";
  const lbl = "block text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1";
  return (
    <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-4" id={`canal-${id}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2"><Icone className="w-5 h-5 text-red-700" /> {NOME[c.canal]}</h3>
        <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
          <input type="checkbox" checked={c.activo} disabled={!editavel} id={`canal-${id}-activo`} onChange={e => setC(x => ({ ...x, activo: e.target.checked }))} />
          {c.activo ? "Activo" : "Desligado"}
        </label>
      </div>

      <div>
        <label className={lbl} htmlFor={`canal-${id}-fornecedor`}>Fornecedor</label>
        <select id={`canal-${id}-fornecedor`} className={inp} disabled={!editavel} value={c.fornecedor_id ?? ""}
          onChange={e => escolherFornecedor(e.target.value)}>
          <option value="">Nenhum — só modo de teste</option>
          {disponiveis.map(f => <option key={f.id} value={f.id}>{f.nome} ({guia(f.tipo_api)?.nome}){f.estado !== "Activo" ? ` — ${f.estado}` : ""}</option>)}
        </select>
        {disponiveis.length === 0 && (
          <p className="text-[11px] text-zinc-500 mt-1">
            Nenhum fornecedor registado para {NOME[c.canal]}.{" "}
            <button type="button" onClick={onRegistar} className="font-black text-red-700 cursor-pointer" id={`canal-${id}-registar`}>Registar fornecedor</button>
          </p>
        )}
        {registado && (
          <p className="text-[11px] text-zinc-500 mt-1">
            {guia(registado.tipo_api)?.nome} · estado {registado.estado}
            {registado.remetentes_aprovados && ` · remetentes aprovados: ${registado.remetentes_aprovados}`}
          </p>
        )}
      </div>

      {c.fornecedor !== "teste" && (
        <>
          {forn.parametros.map(p => (
            <div key={p.chave}>
              <label className={lbl}>{p.rotulo}</label>
              <input className={inp} disabled={!editavel} value={String(c.parametros?.[p.chave] ?? "")}
                onChange={e => setC(x => ({ ...x, parametros: { ...x.parametros, [p.chave]: e.target.value } }))} />
              {p.ajuda && <p className="text-[10px] text-zinc-500 mt-0.5">{p.ajuda}</p>}
            </div>
          ))}
          <div>
            <label className={lbl}>{forn.remetente}</label>
            <input className={inp} disabled={!editavel} maxLength={120} value={c.remetente} onChange={e => setC(x => ({ ...x, remetente: e.target.value }))} />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={c.modo_teste} disabled={!editavel} id={`canal-${id}-teste`} onChange={e => setC(x => ({ ...x, modo_teste: e.target.checked }))} />
            Modo de teste (regista as mensagens como «simuladas», sem as entregar)
          </label>
        </>
      )}

      <div>
        <label className={lbl}>Limite diário de mensagens</label>
        <input type="number" min={1} max={100000} className={inp} disabled={!editavel} value={c.limite_diario}
          onChange={e => setC(x => ({ ...x, limite_diario: Math.max(1, Number(e.target.value) || 1) }))} />
        <p className="text-[10px] text-zinc-500 mt-0.5">Protege o saldo do fornecedor: o excedente fica para o dia seguinte.</p>
      </div>

      {editavel && (
        <div className="flex justify-end">
          <button type="button" disabled={!alterado || !!ocupado} onClick={() => void guardar()} id={`canal-${id}-guardar`}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-40 cursor-pointer">
            {ocupado === "guardar" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
          </button>
        </div>
      )}

      {canal.fornecedor !== "teste" && (
        <div className="border-t border-zinc-100 pt-4 space-y-2">
          <p className={lbl}><KeyRound className="w-3 h-3 inline mr-1" />{forn.chave || "Chave API"}</p>
          <p className="text-xs font-bold flex items-center gap-1.5" id={`canal-${id}-estado-chave`}>
            {canal.segredo_definido
              ? <><CheckCircle2 className="w-4 h-4 text-green-700" /> Chave guardada no servidor (não é mostrada).</>
              : <span className="text-amber-700">Sem chave: o canal só funciona em modo de teste.</span>}
          </p>
          {editavel && (
            <div className="flex gap-2">
              <input type="password" autoComplete="off" className={inp} placeholder={canal.segredo_definido ? "Substituir chave" : "Colar a chave API"}
                value={chave} onChange={e => setChave(e.target.value)} id={`canal-${id}-chave`} />
              <button type="button" disabled={!chave.trim() || !!ocupado} onClick={() => void definirChave(chave)} id={`canal-${id}-chave-guardar`}
                className="px-3 py-2 text-xs font-black bg-zinc-900 text-white rounded-lg disabled:opacity-40 cursor-pointer">Guardar</button>
              {canal.segredo_definido && (
                <button type="button" title="Remover chave" aria-label="Remover chave" disabled={!!ocupado} onClick={() => void definirChave("")}
                  className="px-2 text-zinc-500 hover:text-red-700 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
              )}
            </div>
          )}
        </div>
      )}

      {editavel && canal.activo && (
        <div className="border-t border-zinc-100 pt-4">
          <p className={lbl}>Enviar mensagem de teste</p>
          <div className="flex gap-2">
            <input className={inp} placeholder={c.canal === "EMAIL" ? "email@exemplo.ao" : "+244 9XX XXX XXX"} value={destinoTeste}
              onChange={e => setDestinoTeste(e.target.value)} id={`canal-${id}-destino-teste`} />
            <button type="button" disabled={!destinoTeste.trim() || !!ocupado} onClick={() => void testar()} id={`canal-${id}-testar`}
              className="flex items-center gap-1 px-3 py-2 text-xs font-black border border-zinc-300 rounded-lg bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer">
              {ocupado === "teste" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Testar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CanaisApi({ canais, fornecedores, editavel, onGuardado, onAddNotification, onRegistar }: {
  canais: CanalConfig[]; fornecedores: FornecedorComunicacao[]; editavel: boolean; onGuardado: () => void; onAddNotification: Notify;
  onRegistar: () => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-600">
        Ligue cada canal a um fornecedor registado em «Fornecedores». As chaves ficam guardadas só no servidor e nunca voltam a ser mostradas.
        Enquanto não houver contrato com um fornecedor, use o modo de teste: tudo funciona, mas as mensagens ficam «simuladas».
      </p>
      <div className="grid xl:grid-cols-3 gap-4">
        {(["SMS", "EMAIL", "WHATSAPP"] as CanalComunicacao[]).map(k => canais.find(c => c.canal === k)).filter(Boolean).map(c => (
          <React.Fragment key={c!.canal}>
            <CartaoCanal canal={c!} fornecedores={fornecedores} editavel={editavel} onGuardado={onGuardado}
              onAddNotification={onAddNotification} onRegistar={onRegistar} />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
