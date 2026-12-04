/** Validação dos parâmetros da Central de Configurações (espelha validar_valor_configuracao na BD). */
export interface MetaConfiguracao {
  chave: string;
  valor: unknown;
  categoria: string;
  titulo: string;
  descricao: string | null;
  tipo: "texto" | "texto_longo" | "numero" | "booleano" | "lista" | "email" | "url" | "telefone" | "mes" | "json";
  opcoes: string[] | null;
  validacao: { min?: number; max?: number };
  valor_predefinido: unknown;
  critico: boolean;
  publico: boolean;
  gerido_em: string | null;
  ordem: number;
  updated_at: string;
}

export function validarValor(m: Pick<MetaConfiguracao, "tipo" | "opcoes" | "validacao">, v: unknown): string | null {
  const val = m.validacao ?? {};
  switch (m.tipo) {
    case "booleano":
      return typeof v === "boolean" ? null : "Indique sim ou não.";
    case "numero": {
      if (typeof v !== "number" || !Number.isFinite(v)) return "Indique um número.";
      if (val.min !== undefined && v < val.min) return `O valor mínimo é ${val.min}.`;
      if (val.max !== undefined && v > val.max) return `O valor máximo é ${val.max}.`;
      return null;
    }
    case "json":
      return null;
    default: {
      if (typeof v !== "string") return "Indique um texto.";
      if (val.min !== undefined && v.trim().length < val.min) return `Mínimo de ${val.min} caracteres.`;
      const max = val.max ?? (m.tipo === "texto_longo" ? 2000 : 300);
      if (v.length > max) return `Máximo de ${max} caracteres.`;
      if (m.tipo === "lista" && !(m.opcoes ?? []).includes(v)) return "Escolha um dos valores da lista.";
      if (v && m.tipo === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return "Email inválido.";
      if (v && m.tipo === "url" && !/^https:\/\/\S+$/i.test(v)) return "O endereço deve começar por https://.";
      if (v && m.tipo === "telefone" && !/^\+?[0-9 ]{9,20}$/.test(v)) return "Telefone inválido.";
      if (m.tipo === "mes" && !/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(v)) return "Use o formato AAAA-MM.";
      return null;
    }
  }
}

export const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function textoValor(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "string") return v === "" ? "(vazio)" : v;
  if (typeof v === "number") return v.toLocaleString("pt-AO");
  return JSON.stringify(v);
}

export const CATEGORIAS: { id: string; nome: string; descricao: string }[] = [
  { id: "inicio", nome: "Início", descricao: "Resumo e estado geral" },
  { id: "geral", nome: "Geral e institucional", descricao: "Nome, identificação, contactos e mensagem institucional" },
  { id: "acessos", nome: "Utilizadores e acessos", descricao: "Contas, perfis e permissões (RBAC)" },
  { id: "negocio", nome: "Quotas e campanha", descricao: "Valor da quota, início da cobrança, partilha e campanha" },
  { id: "comunicacoes", nome: "Notificações e comunicações", descricao: "Canais, fornecedores, mensagens automáticas" },
  { id: "regional", nome: "Idioma e regionalização", descricao: "País, idioma, fuso horário, moeda" },
  { id: "aparencia", nome: "Aparência", descricao: "Tema e tamanho do texto" },
  { id: "seguranca", nome: "Segurança e privacidade", descricao: "Palavras-passe, sessões, 2.º factor, aprovações" },
  { id: "relatorios", nome: "Relatórios e exportações", descricao: "Cabeçalho e assinaturas dos PDF, CSV" },
  { id: "funcionalidades", nome: "Funcionalidades", descricao: "Activar e desactivar módulos (feature flags)" },
  { id: "referencia", nome: "Tabelas de referência", descricao: "Cargos, bairros, sectores e zonas" },
  { id: "integracoes", nome: "Integrações", descricao: "Estado das ligações e tarefas agendadas" },
  { id: "manutencao", nome: "Manutenção", descricao: "Modo de manutenção, versão, integridade e cópias de segurança" },
  { id: "historico", nome: "Histórico e aprovações", descricao: "Versões, restauro, aprovações, exportar e importar" },
];
