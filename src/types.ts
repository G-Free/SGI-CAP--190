/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MilitanteEstado = "Activo" | "Inactivo" | "Suspenso";

export interface Militante {
  id: string;
  nome: string;
  numeroCartao: string;
  estado: MilitanteEstado;
  telefone: string;
  bairro: string;
  dataAdmissao: string; // YYYY-MM-DD
  email?: string;
  cargo?: string;
  profissao?: string;
  anoInclusao?: number;
  dataNascimento?: string;
  morada?: string;
  setor?: string;
  zona?: string;
  genero?: string;
  foto?: string; // Base64 image data or URL
  registoEleitoral?: "Registado" | "Não Registado" | "Pendente";
  numeroEleitor?: string;
  localVotacao?: string;
  mesaVoto?: string;
  consentimentoEm?: string; // ISO — Lei n.º 22/11
  deletedAt?: string; // eliminação lógica (só visível ao Administrador)
  motivoEliminacao?: string;
}

export interface QuotaPayment {
  id: string;
  militanteId: string;
  militanteNome: string;
  mes: number; // 1 to 12
  ano: number;
  valor: number; // in AKZ (Kwanza)
  pago: boolean; // true = estado PAGO; false = ESTORNADO
  dataPagamento?: string; // YYYY-MM-DD
  estornadoEm?: string;
  motivoEstorno?: string;
}

export interface MonthlyGrowth {
  mes: string;
  novosMilitantes: number;
  totalAcumulado: number;
}

export interface MonthlyQuota {
  mes: string;
  valorArrecadado: number;
}

export type ActiveTab = 
  | "DASHBOARD" 
  | "MILITANTES" 
  | "QUOTAS" 
  | "INDICADORES" 
  | "CRESCIMENTO" 
  | "RELATORIOS" 
  | "INSTRUCOES"
  | "PLANEAMENTO"
  | "UTILIZADORES"
  | "AUDITORIA"
  | "IMPORTAR";

/** Variante visual dos ecrãs (derivada das permissões do perfil). */
export type UserRole = "Administrador" | "Tesoureiro" | "Secretário";

export interface UserSession {
  id: string;
  email: string;
  nome: string;
  /** Nome do perfil atribuído (ex.: «Tesoureiro», ou um perfil personalizado). */
  perfil: string;
  perfilId: string;
  /** Permissões do perfil (ver src/lib/permissoes.ts). */
  permissoes: string[];
  exigeMfa: boolean;
  /** Variante visual dos ecrãs, derivada das permissões. */
  role: UserRole;
}

/** Perfil configurável (public.perfis) com as suas permissões. */
export interface PerfilAcesso {
  id: string;
  nome: string;
  descricao: string;
  exige_mfa: boolean;
  sistema: boolean;
  permissoes: string[];
}

export interface PermissaoCatalogo {
  codigo: string;
  modulo: string;
  descricao: string;
  ordem: number;
}

/** Linha devolvida por public.listar_utilizadores() (só Administrador). */
export interface UtilizadorGestao {
  id: string;
  nome: string;
  email: string;
  perfil_id: string | null;
  perfil: string | null;
  activo: boolean;
  deve_alterar_password: boolean;
  criado_em: string;
  ultimo_acesso: string | null;
  mfa_activo: boolean;
  exige_mfa: boolean;
}

/** Linha de public.audit_log. */
export interface RegistoAuditoria {
  id: number;
  ocorrido_em: string;
  utilizador: string | null;
  tabela: string;
  operacao: string;
  registo_id: string | null;
  dados_antes: Record<string, unknown> | null;
  dados_depois: Record<string, unknown> | null;
}

export interface Beneficiario {
  id: string;
  nome: string;
  percentagem: number;
}

export type EtapaAprovacao = "elaborado" | "verificado" | "aprovado" | "autorizado";

export interface ApprovalDetail {
  nome: string;
  data: string; // YYYY-MM-DD
  assinado: boolean;
  assinadoPor?: string;
}

export interface MonthApproval {
  /** Percentagens em vigor quando o mês foi elaborado (ficam fixas para esse mês). */
  regras?: Beneficiario[];
  elaborado?: ApprovalDetail;
  verificado?: ApprovalDetail;
  aprovado?: ApprovalDetail;
  autorizado?: ApprovalDetail;
  submetido?: boolean;
  dataSubmissao?: string;
}

/** Chave "mes-ano", ex.: "3-2026". */
export type ApprovalsMap = { [mesAno: string]: MonthApproval };

export interface AppNotification {
  id: string;
  type: "success" | "info" | "warning" | "error";
  title: string;
  message: string;
  timestamp: string; // ISO or human readable
  read: boolean;
}

export interface Actividade {
  id: string;
  titulo: string;
  descricao: string;
  data: string; // YYYY-MM-DD
  local: string;
  responsavel: string;
  estado: "Planeada" | "Em Progresso" | "Concluída" | "Cancelada";
  tipo: "Mobilização" | "Reunião" | "Apoio Social" | "Formação" | "Outro" | "Atividade Extraordinária Temporária";
  custoPrevisto?: number;
}


