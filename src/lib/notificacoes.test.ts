import { describe, expect, it } from "vitest";
import { partesSms, preencher } from "./notificacoes";
import { temContacto } from "../components/comunicacoes/EnviarMensagem";

describe("comunicações", () => {
  it("preenche os campos do modelo", () => {
    expect(preencher("Olá {nome}, {meses} meses ({valor}). {nome}!", { nome: "Ana", meses: 3, valor: "30 000 AKZ" }))
      .toBe("Olá Ana, 3 meses (30 000 AKZ). Ana!");
  });
  it("conta partes de SMS (GSM 160/153, Unicode 70/67)", () => {
    expect(partesSms("a".repeat(160))).toBe(1);
    expect(partesSms("a".repeat(161))).toBe(2);
    expect(partesSms("Aniversário feliz")).toBe(1);
    expect(partesSms("ç".repeat(71) + "õ")).toBe(2); // «õ» não é GSM
  });
  it("verifica o contacto de cada canal", () => {
    expect(temContacto({ telefone: "923 111 222", email: undefined }, "SMS")).toBe(true);
    expect(temContacto({ telefone: "92311", email: undefined }, "WHATSAPP")).toBe(false);
    expect(temContacto({ telefone: "923111222", email: "a@b.ao" }, "EMAIL")).toBe(true);
    expect(temContacto({ telefone: "923111222", email: "x" }, "EMAIL")).toBe(false);
  });
});

import { diasAteFim, GUIAS } from "./fornecedoresCatalogo";
import { validarFornecedor } from "../components/comunicacoes/FornecedoresView";
import { verificarCanal } from "../components/comunicacoes/ConfiguracaoNotificacoes";

describe("fornecedores", () => {
  const base = {
    nome: "Resend CAP", tipo_api: "resend", canais: ["EMAIL"], estado: "Activo", razao_social: "", nif: "", pais: "", morada: "", site: "",
    contacto_nome: "", contacto_email: "", contacto_telefone: "", suporte_email: "", suporte_telefone: "", numero_contrato: "", plano: "",
    modalidade: "Pré-pago", data_inicio: null, data_fim: null, moeda: "USD", custo_sms: null, custo_email: 0.001, custo_whatsapp: null,
    orcamento_mensal: null, conta_identificador: "", remetentes_aprovados: "", url_painel: "", url_documentacao: "", observacoes: "",
  } as const;
  it("valida canais suportados, emails, datas e endereços", () => {
    expect(validarFornecedor({ ...base, canais: ["EMAIL"] } as never)).toEqual([]);
    const e = validarFornecedor({ ...base, canais: ["SMS"], contacto_email: "x", data_inicio: "2027-01-01", data_fim: "2026-01-01", site: "http://a" } as never);
    expect(e.join(" ")).toMatch(/não suporta/);
    expect(e.join(" ")).toMatch(/Email do contacto/);
    expect(e.join(" ")).toMatch(/fim do contrato/);
    expect(e.join(" ")).toMatch(/https/);
  });
  it("cada guia tem passos, documentação e canais", () => {
    for (const g of GUIAS) {
      expect(g.passos.length).toBeGreaterThan(2);
      expect(g.documentacao).toMatch(/^https:\/\//);
      expect(g.canais.length).toBeGreaterThan(0);
    }
  });
  it("calcula dias até ao fim do contrato", () => {
    expect(diasAteFim("2026-12-14", new Date(2026, 11, 4))).toBe(10);
    expect(diasAteFim("2026-12-01", new Date(2026, 11, 4))).toBe(-3);
    expect(diasAteFim(null)).toBeNull();
  });
  it("lista o que falta a cada canal", () => {
    const canal = { canal: "EMAIL", fornecedor: "teste", activo: false, modo_teste: true, remetente: "", parametros: {}, limite_diario: 1,
                    segredo_definido: false, fornecedor_id: null, updated_at: "" } as never;
    expect(verificarCanal(canal, []).every(p => !p.feito)).toBe(true);
    const f = { ...base, id: "f1" } as never;
    const ligado = { ...(canal as object), fornecedor: "resend", fornecedor_id: "f1", segredo_definido: true, activo: true, modo_teste: false } as never;
    expect(verificarCanal(ligado, [f]).every(p => p.feito)).toBe(true);
  });
});
