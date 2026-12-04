// Ligadores às APIs de envio (SMS, Email, WhatsApp).
// Sem dependências: recebem `fetch` para poderem ser testados fora do Deno.

export type Canal = "SMS" | "EMAIL" | "WHATSAPP";

export interface ConfigCanal {
  canal: Canal;
  fornecedor: string;
  activo: boolean;
  modo_teste: boolean;
  remetente: string;
  parametros: Record<string, string | number | boolean>;
  limite_diario: number;
  chave: string | null;
}

export interface Envio {
  destino: string; // +2449… ou email
  assunto: string;
  corpo: string;
}

export interface Resultado {
  ok: boolean;
  id?: string;
  erro?: string;
  /** Erro que não vale a pena repetir (dados ou credenciais inválidos). */
  definitivo?: boolean;
}

type Fetch = typeof fetch;

const TIMEOUT_MS = 15000;

async function pedido(f: Fetch, url: string, init: RequestInit): Promise<{ status: number; corpo: any; texto: string }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await f(url, { ...init, signal: ctl.signal });
    const texto = await r.text();
    let corpo: any = null;
    try { corpo = JSON.parse(texto); } catch { /* resposta não JSON */ }
    return { status: r.status, corpo, texto };
  } finally {
    clearTimeout(t);
  }
}

function falha(status: number, detalhe: string): Resultado {
  // 4xx (excepto 408/429) indica dados/credenciais errados: não repetir.
  const definitivo = status >= 400 && status < 500 && status !== 408 && status !== 429;
  return { ok: false, erro: `HTTP ${status}: ${detalhe}`.slice(0, 480), definitivo };
}

const basic = (u: string, p: string) => "Basic " + btoa(`${u}:${p}`);
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const p = (c: ConfigCanal, k: string) => String(c.parametros?.[k] ?? "").trim();

