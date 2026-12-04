import { describe, expect, it } from "vitest";
import { descreverOperacao, diferencas, resumir } from "./auditoria";
import { validarNovaPassword } from "./validation";
import { PERMISSOES, tabsPermitidas, varianteVisual } from "./permissoes";
import type { RegistoAuditoria } from "../types";

const base: RegistoAuditoria = {
  id: 1, ocorrido_em: "2026-12-04T10:00:00Z", utilizador: null, tabela: "quotas", operacao: "UPDATE",
  registo_id: "q1", dados_antes: null, dados_depois: null,
};

describe("Auditoria", () => {
  it("reconhece estornos", () => {
    const r = { ...base, dados_antes: { estado: "PAGO", mes: 3, ano: 2026, valor: 10000 },
      dados_depois: { estado: "ESTORNADO", mes: 3, ano: 2026, valor: 10000, motivo_estorno: "duplicado" } };
    expect(descreverOperacao(r)).toBe("Estorno");
    expect(resumir(r)).toContain("duplicado");
  });
  it("reconhece eliminação lógica de militantes", () => {
    const r = { ...base, tabela: "militantes", dados_antes: { nome: "A", deleted_at: null }, dados_depois: { nome: "A", deleted_at: "2026-12-04" } };
    expect(descreverOperacao(r)).toBe("Eliminação lógica");
  });
  it("lista só os campos alterados e ignora carimbos técnicos", () => {
    const r = { ...base, dados_antes: { nome: "A", telefone: "1", updated_at: "x" }, dados_depois: { nome: "B", telefone: "1", updated_at: "y" } };
    expect(diferencas(r)).toEqual([{ campo: "nome", antes: "A", depois: "B" }]);
  });
  it("descreve operações de gestão de contas", () => {
    expect(descreverOperacao({ ...base, tabela: "utilizadores", operacao: "REPOR_MFA" })).toBe("2.º factor reposto");
  });
});

describe("Password", () => {
  it("exige 12 caracteres com variedade", () => {
    expect(validarNovaPassword("curta", "curta")).toMatch(/12/);
    expect(validarNovaPassword("semnumerosnemsimbolos", "semnumerosnemsimbolos")).toMatch(/maiúsculas/);
    expect(validarNovaPassword("Valida-2026-ok", "Diferente-2026")).toMatch(/coincidem/);
    expect(validarNovaPassword("Valida-2026-ok", "Valida-2026-ok")).toBeNull();
  });
});

describe("Permissões", () => {
  const tes = ["militantes.ver", "quotas.ver", "quotas.registar", "quotas.estornar", "partilha.elaborar", "relatorios.financeiros"];
  const sec = ["militantes.ver", "militantes.editar", "quotas.ver", "actividades.ver", "relatorios.cadastrais"];
  it("menus dependem das permissões", () => {
    expect(tabsPermitidas([...PERMISSOES])).toEqual(expect.arrayContaining(["UTILIZADORES", "AUDITORIA", "QUOTAS"]));
    expect(tabsPermitidas(tes)).toEqual(["DASHBOARD", "MILITANTES", "QUOTAS", "RELATORIOS", "INSTRUCOES"]);
    expect(tabsPermitidas(sec)).toEqual(["DASHBOARD", "MILITANTES", "PLANEAMENTO", "RELATORIOS", "INSTRUCOES"]);
    expect(tabsPermitidas(["auditoria.ver"])).toEqual(["DASHBOARD", "AUDITORIA", "INSTRUCOES"]);
  });
  it("variante visual de perfis personalizados", () => {
    expect(varianteVisual([...PERMISSOES])).toBe("Administrador");
    expect(varianteVisual(tes)).toBe("Tesoureiro");
    expect(varianteVisual(sec)).toBe("Secretário");
    expect(varianteVisual(["auditoria.ver"])).toBe("Secretário");
  });
});

import { validarPartilha } from "../components/quotas/EditorPartilha";
describe("Partilha", () => {
  it("exige soma de 100% com inteiros e nomes únicos", () => {
    expect(validarPartilha([{ id: "a", nome: "CAP", percentagem: 85 }, { id: "b", nome: "Central", percentagem: 15 }])).toBeNull();
    expect(validarPartilha([{ id: "a", nome: "CAP", percentagem: 90 }])).toMatch(/100%/);
    expect(validarPartilha([{ id: "a", nome: "CAP", percentagem: 50.5 }, { id: "b", nome: "X1", percentagem: 49.5 }])).toMatch(/inteiras/);
    expect(validarPartilha([{ id: "a", nome: "CAP", percentagem: 50 }, { id: "b", nome: "cap", percentagem: 50 }])).toMatch(/mesmo nome/);
    expect(validarPartilha([])).toMatch(/pelo menos/);
  });
});
