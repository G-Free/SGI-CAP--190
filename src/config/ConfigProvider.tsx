/**
 * Serviço central de configurações no navegador.
 *  - Antes do login: carrega as configurações públicas (nome, aparência, manutenção).
 *  - Depois do login: carrega todas as configurações e as funcionalidades activas
 *    para o utilizador (feature flags).
 * Os valores ficam em lib/configRuntime (lidos também por código fora do React:
 * cálculo de quotas, PDF, CSV, validação de password).
 */
import React, { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "../lib/supabase";
import { aoMudarConfiguracoes, definirConfiguracoes, todasConfiguracoes } from "../lib/configRuntime";

export type NomeLista = "cargos" | "bairros" | "sectores" | "zonas";

interface ConfigContexto {
  /** Funcionalidades activas para o utilizador (null = ainda não carregadas / sem sessão). */
  funcionalidades: string[] | null;
  /** Valores activos das tabelas de referência, por ordem. */
  listas: Partial<Record<NomeLista, string[]>>;
  carregado: boolean;
  recarregar: () => Promise<void>;
}

const Ctx = createContext<ConfigContexto>({ funcionalidades: null, listas: {}, carregado: false, recarregar: async () => {} });

let cachePublicas: Record<string, unknown> = {};

async function carregarPublicas() {
  const { data } = await supabase.rpc("configuracoes_publicas");
  if (data && typeof data === "object") {
    cachePublicas = data as Record<string, unknown>;
    definirConfiguracoes({ ...todasConfiguracoes(), ...cachePublicas });
  }
}

/** Aplica tamanho do texto e título do documento. */
function aplicarAparencia() {
  const c = todasConfiguracoes();
  document.title = c.app_nome;
  const tamanho = { pequeno: "15px", normal: "16px", grande: "17.5px" }[c.tamanho_texto] ?? "16px";
  document.documentElement.style.fontSize = tamanho;
}

export function ConfigProvider({ children }: { children: React.ReactNode }) {
  const [carregado, setCarregado] = useState(false);
  useEffect(() => {
    const off = aoMudarConfiguracoes(aplicarAparencia);
    void carregarPublicas().finally(() => { aplicarAparencia(); setCarregado(true); });
    return () => { off(); };
  }, []);
  return <Ctx.Provider value={{ funcionalidades: null, listas: {}, carregado, recarregar: carregarPublicas }}>{children}</Ctx.Provider>;
}

/** Dentro da sessão: todas as configurações e as funcionalidades do utilizador. */
export function ConfigSessaoProvider({ children }: { children: React.ReactNode }) {
  const [funcionalidades, setFuncionalidades] = useState<string[] | null>(null);
  const [listas, setListas] = useState<Partial<Record<NomeLista, string[]>>>({});
  const [carregado, setCarregado] = useState(false);

  const recarregar = useCallback(async () => {
    const [c, f, l] = await Promise.all([
      supabase.from("configuracoes").select("chave,valor"),
      supabase.rpc("minhas_funcionalidades"),
      supabase.from("listas_referencia").select("lista,valor,ordem").eq("activo", true).order("ordem").order("valor"),
    ]);
    if (!l.error && Array.isArray(l.data)) {
      const r: Partial<Record<NomeLista, string[]>> = {};
      (l.data as { lista: NomeLista; valor: string }[]).forEach(x => { (r[x.lista] ??= []).push(x.valor); });
      setListas(r);
    }
    if (!c.error && Array.isArray(c.data)) {
      const todas = Object.fromEntries((c.data as { chave: string; valor: unknown }[]).map(r => [r.chave, r.valor]));
      definirConfiguracoes({ ...cachePublicas, ...todas });
    }
    if (!f.error && Array.isArray(f.data)) setFuncionalidades(f.data as string[]);
    setCarregado(true);
  }, []);

  useEffect(() => { void recarregar(); }, [recarregar]);

  return <Ctx.Provider value={{ funcionalidades, listas, carregado, recarregar }}>{children}</Ctx.Provider>;
}

export function useConfigContexto(): ConfigContexto {
  return useContext(Ctx);
}

/** Valores actuais das configurações (re-renderiza quando mudam). */
export function useConfiguracoes() {
  return useSyncExternalStore(aoMudarConfiguracoes, todasConfiguracoes, todasConfiguracoes);
}

/** Valores de uma tabela de referência (com alternativa enquanto não carrega ou se estiver vazia). */
export function useListaReferencia(lista: NomeLista, alternativa: string[] = []): string[] {
  const l = useContext(Ctx).listas[lista];
  return l && l.length ? l : alternativa;
}
