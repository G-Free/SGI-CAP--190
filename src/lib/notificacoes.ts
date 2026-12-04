/** Envio de mensagens aos militantes através da fila de comunicações. */
import { supabase, mensagemErro } from "./supabase";
import type { CanalComunicacao } from "../types";

export const CANAIS: { id: CanalComunicacao; nome: string }[] = [
  { id: "SMS", nome: "SMS" },
  { id: "EMAIL", nome: "Email" },
  { id: "WHATSAPP", nome: "WhatsApp" },
];

export const FORNECEDORES: Record<CanalComunicacao, { id: string; nome: string; parametros: { chave: string; rotulo: string; ajuda?: string }[]; remetente: string; chave: string }[]> = {
  SMS: [
    { id: "teste", nome: "Modo de teste (sem envio)", parametros: [], remetente: "Remetente", chave: "" },
    { id: "africastalking", nome: "Africa's Talking", parametros: [{ chave: "utilizador", rotulo: "Nome de utilizador (username)", ajuda: "«sandbox» para testes na plataforma deles" }], remetente: "Sender ID / short code (opcional)", chave: "API Key" },
    { id: "twilio", nome: "Twilio", parametros: [{ chave: "account_sid", rotulo: "Account SID" }], remetente: "Número remetente (+1…)", chave: "Auth Token" },
    { id: "brevo", nome: "Brevo", parametros: [], remetente: "Remetente (até 11 caracteres)", chave: "API Key" },
  ],
  EMAIL: [
    { id: "teste", nome: "Modo de teste (sem envio)", parametros: [], remetente: "Remetente", chave: "" },
    { id: "resend", nome: "Resend", parametros: [], remetente: "Remetente (ex.: CAP-190 <avisos@dominio.ao>)", chave: "API Key" },
    { id: "brevo", nome: "Brevo", parametros: [{ chave: "nome_remetente", rotulo: "Nome do remetente" }], remetente: "Email remetente (verificado na Brevo)", chave: "API Key" },
  ],
  WHATSAPP: [
    { id: "teste", nome: "Modo de teste (sem envio)", parametros: [], remetente: "Remetente", chave: "" },
    { id: "meta", nome: "WhatsApp Business (Meta Cloud API)", parametros: [
      { chave: "phone_number_id", rotulo: "Phone Number ID" },
      { chave: "modelo", rotulo: "Nome do modelo aprovado", ajuda: "Obrigatório para mensagens iniciadas pelo CAP-190; o texto vai como parâmetro {{1}}" },
      { chave: "idioma", rotulo: "Idioma do modelo", ajuda: "ex.: pt_PT" },
    ], remetente: "Número (informativo)", chave: "Access Token" },
    { id: "twilio", nome: "Twilio WhatsApp", parametros: [{ chave: "account_sid", rotulo: "Account SID" }], remetente: "Número WhatsApp remetente (+1…)", chave: "Auth Token" },
  ],
};

export const CAMPOS_MODELO: Record<string, { chave: string; descricao: string }[]> = {
  COBRANCA: [{ chave: "nome", descricao: "nome do militante" }, { chave: "meses", descricao: "meses em atraso" }, { chave: "valor", descricao: "valor em dívida" }],
  ANIVERSARIO: [{ chave: "nome", descricao: "nome do militante" }],
  CONVITE: [{ chave: "nome", descricao: "nome do militante" }, { chave: "actividade", descricao: "título" }, { chave: "data", descricao: "data" }, { chave: "local", descricao: "local" }],
  MANUAL: [{ chave: "nome", descricao: "nome do militante" }],
};

/** Substitui {campo} pelos valores (pré-visualização; o servidor faz o mesmo). */
export function preencher(texto: string, campos: Record<string, string | number>): string {
  return Object.entries(campos).reduce((t, [k, v]) => t.split(`{${k}}`).join(String(v)), texto);
}

/** Nº de SMS necessários (160 caracteres GSM, 70 se houver caracteres especiais). */
export function partesSms(texto: string): number {
  const gsm = /^[\n\r -~£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/.test(texto);
  const unica = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  return texto.length <= unica ? 1 : Math.ceil(texto.length / multi);
}

export interface ResultadoEnvio {
  emFila: number;
  erro?: string;
  resumo?: { enviadas: number; simuladas: number; falhadas: number; repetir: number };
}

/** Pede o processamento imediato da fila (a Edge Function envia pelos canais configurados). */
export async function processarFila(): Promise<ResultadoEnvio["resumo"] | undefined> {
  const { data, error } = await supabase.functions.invoke("notificacoes", { body: { accao: "processar" } });
  if (error) return undefined;
  return (data as { resumo?: ResultadoEnvio["resumo"] })?.resumo;
}

/** Coloca mensagens na fila para os militantes indicados e pede o envio imediato. */
export async function enviarMensagens(
  militantes: string[], canal: CanalComunicacao, assunto: string, corpo: string,
): Promise<ResultadoEnvio> {
  const { data, error } = await supabase.rpc("enfileirar_mensagens", {
    p_militantes: militantes, p_canal: canal, p_assunto: assunto, p_corpo: corpo,
  });
  if (error) return { emFila: 0, erro: mensagemErro(error) };
  const emFila = Number(data ?? 0);
  if (emFila === 0) return { emFila, erro: "Nenhum destinatário tem contacto para este canal (ou falta o consentimento)." };
  return { emFila, resumo: await processarFila() };
}

export function descreverResultado(r: ResultadoEnvio): string {
  if (r.erro) return r.erro;
  const s = r.resumo;
  if (!s) return `${r.emFila} mensagem(ns) em fila; serão enviadas nos próximos minutos.`;
  const partes = [
    s.enviadas && `${s.enviadas} enviada(s)`,
    s.simuladas && `${s.simuladas} simulada(s) (modo de teste)`,
    s.repetir && `${s.repetir} a repetir`,
    s.falhadas && `${s.falhadas} falhada(s)`,
  ].filter(Boolean);
  return partes.length ? partes.join(", ") + "." : `${r.emFila} mensagem(ns) em fila.`;
}
