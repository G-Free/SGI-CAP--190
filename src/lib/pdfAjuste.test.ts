import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { ajustarTextoAoPapel, cortarParaLargura } from "./pdfAjuste";

describe("ajuste de texto nos PDF", () => {
  it("corta o texto para caber na largura", () => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFontSize(8);
    const t = cortarParaLargura(doc, "Maria da Conceição Fernandes dos Santos Kiala", 20);
    expect(t.endsWith("...")).toBe(true);
    expect(doc.getTextWidth(t)).toBeLessThanOrEqual(20);
  });

  it("nenhum texto ultrapassa a margem direita nem a coluna seguinte", () => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const escritos: { t: string; x: number; w: number }[] = [];
    const orig = doc.text.bind(doc);
    (doc as any).text = (t: string, x: number, y: number, o?: unknown) => {
      escritos.push({ t, x, w: doc.getTextWidth(t) });
      return orig(t, x, y, o as never);
    };
    const ajuste = ajustarTextoAoPapel(doc);
    doc.setFontSize(8);
    ajuste.colunas([15, 40, 175]);
    doc.text("CAP190/2015/000123-A-EXTRA-LONGO", 15, 10);
    doc.text("+244 923 456 789 012 345", 175, 10);
    ajuste.colunas(null);
    doc.text("Texto muito comprido ".repeat(20), 14, 20);
    expect(escritos[0].x + escritos[0].w).toBeLessThanOrEqual(40 - 1.5 + 0.01);
    expect(escritos[1].x + escritos[1].w).toBeLessThanOrEqual(196.01);
    expect(escritos[2].x + escritos[2].w).toBeLessThanOrEqual(196.01);
    expect(doc.getFontSize()).toBe(8); // tamanho reposto
  });
});
