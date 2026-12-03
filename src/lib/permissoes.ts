import type { ActiveTab, UserRole } from "../types";

/**
 * Módulos visíveis por perfil. É apenas navegação: as permissões efectivas
 * são aplicadas na base de dados (RLS) — ver supabase/migrations.
 */
export const TABS_POR_PERFIL: Record<UserRole, ActiveTab[]> = {
  Administrador: [
    "DASHBOARD", "MILITANTES", "QUOTAS", "INDICADORES", "CRESCIMENTO", "PLANEAMENTO", "RELATORIOS",
    "UTILIZADORES", "AUDITORIA", "INSTRUCOES",
  ],
  Tesoureiro: ["DASHBOARD", "MILITANTES", "QUOTAS", "RELATORIOS"],
  Secretário: ["DASHBOARD", "MILITANTES", "RELATORIOS"],
};

export const PERFIS: UserRole[] = ["Administrador", "Tesoureiro", "Secretário"];

type Acesso = "total" | "leitura" | "parcial" | "nenhum";

/** Matriz de permissões apresentada no módulo «Utilizadores e Permissões». */
export const MATRIZ_PERMISSOES: { operacao: string; acesso: Record<UserRole, Acesso>; nota?: string }[] = [
  { operacao: "Consultar militantes", acesso: { Administrador: "total", Tesoureiro: "leitura", Secretário: "total" } },
  { operacao: "Registar e editar militantes", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "total" } },
  { operacao: "Eliminar militantes (com motivo)", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "nenhum" } },
  { operacao: "Registar quotas", acesso: { Administrador: "total", Tesoureiro: "total", Secretário: "nenhum" } },
  { operacao: "Estornar quotas (com motivo)", acesso: { Administrador: "total", Tesoureiro: "total", Secretário: "nenhum" } },
  { operacao: "Elaborar a partilha mensal", acesso: { Administrador: "total", Tesoureiro: "total", Secretário: "nenhum" } },
  { operacao: "Autorizar a partilha mensal", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "nenhum" }, nota: "Quem elabora não pode autorizar." },
  { operacao: "Alterar o modelo de partilha (%)", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "nenhum" } },
  { operacao: "Actividades e campanha eleitoral", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "leitura" } },
  { operacao: "Relatórios e exportações", acesso: { Administrador: "total", Tesoureiro: "parcial", Secretário: "parcial" }, nota: "Cada perfil vê os relatórios da sua área." },
  { operacao: "Gerir utilizadores e perfis", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "nenhum" } },
  { operacao: "Consultar a auditoria", acesso: { Administrador: "total", Tesoureiro: "nenhum", Secretário: "nenhum" } },
  { operacao: "Verificação em dois passos obrigatória", acesso: { Administrador: "total", Tesoureiro: "total", Secretário: "nenhum" } },
];
