/** Validações de formulário (espelham as restrições da base de dados). */
import type { Militante, QuotaPayment } from "../types";
import { config } from "./configRuntime";

export const TELEFONE_RE = /^\+?[0-9 ]{9,20}$/;
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const CARTAO_RE = /^[A-Za-z0-9/\-. ]{3,40}$/;

export const VALOR_QUOTA_MAX = 10_000_000;

export function validarMilitante(
  m: Pick<Militante, "nome" | "numeroCartao" | "telefone" | "dataAdmissao"> & { email?: string },
  existentes: Pick<Militante, "id" | "numeroCartao">[],
  idEmEdicao?: string,
): string[] {
  const erros: string[] = [];
  if (!m.nome || m.nome.trim().length < 2) erros.push("O nome é obrigatório (mínimo 2 caracteres).");
  if (!CARTAO_RE.test(m.numeroCartao?.trim() ?? "")) erros.push("Número de cartão inválido (3 a 40 letras, números, / - .).");
  if (!TELEFONE_RE.test(m.telefone?.trim() ?? "")) erros.push("Telefone inválido (9 a 20 dígitos).");
  if (m.email && !EMAIL_RE.test(m.email.trim())) erros.push("Email inválido.");
  if (!m.dataAdmissao) erros.push("A data de admissão é obrigatória.");
  const cartao = m.numeroCartao?.trim().toLowerCase();
  if (cartao && existentes.some(e => e.id !== idEmEdicao && e.numeroCartao.trim().toLowerCase() === cartao)) {
    erros.push("Já existe um militante com este número de cartão.");
  }
  return erros;
}

export interface NovaQuota {
  militanteId: string;
  mes: number;
  ano: number;
  valor: number;
  dataPagamento: string;
}

/** Valida um lote de quotas (pagamento simples ou adiantado). */
export function validarQuotas(lote: NovaQuota[], existentes: QuotaPayment[], hojeISO: string): string[] {
  const erros: string[] = [];
  for (const q of lote) {
    if (!q.militanteId) erros.push("Seleccione um militante.");
    if (!Number.isFinite(q.valor) || q.valor <= 0) erros.push("O valor tem de ser maior que zero.");
    if (q.valor > VALOR_QUOTA_MAX) erros.push("Valor acima do limite permitido.");
    if (!q.dataPagamento) erros.push("A data de pagamento é obrigatória.");
    else if (q.dataPagamento > hojeISO) erros.push("A data de pagamento não pode ser futura.");
    if (q.mes < 1 || q.mes > 12) erros.push("Mês inválido.");
    const duplicada = existentes.some(
      e => e.pago && e.militanteId === q.militanteId && e.mes === q.mes && e.ano === q.ano,
    );
    if (duplicada) erros.push(`A quota de ${String(q.mes).padStart(2, "0")}/${q.ano} já está paga.`);
  }
  return Array.from(new Set(erros));
}

/** Tamanho mínimo da password (Central de Configurações → Segurança). */
export const passwordMin = () => config("password_min");

/** Regras mínimas de password (espelham as definições recomendadas do Supabase). */
export function validarNovaPassword(p1: string, p2: string): string | null {
  if (p1.length < passwordMin()) return `A password deve ter pelo menos ${passwordMin()} caracteres.`;
  if (!/[a-z]/.test(p1) || !/[A-Z]/.test(p1) || !/[0-9]/.test(p1) || !/[^A-Za-z0-9]/.test(p1)) {
    return "Use maiúsculas, minúsculas, números e pelo menos um símbolo.";
  }
  if (p1 !== p2) return "As passwords não coincidem.";
  return null;
}
