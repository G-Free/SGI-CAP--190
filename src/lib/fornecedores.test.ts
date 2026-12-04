import { describe, expect, it, vi } from "vitest";
import { enviar, type ConfigCanal } from "../../supabase/functions/notificacoes/fornecedores";

const base = (o: Partial<ConfigCanal>): ConfigCanal => ({
  canal: "SMS", fornecedor: "teste", activo: true, modo_teste: false, remetente: "", parametros: {}, limite_diario: 100, chave: "k", ...o,
});
const envio = { destino: "+244923111222", assunto: "Assunto", corpo: "Olá João" };
const resposta = (status: number, corpo: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

describe("ligadores de envio", () => {
  it("modo de teste não contacta nenhuma API", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    const r = await enviar(f, base({ fornecedor: "africastalking", modo_teste: true }), envio);
    expect(r).toMatchObject({ ok: true, simulada: true });
    expect(f).not.toHaveBeenCalled();
  });

  it("canal desligado ou sem chave falha de forma definitiva", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    expect(await enviar(f, base({ activo: false }), envio)).toMatchObject({ ok: false, definitivo: true });
    expect(await enviar(f, base({ fornecedor: "twilio", chave: null }), envio)).toMatchObject({ ok: false, definitivo: true });
  });

  it("Africa's Talking (sandbox) envia formulário com a chave no cabeçalho", async () => {
    const f = resposta(201, { SMSMessageData: { Recipients: [{ statusCode: 101, status: "Success", messageId: "ATX1" }] } });
    const r = await enviar(f, base({ fornecedor: "africastalking", parametros: { utilizador: "sandbox" }, remetente: "CAP190" }), envio);
    expect(r).toEqual({ ok: true, id: "ATX1" });
    const [url, init] = (f as any).mock.calls[0];
    expect(url).toBe("https://api.sandbox.africastalking.com/version1/messaging");
    expect(init.headers.apiKey).toBe("k");
    expect(String(init.body)).toContain("to=%2B244923111222");
    expect(String(init.body)).toContain("from=CAP190");
  });

  it("Twilio WhatsApp usa o prefixo whatsapp:", async () => {
    const f = resposta(201, { sid: "SM1" });
    const r = await enviar(f, base({ canal: "WHATSAPP", fornecedor: "twilio", parametros: { account_sid: "AC1" }, remetente: "+14155238886" }), envio);
    expect(r).toEqual({ ok: true, id: "SM1" });
    const body = new URLSearchParams(String((f as any).mock.calls[0][1].body));
    expect(body.get("To")).toBe("whatsapp:+244923111222");
    expect(body.get("From")).toBe("whatsapp:+14155238886");
  });

  it("Meta usa modelo aprovado quando configurado", async () => {
    const f = resposta(200, { messages: [{ id: "wamid.1" }] });
    await enviar(f, base({ canal: "WHATSAPP", fornecedor: "meta", parametros: { phone_number_id: "123", modelo: "aviso_cap190" } }), envio);
    const [url, init] = (f as any).mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v21.0/123/messages");
    const b = JSON.parse(init.body);
    expect(b.to).toBe("244923111222");
    expect(b.template.name).toBe("aviso_cap190");
    expect(b.template.components[0].parameters[0].text).toBe("Olá João");
  });

  it("Resend e Brevo enviam email com assunto", async () => {
    const f = resposta(200, { id: "re_1" });
    expect(await enviar(f, base({ canal: "EMAIL", fornecedor: "resend", remetente: "CAP <a@b.ao>" }), { ...envio, destino: "j@x.ao" })).toEqual({ ok: true, id: "re_1" });
    expect(JSON.parse((f as any).mock.calls[0][1].body)).toMatchObject({ to: ["j@x.ao"], subject: "Assunto", text: "Olá João" });
    const g = resposta(201, { messageId: "<b1>" });
    expect(await enviar(g, base({ canal: "EMAIL", fornecedor: "brevo", remetente: "a@b.ao" }), { ...envio, destino: "j@x.ao" })).toEqual({ ok: true, id: "<b1>" });
  });

  it("erros 4xx são definitivos; 5xx e 429 voltam a tentar", async () => {
    const c = base({ canal: "EMAIL", fornecedor: "resend", remetente: "a@b.ao" });
    expect(await enviar(resposta(401, { message: "API key inválida" }), c, envio)).toMatchObject({ ok: false, definitivo: true });
    expect(await enviar(resposta(429, {}), c, envio)).toMatchObject({ ok: false, definitivo: false });
    expect(await enviar(resposta(503, {}), c, envio)).toMatchObject({ ok: false, definitivo: false });
  });

  it("falha de rede não é definitiva", async () => {
    const f = vi.fn(async () => { throw new Error("rede em baixo"); }) as unknown as typeof fetch;
    expect(await enviar(f, base({ canal: "EMAIL", fornecedor: "resend", remetente: "a@b.ao" }), envio)).toEqual({ ok: false, erro: "rede em baixo" });
  });
});
