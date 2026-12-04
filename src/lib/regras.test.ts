import { describe, expect, it } from "vitest";
import { buildCsv, sanitizeCsvCell } from "./csv";
import { currentMonth, currentYear, todayISO, yearOptions } from "./dates";
import { approvalsFromRows, militanteToRow, quotaFromRow } from "./mappers";
import { emFaltaNoMes, idade, mesesEmAtraso, mesesEmFalta } from "./quotas";
import { validarMilitante, validarQuotas } from "./validation";
import type { Militante, QuotaPayment } from "../types";

const base: Militante = {
  id: "m1",
  nome: "João Teste",
  numeroCartao: "CAP-0001",
  estado: "Activo",
  telefone: "923 111 222",
  bairro: "Ingombota",
  dataAdmissao: "2026-01-10",
};

const q = (mes: number, ano: number, pago = true, militanteId = "m1"): QuotaPayment => ({
  id: `${militanteId}-${ano}-${mes}-${pago}`,
  militanteId,
  militanteNome: "",
  mes,
  ano,
  valor: 10000,
  pago,
  dataPagamento: `${ano}-${String(mes).padStart(2, "0")}-05`,
});

describe("CSV seguro", () => {
  it.each(["=SUM(A1)", "+1+1", "-2+3", "@cmd", "\tx"])("neutraliza fórmula %s", v => {
    expect(sanitizeCsvCell(v).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("mantém números negativos legítimos", () => {
    expect(sanitizeCsvCell(-500)).toBe("-500");
  });
  it("escapa aspas e separadores", () => {
    expect(sanitizeCsvCell('Rua "A"; nº 5')).toBe('"Rua ""A""; nº 5"');
  });
  it("gera linhas com ';'", () => {
    expect(buildCsv(["a", "b"], [[1, "x"]])).toBe("a;b\n1;x");
  });
});

describe("Datas", () => {
  const d = new Date(2027, 2, 9); // 9 Mar 2027
  it("usa a data actual e não valores fixos", () => {
    expect(currentYear(d)).toBe(2027);
    expect(currentMonth(d)).toBe(3);
    expect(todayISO(d)).toBe("2027-03-09");
  });
  it("lista anos do mais recente para o mais antigo", () => {
    expect(yearOptions([2025, 2026], d)).toEqual([2027, 2026, 2025]);
  });
});

describe("Quotas em atraso", () => {
  const junho2026 = new Date(2026, 5, 15);
  it("conta meses desde a admissão até ao mês corrente", () => {
    expect(mesesEmAtraso(base, [q(1, 2026), q(2, 2026)], junho2026)).toBe(4);
  });
  it("continua a contar na passagem de ano", () => {
    const fev2027 = new Date(2027, 1, 1);
    expect(mesesEmAtraso(base, [], fev2027)).toBe(14);
  });
  it("ignora quotas estornadas", () => {
    expect(mesesEmAtraso(base, [q(1, 2026, false)], new Date(2026, 0, 20))).toBe(1);
  });
  it("não conta militantes inactivos", () => {
    expect(mesesEmAtraso({ ...base, estado: "Suspenso" }, [], junho2026)).toBe(0);
  });
  it("mesesEmFalta devolve os meses do ano sem pagamento", () => {
    expect(mesesEmFalta(base, [q(2, 2026), q(3, 2026)], 2026, 12, new Date(2026, 3, 1))).toEqual([1, 4]);
  });
  it("emFaltaNoMes respeita a data de admissão", () => {
    expect(emFaltaNoMes({ ...base, dataAdmissao: "2026-08-01" }, [], 6, 2026)).toBe(false);
    expect(emFaltaNoMes(base, [], 6, 2026)).toBe(true);
    expect(emFaltaNoMes(base, [q(6, 2026)], 6, 2026)).toBe(false);
  });
  it("calcula a idade com base na data actual", () => {
    expect(idade("1990-12-31", new Date(2026, 11, 4))).toBe(35);
    expect(idade("1990-01-01", new Date(2026, 11, 4))).toBe(36);
  });
});

describe("Validação de militantes", () => {
  it("aceita um registo válido", () => {
    expect(validarMilitante(base, [], undefined)).toEqual([]);
  });
  it("recusa cartão duplicado (sem distinguir maiúsculas)", () => {
    expect(validarMilitante({ ...base, numeroCartao: "cap-0001" }, [{ id: "outro", numeroCartao: "CAP-0001" }])).toContain(
      "Já existe um militante com este número de cartão.",
    );
  });
  it("permite manter o cartão ao editar o próprio registo", () => {
    expect(validarMilitante(base, [{ id: "m1", numeroCartao: "CAP-0001" }], "m1")).toEqual([]);
  });
  it("recusa telefone e email inválidos", () => {
    const erros = validarMilitante({ ...base, telefone: "abc", email: "x@" }, []);
    expect(erros.length).toBe(2);
  });
});

describe("Validação de quotas", () => {
  const hoje = "2026-06-15";
  const nova = { militanteId: "m1", mes: 6, ano: 2026, valor: 10000, dataPagamento: hoje };
  it("aceita uma quota válida", () => {
    expect(validarQuotas([nova], [], hoje)).toEqual([]);
  });
  it("recusa valor zero ou negativo", () => {
    expect(validarQuotas([{ ...nova, valor: 0 }], [], hoje)).toContain("O valor tem de ser maior que zero.");
    expect(validarQuotas([{ ...nova, valor: -1 }], [], hoje)).toContain("O valor tem de ser maior que zero.");
  });
  it("recusa mês já pago", () => {
    expect(validarQuotas([nova], [q(6, 2026)], hoje)[0]).toMatch(/já está paga/);
  });
  it("aceita mês cuja quota foi estornada", () => {
    expect(validarQuotas([nova], [q(6, 2026, false)], hoje)).toEqual([]);
  });
  it("recusa data de pagamento futura", () => {
    expect(validarQuotas([{ ...nova, dataPagamento: "2026-07-01" }], [], hoje)).toContain(
      "A data de pagamento não pode ser futura.",
    );
  });
});

describe("Mapeamento de dados", () => {
  it("não envia colunas protegidas ao gravar militantes", () => {
    const row = militanteToRow({ ...base, deletedAt: "x", consentimentoEm: "y" } as Militante);
    expect(row).not.toHaveProperty("deleted_at");
    expect(row).not.toHaveProperty("consentimento_em");
    expect(row).not.toHaveProperty("id");
    expect(row.email).toBeNull();
  });
  it("converte estado da quota", () => {
    const p = quotaFromRow(
      { id: "1", militante_id: "m1", mes: 1, ano: 2026, valor: "10000.00", data_pagamento: "2026-01-05",
        estado: "ESTORNADO", estornado_em: "2026-01-06", motivo_estorno: "duplicado" },
      new Map([["m1", "João"]]),
    );
    expect(p.pago).toBe(false);
    expect(p.valor).toBe(10000);
    expect(p.militanteNome).toBe("João");
  });
  it("agrupa aprovações por mês", () => {
    const map = approvalsFromRows(
      [{ mes: 3, ano: 2026, etapa: "elaborado", nome: "T", assinado_por: "u1", assinado_em: "2026-04-01T10:00:00Z" }],
      [{ mes: 3, ano: 2026, submetido_em: "2026-04-02T10:00:00Z" }],
    );
    expect(map["3-2026"].elaborado?.assinado).toBe(true);
    expect(map["3-2026"].submetido).toBe(true);
    expect(map["3-2026"].dataSubmissao).toBe("2026-04-02");
  });
});
