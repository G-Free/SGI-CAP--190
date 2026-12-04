import { describe, expect, it } from "vitest";
import {
  COLUNAS_MILITANTES, COLUNAS_QUOTAS, lerData, lerMes, lerNumero, mapearColunas, normalizarCabecalho,
  prepararMilitantes, prepararQuotas,
} from "./importacao";
import { lerFicheiro } from "./modelosExcel";
import type { QuotaPayment } from "../types";

const cabMil = COLUNAS_MILITANTES.map(c => (c.obrigatorio ? `${c.titulo} *` : c.titulo));
const linhaMil = (o: Record<string, unknown>) => COLUNAS_MILITANTES.map(c => o[c.chave] ?? null) as never[];
const cabQuo = COLUNAS_QUOTAS.map(c => c.titulo);
const linhaQuo = (o: Record<string, unknown>) => COLUNAS_QUOTAS.map(c => o[c.chave] ?? null) as never[];

describe("leitura de células", () => {
  it("normaliza cabeçalhos (acentos, *, maiúsculas)", () => {
    expect(normalizarCabecalho("Nº Cartão *")).toBe(normalizarCabecalho("nº cartao"));
    expect(mapearColunas(["NOME COMPLETO", "nº cartão"], COLUNAS_MILITANTES).faltam).toContain("Telefone");
  });
  it("lê datas em vários formatos e recusa datas impossíveis", () => {
    expect(lerData(new Date(Date.UTC(2020, 0, 31)))).toBe("2020-01-31");
    expect(lerData("31/01/2020")).toBe("2020-01-31");
    expect(lerData("2020-1-5")).toBe("2020-01-05");
    expect(lerData(43861)).toBe("2020-01-31"); // nº de série do Excel
    expect(lerData("31/02/2020")).toBeNull();
    expect(lerData("ontem")).toBeNull();
  });
  it("lê meses por número ou nome", () => {
    expect(lerMes(3)).toBe(3);
    expect(lerMes("Março")).toBe(3);
    expect(lerMes("marco")).toBe(3);
    expect(lerMes("13")).toBeNull();
  });
  it("lê valores com separadores", () => {
    expect(lerNumero("10.000")).toBe(10000);
    expect(lerNumero("10 000 AKZ")).toBe(10000);
    expect(lerNumero("2500,50")).toBe(2500.5);
    expect(lerNumero(5000)).toBe(5000);
    expect(lerNumero("abc")).toBeNull();
  });
});

describe("prepararMilitantes", () => {
  const base = { nome: "Ana Silva", numeroCartao: "CAP/001", telefone: 923000000, dataAdmissao: "10/05/2015", consentimento: "Sim" };

  it("aceita linha válida e aplica valores por omissão", () => {
    const { resultados } = prepararMilitantes([cabMil, linhaMil(base)], [], "2026-12-04T10:00:00Z");
    expect(resultados).toHaveLength(1);
    expect(resultados[0].erros).toEqual([]);
    expect(resultados[0].dados).toMatchObject({
      telefone: "923000000", dataAdmissao: "2015-05-10", estado: "Activo", registoEleitoral: "Pendente",
      cargo: "Militantes", consentimentoEm: "2026-12-04T10:00:00Z",
    });
  });

  it("recusa sem consentimento, cartão existente, repetido no ficheiro e listas inválidas", () => {
    const { resultados } = prepararMilitantes([
      cabMil,
      linhaMil({ ...base, consentimento: "Não" }),
      linhaMil({ ...base, numeroCartao: "cap/999" }),
      linhaMil({ ...base, numeroCartao: "NOVO-1" }),
      linhaMil({ ...base, numeroCartao: "novo-1", estado: "Morto", genero: "X" }),
      [],
    ], [{ id: "1", numeroCartao: "CAP/999" }]);
    expect(resultados).toHaveLength(4); // linha vazia ignorada
    expect(resultados[0].erros.join()).toMatch(/consentimento/);
    expect(resultados[1].erros.join()).toMatch(/Já existe/);
    expect(resultados[2].dados).toBeDefined();
    expect(resultados[3].linha).toBe(5);
    expect(resultados[3].erros.join()).toMatch(/repetido.*linha 4/);
    expect(resultados[3].erros.join()).toMatch(/Estado/);
    expect(resultados[3].erros.join()).toMatch(/Género/);
  });

  it("indica colunas obrigatórias em falta", () => {
    expect(prepararMilitantes([["Nome Completo"]], []).faltam).toContain("Nº Cartão");
  });
});

