import type { ActiveTab, UserRole } from "../types";

/**
 * Módulos visíveis por perfil. É apenas navegação: as permissões efectivas
 * são aplicadas na base de dados (RLS) — ver supabase/migrations.
 */
export const TABS_POR_PERFIL: Record<UserRole, ActiveTab[]> = {
  Administrador: ["DASHBOARD", "MILITANTES", "QUOTAS", "INDICADORES", "CRESCIMENTO", "PLANEAMENTO", "RELATORIOS", "INSTRUCOES"],
  Tesoureiro: ["DASHBOARD", "MILITANTES", "QUOTAS", "RELATORIOS"],
  Secretário: ["DASHBOARD", "MILITANTES", "RELATORIOS"],
};
