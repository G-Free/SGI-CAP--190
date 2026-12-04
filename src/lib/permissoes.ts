import type { ActiveTab, UserRole } from "../types";

/**
 * Catálogo de permissões (espelha public.permissoes). A base de dados é que
 * aplica as permissões; aqui servem só para mostrar/esconder menus e botões.
 */
export const PERMISSOES = [
  "militantes.ver", "militantes.editar", "militantes.eliminar",
  "quotas.ver", "quotas.registar", "quotas.estornar",
  "partilha.elaborar", "partilha.autorizar", "partilha.configurar",
  "actividades.ver", "actividades.editar", "campanha.configurar",
  "indicadores.ver",
  "relatorios.cadastrais", "relatorios.financeiros",
  "utilizadores.gerir", "auditoria.ver", "dados.importar",
  "notificacoes.ver", "notificacoes.enviar", "notificacoes.configurar",
  "configuracoes.ver", "configuracoes.gerir", "configuracoes.aprovar",
] as const;

export type Permissao = (typeof PERMISSOES)[number];

/** Que permissões abrem cada módulo do menu (basta uma). DASHBOARD e INSTRUÇÕES: todos. */
const MODULOS: { tab: ActiveTab; qualquer: Permissao[] }[] = [
  { tab: "DASHBOARD", qualquer: [] },
  { tab: "MILITANTES", qualquer: ["militantes.ver", "militantes.editar", "militantes.eliminar"] },
  { tab: "QUOTAS", qualquer: ["quotas.registar", "quotas.estornar", "partilha.elaborar", "partilha.autorizar", "partilha.configurar"] },
  { tab: "INDICADORES", qualquer: ["indicadores.ver"] },
  { tab: "CRESCIMENTO", qualquer: ["indicadores.ver"] },
  { tab: "PLANEAMENTO", qualquer: ["actividades.ver", "actividades.editar", "campanha.configurar"] },
  { tab: "RELATORIOS", qualquer: ["relatorios.cadastrais", "relatorios.financeiros"] },
  { tab: "UTILIZADORES", qualquer: ["utilizadores.gerir"] },
  { tab: "AUDITORIA", qualquer: ["auditoria.ver"] },
  { tab: "COMUNICACOES", qualquer: ["notificacoes.ver", "notificacoes.enviar", "notificacoes.configurar"] },
  { tab: "CONFIGURACOES", qualquer: ["configuracoes.ver", "configuracoes.gerir", "configuracoes.aprovar"] },
  { tab: "INSTRUCOES", qualquer: [] },
];

/** Módulo controlado por uma funcionalidade (feature flag) da Central de Configurações. */
export const FUNCIONALIDADE_DO_MODULO: Partial<Record<ActiveTab, string>> = {
  PLANEAMENTO: "planeamento", INDICADORES: "indicadores", CRESCIMENTO: "crescimento",
  RELATORIOS: "relatorios", COMUNICACOES: "comunicacoes", IMPORTAR: "importar",
};

/**
 * Módulos que o utilizador vê: permissões do perfil e, se já carregadas,
 * funcionalidades activas (null = não filtrar).
 */
export function tabsPermitidas(permissoes: readonly string[], funcionalidades: readonly string[] | null = null): ActiveTab[] {
  return tabsPorPermissao(permissoes).filter(t => {
    const f = FUNCIONALIDADE_DO_MODULO[t];
    return !f || funcionalidades === null || funcionalidades.includes(f);
  });
}

function tabsPorPermissao(permissoes: readonly string[]): ActiveTab[] {
  const tabs = MODULOS.filter(m => m.qualquer.length === 0 || m.qualquer.some(p => permissoes.includes(p))).map(m => m.tab);
  // Importar: exige a permissão do módulo e poder gravar militantes ou quotas.
  if (permissoes.includes("dados.importar") && (permissoes.includes("militantes.editar") || permissoes.includes("quotas.registar"))) {
    tabs.splice(tabs.indexOf("INSTRUCOES"), 0, "IMPORTAR");
  }
  return tabs;
}

/**
 * Variante visual do painel e dos ecrãs (financeira, cadastral ou geral).
 * Perfis personalizados recebem a variante que melhor corresponde às suas permissões.
 */
export function varianteVisual(permissoes: readonly string[]): UserRole {
  const tem = (p: Permissao) => permissoes.includes(p);
  if (tem("utilizadores.gerir") || (tem("militantes.editar") && tem("quotas.registar"))) return "Administrador";
  if (tem("quotas.registar") || tem("quotas.estornar") || tem("partilha.elaborar") || tem("relatorios.financeiros")) {
    return "Tesoureiro";
  }
  return "Secretário";
}