// ---------------------------------------------------------------------------
// SMS
async function africasTalking(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado> {
  const utilizador = p(c, "utilizador");
  if (!utilizador) return { ok: false, erro: "Africa's Talking: falta o nome de utilizador (parâmetro «utilizador»).", definitivo: true };
  const base = utilizador === "sandbox" ? "https://api.sandbox.africastalking.com" : "https://api.africastalking.com";
  const dados: Record<string, string> = { username: utilizador, to: e.destino, message: e.corpo };
  if (c.remetente) dados.from = c.remetente;
  const r = await pedido(f, `${base}/version1/messaging`, {
    method: "POST",
    headers: { apiKey: c.chave ?? "", Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: form(dados),
  });
  if (r.status >= 300) return falha(r.status, r.texto);
  const dest = r.corpo?.SMSMessageData?.Recipients?.[0];
  if (!dest) return { ok: false, erro: r.corpo?.SMSMessageData?.Message ?? "Resposta sem destinatário.", definitivo: true };
  // 100 Processed, 101 Sent, 102 Queued; 4xx/5xx são recusas.
  if (dest.statusCode >= 100 && dest.statusCode < 200) return { ok: true, id: dest.messageId };
  return { ok: false, erro: `Africa's Talking: ${dest.status}`, definitivo: true };
}

async function twilio(f: Fetch, c: ConfigCanal, e: Envio, whatsapp: boolean): Promise<Resultado> {
  const sid = p(c, "account_sid");
  if (!sid) return { ok: false, erro: "Twilio: falta o Account SID (parâmetro «account_sid»).", definitivo: true };
  if (!c.remetente) return { ok: false, erro: "Twilio: falta o número remetente.", definitivo: true };
  const pre = whatsapp ? "whatsapp:" : "";
  const de = c.remetente.startsWith("whatsapp:") || !whatsapp ? c.remetente : pre + c.remetente;
  const r = await pedido(f, `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: basic(sid, c.chave ?? ""), "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ To: pre + e.destino, From: de, Body: e.corpo }),
  });
  if (r.status >= 300) return falha(r.status, r.corpo?.message ?? r.texto);
  return { ok: true, id: r.corpo?.sid };
}

async function brevoSms(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado> {
  const r = await pedido(f, "https://api.brevo.com/v3/transactionalSMS/sms", {
    method: "POST",
    headers: { "api-key": c.chave ?? "", "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: (c.remetente || "CAP190").slice(0, 11), recipient: e.destino.replace(/^\+/, ""), content: e.corpo, type: "transactional" }),
  });
  if (r.status >= 300) return falha(r.status, r.corpo?.message ?? r.texto);
  return { ok: true, id: String(r.corpo?.messageId ?? r.corpo?.reference ?? "") };
}

// ---------------------------------------------------------------------------
// Email
async function resend(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado> {
  if (!c.remetente) return { ok: false, erro: "Resend: falta o remetente (ex.: CAP-190 <avisos@dominio.ao>).", definitivo: true };
  const r = await pedido(f, "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${c.chave ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: c.remetente, to: [e.destino], subject: e.assunto || "CAP-190", text: e.corpo }),
  });
  if (r.status >= 300) return falha(r.status, r.corpo?.message ?? r.texto);
  return { ok: true, id: r.corpo?.id };
}

async function brevoEmail(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado> {
  if (!c.remetente) return { ok: false, erro: "Brevo: falta o email remetente.", definitivo: true };
  const r = await pedido(f, "https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": c.chave ?? "", "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { email: c.remetente, name: p(c, "nome_remetente") || "CAP-190" },
      to: [{ email: e.destino }],
      subject: e.assunto || "CAP-190",
      textContent: e.corpo,
    }),
  });
  if (r.status >= 300) return falha(r.status, r.corpo?.message ?? r.texto);
  return { ok: true, id: r.corpo?.messageId };
}

// ---------------------------------------------------------------------------
// WhatsApp (Meta Cloud API). Mensagens iniciadas pela organização exigem um
// modelo aprovado pela Meta: o texto vai como 1.º parâmetro do corpo do modelo.
async function meta(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado> {
  const idNumero = p(c, "phone_number_id");
  if (!idNumero) return { ok: false, erro: "WhatsApp: falta o Phone Number ID (parâmetro «phone_number_id»).", definitivo: true };
  const modelo = p(c, "modelo");
  const para = e.destino.replace(/\D/g, "");
  const corpo = modelo
    ? {
        messaging_product: "whatsapp", to: para, type: "template",
        template: {
          name: modelo,
          language: { code: p(c, "idioma") || "pt_PT" },
          components: [{ type: "body", parameters: [{ type: "text", text: e.corpo.slice(0, 1000) }] }],
        },
      }
    : { messaging_product: "whatsapp", to: para, type: "text", text: { body: e.corpo } };
  const r = await pedido(f, `https://graph.facebook.com/v21.0/${encodeURIComponent(idNumero)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.chave ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (r.status >= 300) return falha(r.status, r.corpo?.error?.message ?? r.texto);
  return { ok: true, id: r.corpo?.messages?.[0]?.id };
}

// ---------------------------------------------------------------------------
export const FORNECEDORES: Record<Canal, string[]> = {
  SMS: ["teste", "africastalking", "twilio", "brevo"],
  EMAIL: ["teste", "resend", "brevo"],
  WHATSAPP: ["teste", "meta", "twilio"],
};

/** Envia uma mensagem; em modo de teste não contacta nenhuma API. */
export async function enviar(f: Fetch, c: ConfigCanal, e: Envio): Promise<Resultado & { simulada?: boolean }> {
  if (!c.activo) return { ok: false, erro: `Canal ${c.canal} desligado.`, definitivo: true };
  if (c.modo_teste || c.fornecedor === "teste") return { ok: true, simulada: true, id: `teste-${Date.now()}` };
  if (!c.chave) return { ok: false, erro: `Falta a chave API do canal ${c.canal}.`, definitivo: true };
  try {
    switch (`${c.canal}:${c.fornecedor}`) {
      case "SMS:africastalking": return await africasTalking(f, c, e);
      case "SMS:twilio": return await twilio(f, c, e, false);
      case "SMS:brevo": return await brevoSms(f, c, e);
      case "EMAIL:resend": return await resend(f, c, e);
      case "EMAIL:brevo": return await brevoEmail(f, c, e);
      case "WHATSAPP:meta": return await meta(f, c, e);
      case "WHATSAPP:twilio": return await twilio(f, c, e, true);
      default: return { ok: false, erro: `Fornecedor «${c.fornecedor}» não suportado para ${c.canal}.`, definitivo: true };
    }
  } catch (err) {
    const msg = err instanceof Error ? (err.name === "AbortError" ? "Tempo de resposta esgotado." : err.message) : String(err);
    return { ok: false, erro: msg.slice(0, 480) };
  }
}
