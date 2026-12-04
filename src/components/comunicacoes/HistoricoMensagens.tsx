import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Send, RotateCcw, Ban, Loader2, Zap } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { usePode } from "../../auth/sessao";
import { processarFila } from "../../lib/notificacoes";
import type { EstadoMensagem, MensagemComunicacao } from "../../types";
import type { Notify } from "./ComunicacoesView";

export const ROTULO_TIPO: Record<string, string> = {
  COBRANCA: "Cobrança", ANIVERSARIO: "Aniversário", CONVITE: "Convite", MANUAL: "Manual", TESTE: "Teste",
};
const ESTILO_ESTADO: Record<EstadoMensagem, { rotulo: string; cls: string }> = {
  PENDENTE: { rotulo: "Pendente", cls: "bg-zinc-100 text-zinc-700" },
  A_ENVIAR: { rotulo: "A enviar", cls: "bg-blue-100 text-blue-800" },
  ENVIADA: { rotulo: "Enviada", cls: "bg-green-100 text-green-800" },
  SIMULADA: { rotulo: "Simulada", cls: "bg-amber-100 text-amber-800" },
  FALHADA: { rotulo: "Falhada", cls: "bg-red-100 text-red-800" },
  CANCELADA: { rotulo: "Cancelada", cls: "bg-zinc-200 text-zinc-500" },
};

