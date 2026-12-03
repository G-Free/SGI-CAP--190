import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** true quando as variáveis de ambiente do Supabase estão definidas. */
export const supabaseConfigured = Boolean(url && anonKey);

/**
 * Cliente Supabase. A chave "anon" é pública por natureza: toda a protecção
 * dos dados é feita na base de dados (Row Level Security), nunca no navegador.
 */
export const supabase: SupabaseClient = createClient(
  url ?? "http://localhost:54321",
  anonKey ?? "public-anon-key-not-configured",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Sessões terminam ao fechar o separador; nada persiste entre visitas.
      storage: typeof window !== "undefined" ? window.sessionStorage : undefined,
    },
  },
);

/** Converte erros do PostgREST/Postgres em mensagens legíveis em português. */
export function mensagemErro(err: unknown): string {
  const e = err as { message?: string; code?: string; details?: string } | null;
  if (!e) return "Erro desconhecido.";
  switch (e.code) {
    case "23505":
      if (e.message?.includes("militantes_numero_cartao_unico")) return "Já existe um militante com este número de cartão.";
      if (e.message?.includes("quotas_uma_por_mes")) return "Já existe uma quota paga para este militante neste mês.";
      return "Registo duplicado.";
    case "23514":
      return "Dados inválidos: verifique os campos do formulário.";
    case "42501":
      return e.message && !e.message.startsWith("permission denied") && !e.message.startsWith("new row violates")
        ? e.message
        : "O seu perfil não tem permissão para esta operação.";
    case "PGRST301":
      return "A sessão expirou. Inicie sessão novamente.";
    default:
      return e.message || "Erro inesperado.";
  }
}
