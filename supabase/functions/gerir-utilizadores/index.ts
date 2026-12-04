// Edge Function: gestão de utilizadores do SGI CAP-190.
//
// Acções (POST JSON { accao, ... }):
//   criar           { email, nome, perfil_id } → cria conta com password temporária
//   alterar_email   { utilizador, email }      → muda o email de acesso
//   repor_password  { utilizador }             → nova password temporária
//   repor_mfa       { utilizador }             → remove os factores TOTP
//
// Só quem tem a permissão «utilizadores.gerir» (com 2.º factor, se o perfil o
// exigir) pode chamar esta função.
// A password temporária é devolvida UMA vez ao Administrador e o utilizador é
// obrigado a trocá-la no primeiro acesso. Tudo fica em public.audit_log.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

/** Password temporária de 16 caracteres com maiúsculas, minúsculas, dígitos e símbolos. */
function gerarPassword(): string {
  const grupos = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%*?-_"];
  const todos = grupos.join("");
  const rnd = (n: number) => {
    const b = new Uint32Array(1);
    crypto.getRandomValues(b);
    return b[0] % n;
  };
  const chars = grupos.map(g => g[rnd(g.length)]);
  while (chars.length < 16) chars.push(todos[rnd(todos.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método não suportado." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    // 1. Quem está a chamar?
    const chamador = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: u } = await chamador.auth.getUser();
    if (!u?.user) return json({ error: "Sessão inválida." }, 401);

    const { data: eAdmin, error: erroPerfil } = await chamador.rpc("e_administrador");
    if (erroPerfil || eAdmin !== true) {
      return json({ error: "O seu perfil não permite gerir utilizadores (ou falta a verificação em dois passos)." }, 403);
    }

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const auditar = (operacao: string, registo: string, dados: Record<string, unknown>) =>
      admin.from("audit_log").insert({
        utilizador: u.user!.id,
        tabela: "utilizadores",
        operacao,
        registo_id: registo,
        dados_depois: dados,
      });

    const body = await req.json().catch(() => ({}));

    switch (body.accao) {
      case "criar": {
        const email = String(body.email ?? "").trim().toLowerCase();
        const nome = String(body.nome ?? "").trim();
        const perfilId = String(body.perfil_id ?? "");
        if (!EMAIL_RE.test(email)) return json({ error: "Email inválido." }, 400);
        if (nome.length < 2 || nome.length > 120) return json({ error: "Nome inválido." }, 400);
        const { data: perfil } = await admin.from("perfis").select("id,nome").eq("id", perfilId).maybeSingle();
        if (!perfil) return json({ error: "Perfil inválido." }, 400);

        const password = gerarPassword();
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { nome },
        });
        if (error || !data.user) {
          const duplicado = /already|registered|exists/i.test(error?.message ?? "");
          return json({ error: duplicado ? "Já existe uma conta com este email." : "Não foi possível criar a conta." }, 400);
        }
        const { error: erroUpd } = await admin
          .from("profiles")
          .update({ nome, perfil_id: perfil.id, activo: true, deve_alterar_password: true })
          .eq("id", data.user.id);
        if (erroUpd) return json({ error: "Conta criada, mas falhou a atribuição do perfil." }, 500);

        await auditar("CRIAR_UTILIZADOR", data.user.id, { email, nome, perfil: perfil.nome });
        return json({ id: data.user.id, email, password_temporaria: password });
      }

      case "alterar_email": {
        const id = String(body.utilizador ?? "");
        const email = String(body.email ?? "").trim().toLowerCase();
        if (!EMAIL_RE.test(email)) return json({ error: "Email inválido." }, 400);
        const { data: antes } = await admin.from("profiles").select("email").eq("id", id).maybeSingle();
        if (!antes) return json({ error: "Utilizador não encontrado." }, 404);
        if (antes.email === email) return json({ ok: true });
        const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
        if (error) {
          const duplicado = /already|registered|exists/i.test(error.message ?? "");
          return json({ error: duplicado ? "Já existe uma conta com este email." : "Não foi possível alterar o email." }, 400);
        }
        await admin.from("profiles").update({ email }).eq("id", id);
        await auditar("ALTERAR_EMAIL", id, { email_anterior: antes.email, email });
        return json({ ok: true });
      }

      case "repor_password": {
        const id = String(body.utilizador ?? "");
        if (id === u.user.id) return json({ error: "Use «Alterar password» para a sua própria conta." }, 400);
        const password = gerarPassword();
        const { error } = await admin.auth.admin.updateUserById(id, { password });
        if (error) return json({ error: "Não foi possível repor a password." }, 400);
        await admin.from("profiles").update({ deve_alterar_password: true }).eq("id", id);
        await auditar("REPOR_PASSWORD", id, {});
        return json({ password_temporaria: password });
      }

      case "repor_mfa": {
        const id = String(body.utilizador ?? "");
        if (id === u.user.id) return json({ error: "Não pode repor o seu próprio 2.º factor." }, 400);
        const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: id });
        if (error) return json({ error: "Não foi possível consultar os factores." }, 400);
        for (const f of data?.factors ?? []) {
          await admin.auth.admin.mfa.deleteFactor({ userId: id, id: f.id });
        }
        await auditar("REPOR_MFA", id, { factores_removidos: data?.factors?.length ?? 0 });
        return json({ ok: true });
      }

      default:
        return json({ error: "Acção desconhecida." }, 400);
    }
  } catch (_e) {
    return json({ error: "Erro inesperado." }, 500);
  }
});
