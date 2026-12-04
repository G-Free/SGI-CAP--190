/**
 * Valores das configurações centrais em uso na aplicação.
 *
 * O ConfigProvider carrega public.configuracoes e chama definirConfiguracoes();
 * os módulos lêem através de config()/as funções abaixo. Antes do carregamento
 * (e nos testes) valem os predefinidos — os mesmos da base de dados.
 */
export const PREDEFINIDOS = {
  app_nome: "SGI CAP-190",
  instituicao_nome: "Comité de Acção do Partido",
  instituicao_sigla: "CAP 190",
  instituicao_local: "Ingombota",
  instituicao_provincia: "Luanda",
  instituicao_lema: "Unidade • Trabalho • Disciplina",
  instituicao_slogan: "A força do povo, a força do futuro!",
  contacto_email: "",
  contacto_telefone: "",
  contacto_endereco: "",
  website: "",
  mensagem_institucional: "",
  direitos_autor: "© CAP-190 Ingombota",
  valor_quota_padrao: 10000,
  inicio_cobranca: "2026-01",
  password_min: 12,
  sessao_inactividade_min: 30,
  aprovacao_alteracoes_criticas: true,
  exigir_mfa: true,
  tema_predefinido: "claro" as "claro" | "escuro" | "automatico",
  tamanho_texto: "normal" as "pequeno" | "normal" | "grande",
  pdf_titulo: "COMITE DE ACCAO DO PARTIDO - 190",
  pdf_sigla: "MPLA",
  pdf_local: "Ingombota - Luanda * Angola",
  pdf_assinatura_1: "SECRETARIA PARA ADMINISTRACAO",
  pdf_assinatura_2: "COORDENADOR GERAL DO CAP-190",
  csv_separador: ";",
  modo_manutencao: false,
  mensagem_manutencao: "O sistema está em manutenção. Tente novamente mais tarde.",
};

export type ChaveConfig = keyof typeof PREDEFINIDOS;
type Valores = { -readonly [K in ChaveConfig]: (typeof PREDEFINIDOS)[K] };

let valores: Valores = { ...PREDEFINIDOS };
const ouvintes = new Set<() => void>();

/** Aceita só valores do mesmo tipo do predefinido (um valor inválido não estraga a aplicação). */
export function definirConfiguracoes(novos: Record<string, unknown>): void {
  const r: Record<string, unknown> = { ...PREDEFINIDOS };
  for (const k of Object.keys(PREDEFINIDOS) as ChaveConfig[]) {
    const v = novos[k];
    if (v !== undefined && v !== null && typeof v === typeof PREDEFINIDOS[k]) r[k] = v;
  }
  valores = r as Valores;
  ouvintes.forEach(f => f());
}

export function config<K extends ChaveConfig>(k: K): Valores[K] {
  return valores[k];
}

export function todasConfiguracoes(): Valores {
  return valores;
}

export function aoMudarConfiguracoes(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

/** {ano, mes} a partir de «AAAA-MM» (predefinido se inválido). */
export function inicioCobranca(): { ano: number; mes: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(config("inicio_cobranca"));
  if (!m) return { ano: 2026, mes: 1 };
  return { ano: Number(m[1]), mes: Number(m[2]) };
}
