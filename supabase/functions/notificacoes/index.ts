// Edge Function: envio das notificações do SGI CAP-190 (SMS, Email, WhatsApp).
//
// POST { accao: "processar" }
//   Reserva as mensagens pendentes (public.notif_reservar), envia-as pelo
//   fornecedor configurado de cada canal — ou simula, em modo de teste — e
//   regista o resultado (public.notif_concluir). Falhas temporárias voltam à
//   fila (até 3 tentativas).
//
// Quem pode chamar:
//   * o agendamento (pg_cron), com o cabeçalho «x-agendamento» igual ao
//     segredo guardado em privado.parametros_sistema;
//   * um utilizador com a permissão «notificacoes.enviar».
// As chaves das APIs só são lidas aqui, com service_role; nunca saem do servidor.
import { createClient } from "npm:@supabase/supabase-js@2";
import { enviar, type ConfigCanal } from "./fornecedores.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const LOTE = 50;
const ORCAMENTO_MS = 100_000; // pára de reservar novos lotes ao fim deste tempo
const PARALELO = 5;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método não suportado." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // 1. Autorização
  const segredo = req.headers.get("x-agendamento");
  if (segredo) {
    const { data: valido } = await admin.rpc("notif_segredo_agendamento_valido", { p_segredo: segredo });
    if (valido !== true) return json({ error: "Agendamento não autorizado." }, 401);
  } else {
    const chamador = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: u } = await chamador.auth.getUser();
    if (!u?.user) return json({ error: "Sessão inválida." }, 401);
    const { data: pode } = await chamador.rpc("tem_permissao", { p_permissao: "notificacoes.enviar" });
    if (pode !== true) return json({ error: "O seu perfil não permite enviar mensagens." }, 403);
  }

  let corpoPedido: { accao?: string } = {};
  try { corpoPedido = await req.json(); } catch { /* corpo vazio */ }
  if ((corpoPedido.accao ?? "processar") !== "processar") return json({ error: "Acção desconhecida." }, 400);

  // 2. Configuração dos canais (com as chaves)
  const { data: cfg, error: erroCfg } = await admin.rpc("notif_config_envio");
  if (erroCfg) return json({ error: "Não foi possível ler a configuração dos canais." }, 500);
  const canais = new Map<string, ConfigCanal>((cfg as ConfigCanal[]).map(c => [c.canal, c]));

  // 3. Envio por lotes
  const inicio = Date.now();
  const resumo = { enviadas: 0, simuladas: 0, falhadas: 0, repetir: 0 };
  while (Date.now() - inicio < ORCAMENTO_MS) {
    const { data: lote, error } = await admin.rpc("notif_reservar", { p_limite: LOTE });
    if (error) return json({ error: "Falha ao reservar mensagens.", resumo }, 500);
    const msgs = (lote ?? []) as { id: string; canal: string; destino: string; assunto: string; corpo: string; tentativas: number }[];
    if (msgs.length === 0) break;

    for (let i = 0; i < msgs.length; i += PARALELO) {
      await Promise.all(msgs.slice(i, i + PARALELO).map(async m => {
        const c = canais.get(m.canal);
        const r = c
          ? await enviar(fetch, c, { destino: m.destino, assunto: m.assunto, corpo: m.corpo })
          : { ok: false, erro: "Canal desconhecido.", definitivo: true };
        const estado = r.ok ? ("simulada" in r && r.simulada ? "SIMULADA" : "ENVIADA") : "FALHADA";
        await admin.rpc("notif_concluir", {
          p_id: m.id, p_estado: estado, p_erro: r.erro ?? null, p_id_fornecedor: r.id ?? null,
          p_fornecedor: c?.modo_teste ? "teste" : c?.fornecedor ?? null, p_definitivo: !!r.definitivo,
        });
        if (estado === "ENVIADA") resumo.enviadas++;
        else if (estado === "SIMULADA") resumo.simuladas++;
        else if (r.definitivo || m.tentativas >= 3) resumo.falhadas++;
        else resumo.repetir++;
      }));
    }
    if (msgs.length < LOTE) break;
  }

  return json({ ok: true, resumo });
});
