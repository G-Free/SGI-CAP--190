/**
 * Garante que o texto dos PDF não sai da folha nem invade a coluna seguinte.
 *
 * Envolve `doc.text` de um documento jsPDF: antes de escrever, mede o texto e,
 * se não couber no espaço disponível, reduz o tamanho da letra (até 80%,
 * mínimo 6 pt) e, se ainda assim não couber, corta-o com «...».
 *
 * Espaço disponível:
 *  - dentro de uma tabela (colunas activas): até ao início da coluna seguinte;
 *  - texto alinhado à esquerda: até à margem direita;
 *  - texto centrado: o dobro da distância à margem mais próxima;
 *  - texto alinhado à direita: até à margem esquerda.
 * Chamadas com `maxWidth` explícito não são alteradas.
 */
import type { jsPDF } from "jspdf";

const FOLGA_COLUNA = 1.5; // mm entre colunas
const REDUCAO_MAX = 0.8;
const LETRA_MIN = 6;

export interface AjusteTexto {
  /** Define as posições x das colunas da tabela em desenho (null = sem tabela). */
  colunas: (xs: number[] | null) => void;
}

export function cortarParaLargura(doc: jsPDF, texto: string, largura: number): string {
  if (doc.getTextWidth(texto) <= largura) return texto;
  const sufixo = "...";
  let lo = 0;
  let hi = texto.length;
  while (lo < hi) {
    const meio = Math.ceil((lo + hi) / 2);
    if (doc.getTextWidth(texto.slice(0, meio).trimEnd() + sufixo) <= largura) lo = meio;
    else hi = meio - 1;
  }
  return lo === 0 ? "" : texto.slice(0, lo).trimEnd() + sufixo;
}

export function ajustarTextoAoPapel(doc: jsPDF, margemEsq = 14, margemDir?: number): AjusteTexto {
  const direita = margemDir ?? doc.internal.pageSize.getWidth() - margemEsq;
  let colunasActivas: number[] | null = null;
  const original = doc.text.bind(doc) as (...args: unknown[]) => jsPDF;

  const larguraDisponivel = (x: number, align: string): number => {
    if (align === "center") return 2 * Math.min(x - margemEsq, direita - x);
    if (align === "right") return x - margemEsq;
    if (colunasActivas) {
      const ordenadas = [...colunasActivas].sort((a, b) => a - b);
      const i = ordenadas.findIndex(c => Math.abs(c - x) < 0.01);
      if (i >= 0 && i < ordenadas.length - 1) return ordenadas[i + 1] - x - FOLGA_COLUNA;
    }
    return direita - x;
  };

  (doc as unknown as { text: (...args: unknown[]) => jsPDF }).text = (texto: unknown, x: unknown, y: unknown, opcoes?: unknown, ...resto: unknown[]) => {
    const o = (opcoes ?? {}) as { align?: string; maxWidth?: number };
    if (typeof x !== "number" || typeof y !== "number" || o.maxWidth || (typeof texto !== "string" && !Array.isArray(texto))) {
      return original(texto, x, y, opcoes, ...resto);
    }
    const largura = larguraDisponivel(x, o.align ?? "left");
    if (largura <= 0) return original(texto, x, y, opcoes, ...resto);
    const linhas = (Array.isArray(texto) ? texto : [texto]).map(String);
    const maior = () => Math.max(...linhas.map(l => doc.getTextWidth(l)));
    if (maior() <= largura) return original(texto, x, y, opcoes, ...resto);

    const tamanho = doc.getFontSize();
    const novo = Math.max(LETRA_MIN, tamanho * REDUCAO_MAX, Math.min(tamanho, (tamanho * largura) / maior()));
    doc.setFontSize(novo);
    const ajustadas = linhas.map(l => cortarParaLargura(doc, l, largura));
    const r = original(Array.isArray(texto) ? ajustadas : ajustadas[0], x, y, opcoes, ...resto);
    doc.setFontSize(tamanho);
    return r;
  };

  return { colunas: xs => { colunasActivas = xs; } };
}