describe("prepararQuotas", () => {
  const militantes = [{ id: "m1", numeroCartao: "CAP/001", nome: "Ana", estado: "Activo" as const, dataAdmissao: "2015-01-01" }];
  const pagas: QuotaPayment[] = [{ id: "q", militanteId: "m1", militanteNome: "Ana", mes: 1, ano: 2026, valor: 10000, dataPagamento: "2026-01-10", pago: true } as QuotaPayment];

  it("associa por cartão e valida duplicados, datas futuras e cartões desconhecidos", () => {
    const { resultados } = prepararQuotas([
      cabQuo,
      linhaQuo({ numeroCartao: "cap/001", mes: "Fevereiro", ano: 2026, valor: "10.000", dataPagamento: "15/02/2026" }),
      linhaQuo({ numeroCartao: "CAP/001", mes: 1, ano: 2026, valor: 10000, dataPagamento: "15/01/2026" }),
      linhaQuo({ numeroCartao: "CAP/001", mes: 2, ano: 2026, valor: 10000, dataPagamento: "16/02/2026" }),
      linhaQuo({ numeroCartao: "X/9", mes: 3, ano: 2026, valor: 10000, dataPagamento: "15/03/2026" }),
      linhaQuo({ numeroCartao: "CAP/001", mes: 4, ano: 2026, valor: 0, dataPagamento: "2027-01-01" }),
    ], militantes, pagas, "2026-12-04");
    expect(resultados[0].dados).toMatchObject({ militanteId: "m1", mes: 2, ano: 2026, valor: 10000, dataPagamento: "2026-02-15" });
    expect(resultados[1].erros.join()).toMatch(/já está paga/);
    expect(resultados[2].erros.join()).toMatch(/repetida.*linha 2/);
    expect(resultados[3].erros.join()).toMatch(/Não existe militante/);
    expect(resultados[4].erros.join()).toMatch(/maior que zero/);
    expect(resultados[4].erros.join()).toMatch(/futura/);
  });
});

describe("lerFicheiro (xlsx)", () => {
  it("lê um ficheiro com datas, fórmulas e emails com hiperligação", async () => {
    const Excel = (await import("exceljs")).default;
    const wb = new Excel.Workbook();
    wb.addWorksheet("Instruções").addRow(["ignorar"]);
    const ws = wb.addWorksheet("Militantes");
    ws.addRow(cabMil);
    const r = ws.addRow(linhaMil({ ...{ nome: "Ana", numeroCartao: "C-1", telefone: 923000000, consentimento: "Sim" } }));
    r.getCell(4).value = new Date(Date.UTC(2015, 4, 10));
    r.getCell(8).value = { text: "ana@exemplo.ao", hyperlink: "mailto:ana@exemplo.ao" };
    r.getCell(1).value = { formula: "\"Ana\"&\" Silva\"", result: "Ana Silva" };
    const buf = await wb.xlsx.writeBuffer();
    const f = new File([buf as ArrayBuffer], "m.xlsx");
    const linhas = await lerFicheiro(f, "militantes");
    const { resultados } = prepararMilitantes(linhas, []);
    expect(resultados[0].erros).toEqual([]);
    expect(resultados[0].dados).toMatchObject({ nome: "Ana Silva", dataAdmissao: "2015-05-10", email: "ana@exemplo.ao" });
  });

  it("recusa ficheiros que não são .xlsx", async () => {
    await expect(lerFicheiro(new File(["a;b"], "x.csv"), "quotas")).rejects.toThrow(/xlsx/);
  });
});
