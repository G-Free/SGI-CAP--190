import type { ActiveTab, UserSession } from "../../types";
import type { MetaConfiguracao } from "../../lib/configValidacao";

export type Notify = (n: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;

export interface Versao {
  id: number;
  chave: string;
  valor_anterior: unknown;
  valor_novo: unknown;
  alterado_por: string | null;
  alterado_em: string;
  origem: string;
  motivo: string | null;
  aprovado_por: string | null;
}

export interface Pendente {
  id: string;
  chave: string;
  valor_actual: unknown;
  valor_proposto: unknown;
  motivo: string;
  proposto_por: string;
  proposto_em: string;
  estado: "PENDENTE" | "APROVADA" | "REJEITADA" | "CANCELADA";
  decidido_por: string | null;
  decidido_em: string | null;
  comentario: string | null;
}

export interface Funcionalidade {
  codigo: string;
  nome: string;
  descricao: string;
  activo: boolean;
  experimental: boolean;
  perfis: string[];
  activar_em: string | null;
  desactivar_em: string | null;
  ordem: number;
  updated_at: string;
}

export interface ItemLista {
  id: string;
  lista: "cargos" | "bairros" | "sectores" | "zonas";
  valor: string;
  ordem: number;
  activo: boolean;
}

export interface Contexto {
  user: UserSession;
  metas: MetaConfiguracao[];
  versoes: Versao[];
  pendentes: Pendente[];
  funcionalidades: Funcionalidade[];
  listas: ItemLista[];
  perfis: { id: string; nome: string }[];
  nomes: Record<string, string>;
  podeGerir: boolean;
  podeAprovar: boolean;
  recarregar: () => Promise<void>;
  notify: Notify;
  irPara: (tab: ActiveTab) => void;
  abrirCategoria: (id: string) => void;
}

export const ORIGEM: Record<string, string> = {
  directo: "Ecrã do módulo",
  central: "Central de Configurações",
  central_sem_aprovador: "Central (sem 2.º aprovador)",
  aprovacao: "Aprovação",
};

export const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-AO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
