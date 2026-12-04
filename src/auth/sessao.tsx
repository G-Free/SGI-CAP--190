/** Sessão do utilizador disponível em toda a interface (permissões incluídas). */
import React, { createContext, useContext } from "react";
import type { Permissao } from "../lib/permissoes";
import type { UserSession } from "../types";

const SessaoContext = createContext<UserSession | null>(null);

export function SessaoProvider({ user, children }: { user: UserSession; children: React.ReactNode }) {
  return <SessaoContext.Provider value={user}>{children}</SessaoContext.Provider>;
}

export function useSessao(): UserSession | null {
  return useContext(SessaoContext);
}

/** `pode("quotas.registar")` — só para mostrar/esconder; a BD aplica as regras. */
export function usePode(): (p: Permissao) => boolean {
  const s = useContext(SessaoContext);
  return (p: Permissao) => !!s?.permissoes.includes(p);
}
