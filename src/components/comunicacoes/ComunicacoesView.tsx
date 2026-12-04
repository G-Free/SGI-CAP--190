/**
 * Módulo «Comunicações»: notificações por SMS, Email e WhatsApp.
 *  - Mensagens: histórico e fila (estado de cada envio, repetir/cancelar)
 *  - Enviar: mensagem manual a um grupo de militantes
 *  - Automáticas: cobrança, aniversário e convite para actividades
 *  - Canais e APIs: fornecedor, chave API, remetente, modo de teste e limites
 */
import React, { useCallback, useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { usePode } from "../../auth/sessao";
import { HistoricoMensagens } from "./HistoricoMensagens";
import { EnviarMensagem } from "./EnviarMensagem";
import { MensagensAutomaticas } from "./MensagensAutomaticas";
import { CanaisApi } from "./CanaisApi";
import { FornecedoresView } from "./FornecedoresView";
import { ConfiguracaoNotificacoes } from "./ConfiguracaoNotificacoes";
import type { CanalConfig, FornecedorComunicacao, ModeloNotificacao, ParametrosNotificacoes } from "../../types";

export type Notify = (n: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;

type Aba = "MENSAGENS" | "ENVIAR" | "AUTOMATICAS" | "CANAIS" | "FORNECEDORES" | "CONFIGURACAO";

export function ComunicacoesView({ onAddNotification }: { onAddNotification: Notify }) {
  const pode = usePode();
  const abas: { id: Aba; nome: string; visivel: boolean }[] = [
    { id: "MENSAGENS", nome: "Mensagens", visivel: pode("notificacoes.ver") },
    { id: "ENVIAR", nome: "Enviar mensagem", visivel: pode("notificacoes.enviar") },
    { id: "AUTOMATICAS", nome: "Mensagens automáticas", visivel: pode("notificacoes.configurar") || pode("notificacoes.ver") },
    { id: "CANAIS", nome: "Canais e APIs", visivel: pode("notificacoes.configurar") || pode("notificacoes.ver") },
    { id: "FORNECEDORES", nome: "Fornecedores", visivel: pode("notificacoes.configurar") || pode("notificacoes.ver") },
    { id: "CONFIGURACAO", nome: "Configuração", visivel: pode("notificacoes.configurar") || pode("notificacoes.ver") },
  ];
  const visiveis = abas.filter(a => a.visivel);
  const [aba, setAba] = useState<Aba>(visiveis[0]?.id ?? "ENVIAR");
  const [canais, setCanais] = useState<CanalConfig[]>([]);
  const [modelos, setModelos] = useState<ModeloNotificacao[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorComunicacao[]>([]);
  const [parametros, setParametros] = useState<ParametrosNotificacoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregarConfig = useCallback(async () => {
    const [c, m, f, p] = await Promise.all([
      supabase.from("canais_comunicacao").select("*").order("canal"),
      supabase.from("modelos_notificacao").select("*").order("tipo"),
      supabase.from("fornecedores_comunicacao").select("*").order("nome"),
      supabase.from("parametros_notificacoes").select("hora_envio,janela_inicio,janela_fim,max_tentativas,indicativo").maybeSingle(),
    ]);
    if (c.error || m.error || f.error || p.error) {
      setErro(mensagemErro(c.error ?? m.error ?? f.error ?? p.error));
      return;
    }
    setFornecedores((f.data ?? []) as FornecedorComunicacao[]);
    setParametros((p.data ?? null) as ParametrosNotificacoes | null);
    setErro(null);
    setCanais((c.data ?? []) as CanalConfig[]);
    setModelos((m.data ?? []) as ModeloNotificacao[]);
  }, []);

  useEffect(() => { void carregarConfig(); }, [carregarConfig]);

  const activos = canais.filter(c => c.activo);
  const emTeste = activos.filter(c => c.modo_teste);

  return (
    <div className="space-y-6" id="comunicacoes-view">
      <div>
        <h2 className="text-xl font-black text-zinc-900 uppercase tracking-tight flex items-center gap-2">
          <MessageSquareText className="w-6 h-6 text-red-700" /> Comunicações
        </h2>
        <p className="text-xs font-semibold text-zinc-500 mt-1">
          Notificações de cobrança, aniversário e convites para actividades por SMS, Email e WhatsApp. As mensagens automáticas
          são geradas todos os dias{parametros ? ` às ${String(parametros.hora_envio).padStart(2, "0")}:00` : ""} e enviadas pelos canais configurados.
        </p>
      </div>

      {canais.length > 0 && (activos.length === 0 || emTeste.length > 0) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-900" id="aviso-modo-teste">
          {activos.length === 0
            ? "Nenhum canal está activo: as mensagens não são geradas nem enviadas. Active pelo menos um canal em «Canais e APIs»."
            : `Em modo de teste (${emTeste.map(c => c.canal).join(", ")}): as mensagens ficam registadas como «simuladas» e não são entregues. Registe o fornecedor, ligue-o ao canal, cole a chave API e desligue o modo de teste — o separador «Configuração» mostra o que falta.`}
        </div>
      )}
      {erro && <p className="text-xs font-bold text-red-700" role="alert">{erro}</p>}

      <div className="flex gap-1 border-b border-zinc-200 overflow-x-auto">
        {visiveis.map(a => (
          <button key={a.id} type="button" onClick={() => setAba(a.id)} id={`comunicacoes-aba-${a.id.toLowerCase()}`}
            className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 whitespace-nowrap cursor-pointer ${
              aba === a.id ? "border-red-700 text-red-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}>
            {a.nome}
          </button>
        ))}
      </div>

      {aba === "MENSAGENS" && <HistoricoMensagens onAddNotification={onAddNotification} />}
      {aba === "ENVIAR" && <EnviarMensagem canais={canais} onAddNotification={onAddNotification} onEnviado={() => setAba(pode("notificacoes.ver") ? "MENSAGENS" : "ENVIAR")} />}
      {aba === "AUTOMATICAS" && (
        <MensagensAutomaticas modelos={modelos} canais={canais} editavel={pode("notificacoes.configurar")}
          onGuardado={carregarConfig} onAddNotification={onAddNotification} />
      )}
      {aba === "CANAIS" && (
        <CanaisApi canais={canais} fornecedores={fornecedores} editavel={pode("notificacoes.configurar")} onGuardado={carregarConfig}
          onAddNotification={onAddNotification} onRegistar={() => setAba("FORNECEDORES")} />
      )}
      {aba === "FORNECEDORES" && (
        <FornecedoresView fornecedores={fornecedores} canais={canais} editavel={pode("notificacoes.configurar")}
          onGuardado={carregarConfig} onAddNotification={onAddNotification} />
      )}
      {aba === "CONFIGURACAO" && (
        <ConfiguracaoNotificacoes parametros={parametros} canais={canais} fornecedores={fornecedores} modelos={modelos}
          editavel={pode("notificacoes.configurar")} onGuardado={carregarConfig} onAddNotification={onAddNotification} onIrPara={setAba} />
      )}
    </div>
  );
}
