/** Utilitários de datas — substituem os valores fixos em "2026" / "Junho". */

export const MONTHS_FULL = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
] as const;

export const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"] as const;

/** Ano corrente (relógio do utilizador). */
export function currentYear(now: Date = new Date()): number {
  return now.getFullYear();
}

/** Mês corrente, 1–12. */
export function currentMonth(now: Date = new Date()): number {
  return now.getMonth() + 1;
}

/** Data local no formato YYYY-MM-DD (sem desvio de fuso horário). */
export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Lista de anos para filtros: do primeiro ano com dados até ao ano corrente. */
export function yearOptions(anosComDados: number[], now: Date = new Date()): number[] {
  const atual = currentYear(now);
  const minimo = Math.min(atual, ...anosComDados.filter(a => Number.isFinite(a)));
  const anos: number[] = [];
  for (let a = atual; a >= minimo; a--) anos.push(a);
  return anos;
}
