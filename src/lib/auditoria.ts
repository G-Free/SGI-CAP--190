/** Apresentação dos registos de auditoria (rótulos e diferenças antes/depois). */
import type { RegistoAuditoria } from "../types";

export const ROTULO_TABELA: Record<string, string> = {
  militantes: "Militantes",
  quotas: "Quotas",
  actividades: "Actividades",
  configuracoes: "Configurações",
  aprovacoes_distribuicao: "Assinaturas da partilha",
  submissoes_distribuicao: "Submissões da partilha",
  profiles: "Contas de utilizador",
  perfis: "Perfis de acesso",
  perfil_permissoes: "Permissões dos perfis",
  utilizadores: "Gestão de utilizadores",
  exportacao: "Exportações",
  importacao: "Importações (Excel)",
  canais_comunicacao: "Canais de comunicação",
  modelos_notificacao: "Mensagens automáticas",
  mensagens: "Comunicações",
  fornecedores_comunicacao: "Fornecedores de comunicações",
  parametros_notificacoes: "Parâmetros das notificações",
  alteracoes_configuracao: "Aprovações de configurações",
  funcionalidades: "Funcionalidades",
  listas_referencia: "Tabelas de referência",
};

export const ROTULO_OPERACAO: Record<string, string> = {
  INSERT: "Criação",
  UPDATE: "Alteração",
  DELETE: "Eliminação",
  EXPORT: "Exportação",
  IMPORT: "Importação",
  ENVIO_MANUAL: "Envio de mensagens",
  CHAVE_DEFINIDA: "Chave API definida",
  CHAVE_REMOVIDA: "Chave API removida",
  CRIAR_UTILIZADOR: "Conta criada",
  REPOR_PASSWORD: "Password reposta",
  REPOR_MFA: "2.º factor reposto",
  ALTERAR_EMAIL: "Email alterado",
};

/** Campos técnicos que não interessam ao leitor da auditoria. */
const IGNORAR = new Set(["updated_at", "updated_by", "created_at", "created_by"]);

export interface Alteracao {
  campo: string;
  antes: unknown;
  depois: unknown;
}

/** Lista os campos que mudaram entre `dados_antes` e `dados_depois`. */
export function diferencas(r: Pick<RegistoAuditoria, "dados_antes" | "dados_depois">): Alteracao[] {
  const a = r.dados_antes ?? {};
  const d = r.dados_depois ?? {};
  const campos = Array.from(new Set([...Object.keys(a), ...Object.keys(d)])).filter(c => !IGNORAR.has(c));
  return campos
    .filter(c => JSON.stringify(a[c]) !== JSON.stringify(d[c]))
    .map(c => ({ campo: c, antes: a[c], depois: d[c] }));
}

/** Operação legível, reconhecendo estornos e eliminações lógicas. */
export function descreverOperacao(r: RegistoAuditoria): string {
  if (r.tabela === "quotas" && r.operacao === "UPDATE" && r.dados_depois?.estado === "ESTORNADO") return "Estorno";
  if (r.tabela === "militantes" && r.operacao === "UPDATE" && r.dados_depois?.deleted_at && !r.dados_antes?.deleted_at) {
    return "Eliminação lógica";
  }
  if (r.tabela === "aprovacoes_distribuicao" && r.operacao === "INSERT") return "Assinatura";
  if (r.tabela === "aprovacoes_distribuicao" && r.operacao === "DELETE") return "Assinatura anulada";
  if (r.tabela === "submissoes_distribuicao" && r.operacao === "INSERT") return "Submissão";
  if (r.tabela === "perfil_permissoes" && r.operacao === "INSERT") return "Permissão concedida";
  if (r.tabela === "perfil_permissoes" && r.operacao === "DELETE") return "Permissão retirada";
  return ROTULO_OPERACAO[r.operacao] ?? r.operacao;
}

/** Resumo de uma linha: o que foi afectado, em linguagem simples. */
export function resumir(r: RegistoAuditoria): string {
  const d = r.dados_depois ?? r.dados_antes ?? {};
  switch (r.tabela) {
    case "militantes":
      return [d.nome, d.numero_cartao].filter(Boolean).join(" · ");
    case "quotas": {
      const motivo = r.dados_depois?.motivo_estorno ? ` — ${r.dados_depois.motivo_estorno}` : "";
      return `Quota ${d.mes}/${d.ano} · ${Number(d.valor ?? 0).toLocaleString("pt-AO")} AKZ${motivo}`;
    }
    case "actividades":
      return String(d.titulo ?? "");
    case "configuracoes":
      return String(d.chave ?? "");
    case "aprovacoes_distribuicao":
      return `${d.etapa} · ${d.mes}/${d.ano} · ${d.nome ?? ""}`;
    case "submissoes_distribuicao":
      return `Partilha ${d.mes}/${d.ano}`;
    case "profiles":
      return [d.nome, d.email, d.activo === false ? "desactivado" : null].filter(Boolean).join(" · ");
    case "perfis":
      return [d.nome, d.exige_mfa ? "2.º factor obrigatório" : null].filter(Boolean).join(" · ");
    case "perfil_permissoes":
      return String(d.permissao ?? "");
    case "utilizadores":
      return [d.email_anterior ? `${d.email_anterior} → ${d.email}` : d.email, d.perfil].filter(Boolean).join(" · ");
    case "exportacao":
      return `${r.registo_id ?? ""} (${d.registos ?? 0} registos)`;
    default:
      return r.registo_id ?? "";
  }
}

export function formatarValor(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
