/**
 * Exportação CSV segura.
 *  - Escapa aspas e separadores.
 *  - Neutraliza injecção de fórmulas (=, +, -, @, tab, CR) ao abrir no Excel/LibreOffice.
 */
import { config } from "./configRuntime";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // Números legítimos (ex.: -500) mantêm-se numéricos.
  const isPlainNumber = typeof value === "number" && Number.isFinite(value);
  if (!isPlainNumber && FORMULA_PREFIX.test(s)) {
    s = `'${s}`;
  }
  if (/[";\n\r,]/.test(s) || s !== s.trim()) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsv(headers: string[], rows: unknown[][], separator: string = config("csv_separador")): string {
  return [headers, ...rows].map(r => r.map(sanitizeCsvCell).join(separator)).join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
