/** Regras de negócio das quotas (partilhadas pelos módulos e testadas). */
import type { Militante, QuotaPayment } from "../types";
import { currentMonth, currentYear } from "./dates";
import { config, inicioCobranca } from "./configRuntime";

/**
 * Primeiro mês a partir do qual o CAP-190 cobra quotas através do sistema
 * (Central de Configurações → Quotas). Meses anteriores não contam como dívida.
 */
export const INICIO_COBRANCA_PREDEFINIDO = { ano: 2026, mes: 1 } as const;

/** Valor de referência de uma quota mensal (AKZ), definido na Central de Configurações. */
export function valorQuotaPadrao(): number {
  return config("valor_quota_padrao");
}

const idx = (ano: number, mes: number) => ano * 12 + (mes - 1);

/** N.º de meses em falta desde max(admissão, início de cobrança) até ao mês corrente. */
export function mesesEmAtraso(m: Militante, payments: QuotaPayment[], now: Date = new Date()): number {
  if (m.estado !== "Activo") return 0;
  const [jy, jm] = m.dataAdmissao.split("-").map(v => parseInt(v, 10));
  const inicio = Math.max(
    idx(inicioCobranca().ano, inicioCobranca().mes),
    Number.isFinite(jy) && Number.isFinite(jm) ? idx(jy, jm) : idx(inicioCobranca().ano, inicioCobranca().mes),
  );
  const fim = idx(currentYear(now), currentMonth(now));
  if (inicio > fim) return 0;
  const exigidos = fim - inicio + 1;
  const pagos = new Set(
    payments
      .filter(p => p.pago && p.militanteId === m.id)
      .map(p => idx(p.ano, p.mes))
      .filter(i => i >= inicio && i <= fim),
  ).size;
  return Math.max(0, exigidos - pagos);
}

/** Militante activo, admitido até ao mês indicado, sem quota paga nesse mês. */
export function emFaltaNoMes(m: Militante, payments: QuotaPayment[], mes: number, ano: number): boolean {
  if (m.estado !== "Activo") return false;
  const [jy, jm] = m.dataAdmissao.split("-").map(v => parseInt(v, 10));
  if (idx(jy, jm) > idx(ano, mes)) return false;
  return !payments.some(p => p.pago && p.militanteId === m.id && p.mes === mes && p.ano === ano);
}

/** Idade completa numa data de referência. */
export function idade(dataNascimento: string, now: Date = new Date()): number | undefined {
  const [y, mo, d] = dataNascimento.split("-").map(v => parseInt(v, 10));
  if (!Number.isFinite(y)) return undefined;
  let a = now.getFullYear() - y;
  const antesDoAniversario = now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < (d || 1));
  if (antesDoAniversario) a -= 1;
  return a;
}

/**
 * Meses (1–12) do ano indicado em que o militante devia quota e não pagou,
 * desde max(admissão, início de cobrança) até `ateMes` (limitado ao mês corrente).
 */
export function mesesEmFalta(
  m: Militante,
  payments: QuotaPayment[],
  ano: number,
  ateMes = 12,
  now: Date = new Date(),
): number[] {
  if (m.estado !== "Activo") return [];
  const [jy, jm] = m.dataAdmissao.split("-").map(v => parseInt(v, 10));
  const inicio = Math.max(idx(inicioCobranca().ano, inicioCobranca().mes), Number.isFinite(jy) ? idx(jy, jm || 1) : 0);
  const limite = Math.min(idx(ano, ateMes), idx(currentYear(now), currentMonth(now)));
  const pagos = new Set(payments.filter(p => p.pago && p.militanteId === m.id && p.ano === ano).map(p => p.mes));
  const out: number[] = [];
  for (let mes = 1; mes <= 12; mes++) {
    const i = idx(ano, mes);
    if (i >= inicio && i <= limite && !pagos.has(mes)) out.push(mes);
  }
  return out;
}
