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