const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-AO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export function HistoricoMensagens({ onAddNotification }: { onAddNotification: Notify }) {
  const pode = usePode();
  const [lista, setLista] = useState<MensagemComunicacao[]>([]);
  const [aCarregar, setACarregar] = useState(false);
  const [aProcessar, setAProcessar] = useState(false);
  const [filtros, setFiltros] = useState({ tipo: "", canal: "", estado: "", texto: "" });
  const [aberta, setAberta] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setACarregar(true);
    let q = supabase.from("mensagens")
      .select("id,tipo,canal,militante_id,destinatario,destino,assunto,corpo,estado,tentativas,erro,fornecedor,criado_em,enviado_em,agendado_para")
      .order("criado_em", { ascending: false }).limit(500);
    if (filtros.tipo) q = q.eq("tipo", filtros.tipo);
    if (filtros.canal) q = q.eq("canal", filtros.canal);
    if (filtros.estado) q = q.eq("estado", filtros.estado);
    const { data, error } = await q;
    setACarregar(false);
    if (error) onAddNotification({ type: "error", title: "Erro ao carregar mensagens", message: mensagemErro(error) });
    else setLista((data ?? []) as MensagemComunicacao[]);
  }, [filtros.tipo, filtros.canal, filtros.estado, onAddNotification]);

  useEffect(() => { void carregar(); }, [carregar]);

  const visiveis = useMemo(() => {
    const t = filtros.texto.trim().toLowerCase();
    return t ? lista.filter(m => `${m.destinatario} ${m.destino} ${m.corpo}`.toLowerCase().includes(t)) : lista;
  }, [lista, filtros.texto]);

  const contagem = useMemo(() => {
    const c: Record<string, number> = {};
    lista.forEach(m => { c[m.estado] = (c[m.estado] ?? 0) + 1; });
    return c;
  }, [lista]);

  const gerarEEnviar = async (gerar: boolean) => {
    setAProcessar(true);
    try {
      let geradas = 0;
      if (gerar) {
        const { data, error } = await supabase.rpc("gerar_notificacoes");
        if (error) throw error;
        geradas = Number(data ?? 0);
      }
      const r = await processarFila();
      onAddNotification({
        type: "success",
        title: gerar ? "Mensagens automáticas de hoje" : "Fila processada",
        message: `${gerar ? `${geradas} nova(s) gerada(s). ` : ""}${r ? `${r.enviadas} enviada(s), ${r.simuladas} simulada(s), ${r.falhadas} falhada(s), ${r.repetir} a repetir.` : "Envio pedido."}`,
      });
    } catch (e) {
      onAddNotification({ type: "error", title: "Erro ao processar", message: mensagemErro(e) });
    } finally {
      setAProcessar(false);
      void carregar();
    }
  };

  const accao = async (fn: "repetir_mensagem" | "cancelar_mensagem", id: string) => {
    const { error } = await supabase.rpc(fn, { p_id: id });
    if (error) onAddNotification({ type: "error", title: "Erro", message: mensagemErro(error) });
    else if (fn === "repetir_mensagem") await processarFila();
    void carregar();
  };

  const sel = "text-xs font-bold border border-zinc-300 rounded-lg px-2 py-1.5 bg-white";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {(["PENDENTE", "ENVIADA", "SIMULADA", "FALHADA", "CANCELADA"] as EstadoMensagem[]).map(e => (
          <button key={e} type="button" onClick={() => setFiltros(f => ({ ...f, estado: f.estado === e ? "" : e }))}
            className={`text-left bg-white rounded-lg border p-3 shadow-sm cursor-pointer ${filtros.estado === e ? "border-red-700" : "border-zinc-200"}`}>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">{ESTILO_ESTADO[e].rotulo}</p>
            <p className="text-xl font-black text-zinc-900">{contagem[e] ?? 0}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-zinc-100 flex flex-wrap items-center gap-2">
          <select className={sel} value={filtros.tipo} onChange={e => setFiltros(f => ({ ...f, tipo: e.target.value }))} aria-label="Tipo">
            <option value="">Todos os tipos</option>
            {Object.entries(ROTULO_TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className={sel} value={filtros.canal} onChange={e => setFiltros(f => ({ ...f, canal: e.target.value }))} aria-label="Canal">
            <option value="">Todos os canais</option>
            <option value="SMS">SMS</option><option value="EMAIL">Email</option><option value="WHATSAPP">WhatsApp</option>
          </select>
          <input value={filtros.texto} onChange={e => setFiltros(f => ({ ...f, texto: e.target.value }))} placeholder="Pesquisar destinatário ou texto"
            className="flex-1 min-w-40 text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-1.5" aria-label="Pesquisar mensagens" />
          <button type="button" onClick={() => void carregar()} className="flex items-center gap-1 px-3 py-1.5 text-xs font-black border border-zinc-300 rounded-lg bg-white hover:bg-zinc-50 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${aCarregar ? "animate-spin" : ""}`} /> Actualizar
          </button>
          {pode("notificacoes.enviar") && (
            <>
              <button type="button" disabled={aProcessar} onClick={() => void gerarEEnviar(false)} id="processar-fila-btn"
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-black border border-zinc-300 rounded-lg bg-white hover:bg-zinc-50 disabled:opacity-50 cursor-pointer">
                {aProcessar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Enviar pendentes
              </button>
              <button type="button" disabled={aProcessar} onClick={() => void gerarEEnviar(true)} id="gerar-hoje-btn"
                title="Gera já as mensagens automáticas de hoje (normalmente feito à hora definida em Configuração)"
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer">
                <Zap className="w-3.5 h-3.5 text-yellow-400" /> Gerar automáticas de hoje
              </button>
            </>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs" id="tabela-mensagens">
            <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
              <tr>
                <th className="text-left py-2.5 px-3">Data</th>
                <th className="text-left py-2.5 px-3">Tipo</th>
                <th className="text-left py-2.5 px-3">Canal</th>
                <th className="text-left py-2.5 px-3">Destinatário</th>
                <th className="text-left py-2.5 px-3">Mensagem</th>
                <th className="text-left py-2.5 px-3">Estado</th>
                <th className="text-right py-2.5 px-3">Acções</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visiveis.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-zinc-400 font-bold">{aCarregar ? "A carregar…" : "Sem mensagens."}</td></tr>
              )}
              {visiveis.map(m => (
                <React.Fragment key={m.id}>
                  <tr className="hover:bg-zinc-50 cursor-pointer" onClick={() => setAberta(a => (a === m.id ? null : m.id))} id={`mensagem-${m.id}`}>
                    <td className="py-2 px-3 font-mono text-zinc-500 whitespace-nowrap">{dataHora(m.criado_em)}</td>
                    <td className="py-2 px-3 font-bold">{ROTULO_TIPO[m.tipo] ?? m.tipo}</td>
                    <td className="py-2 px-3 font-bold">{m.canal === "WHATSAPP" ? "WhatsApp" : m.canal === "EMAIL" ? "Email" : "SMS"}</td>
                    <td className="py-2 px-3"><span className="font-bold block">{m.destinatario || "—"}</span><span className="font-mono text-[10px] text-zinc-500">{m.destino}</span></td>
                    <td className="py-2 px-3 text-zinc-600 max-w-80 truncate">{m.corpo}</td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${ESTILO_ESTADO[m.estado].cls}`}>{ESTILO_ESTADO[m.estado].rotulo}</span>
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                      {pode("notificacoes.enviar") && m.estado === "FALHADA" && (
                        <button type="button" title="Repetir envio" aria-label="Repetir envio" onClick={() => void accao("repetir_mensagem", m.id)}
                          className="text-zinc-500 hover:text-zinc-900 cursor-pointer mr-2"><RotateCcw className="w-4 h-4" /></button>
                      )}
                      {pode("notificacoes.enviar") && (m.estado === "PENDENTE" || m.estado === "FALHADA") && (
                        <button type="button" title="Cancelar" aria-label="Cancelar mensagem" onClick={() => void accao("cancelar_mensagem", m.id)}
                          className="text-zinc-500 hover:text-red-700 cursor-pointer"><Ban className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                  {aberta === m.id && (
                    <tr className="bg-zinc-50">
                      <td colSpan={7} className="px-4 py-3 text-xs space-y-1">
                        {m.assunto && <p><strong>Assunto:</strong> {m.assunto}</p>}
                        <p className="whitespace-pre-wrap">{m.corpo}</p>
                        <p className="text-zinc-500">
                          Tentativas: {m.tentativas} · Enviada: {dataHora(m.enviado_em)} · Fornecedor: {m.fornecedor ?? "—"}
                          {m.estado === "PENDENTE" && ` · Próximo envio: ${dataHora(m.agendado_para)}`}
                        </p>
                        {m.erro && <p className="text-red-700 font-bold">Erro: {m.erro}</p>}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {lista.length === 500 && <p className="p-3 text-[11px] text-zinc-500 font-semibold">A mostrar as 500 mensagens mais recentes; use os filtros para ver outras.</p>}
      </div>
    </div>
  );
}
