/**
 * Controla o acesso à aplicação:
 *   1. Sessão Supabase (email + password)
 *   2. Perfil activo atribuído por um Administrador
 *   3. Segundo factor (TOTP) para Administrador e Tesoureiro
 *   4. Fim de sessão automático por inactividade
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { ShieldAlert, ShieldCheck, KeyRound, LogOut } from "lucide-react";
import { supabase, mensagemErro } from "../lib/supabase";
import { LoginScreen } from "../components/LoginScreen";
import type { UserSession } from "../types";
import { varianteVisual } from "../lib/permissoes";
import { passwordMin, validarNovaPassword } from "../lib/validation";

const INACTIVIDADE_MS = 30 * 60 * 1000; // 30 minutos

type Estado =
  | { tipo: "a-verificar" }
  | { tipo: "sem-sessao" }
  | { tipo: "recuperacao" }
  | { tipo: "sem-perfil"; email: string }
  | { tipo: "mfa-registo"; user: UserSession }
  | { tipo: "mfa-desafio"; user: UserSession; factorId: string }
  | { tipo: "troca-obrigatoria"; user: UserSession }
  | { tipo: "pronto"; user: UserSession };

interface Props {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  children: (user: UserSession, logout: () => Promise<void>) => React.ReactNode;
}

export function AuthGate({ theme, onToggleTheme, children }: Props) {
  const [estado, setEstado] = useState<Estado>({ tipo: "a-verificar" });
  const emRecuperacao = useRef(false);

  const avaliarSessao = useCallback(async (session: Session | null) => {
    if (emRecuperacao.current) return;
    if (!session) {
      setEstado({ tipo: "sem-sessao" });
      return;
    }
    const { data: linhas, error } = await supabase.rpc("minha_sessao");
    const perfil = Array.isArray(linhas) ? linhas[0] : null;
    if (error || !perfil || !perfil.perfil_id || !perfil.activo) {
      setEstado({ tipo: "sem-perfil", email: session.user.email ?? "" });
      return;
    }
    const permissoes: string[] = perfil.permissoes ?? [];
    const user: UserSession = {
      id: perfil.id,
      nome: perfil.nome,
      email: perfil.email,
      perfil: perfil.perfil,
      perfilId: perfil.perfil_id,
      permissoes,
      exigeMfa: !!perfil.exige_mfa,
      role: varianteVisual(permissoes),
    };

    const { data: mfaOk } = await supabase.rpc("mfa_satisfeito");
    if (mfaOk === false) {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const totp = factors?.totp?.find(f => f.status === "verified");
      setEstado(totp ? { tipo: "mfa-desafio", user, factorId: totp.id } : { tipo: "mfa-registo", user });
      return;
    }
    // Conta criada pelo Administrador com password temporária: trocar antes de entrar.
    if (perfil.deve_alterar_password) {
      setEstado({ tipo: "troca-obrigatoria", user });
      return;
    }
    setEstado({ tipo: "pronto", user });
  }, []);

  useEffect(() => {
    let activo = true;
    supabase.auth.getSession().then(({ data }) => activo && void avaliarSessao(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((evento, session) => {
      if (evento === "PASSWORD_RECOVERY") {
        emRecuperacao.current = true;
        setEstado({ tipo: "recuperacao" });
        return;
      }
      if (evento === "SIGNED_IN" || evento === "SIGNED_OUT" || evento === "MFA_CHALLENGE_VERIFIED") {
        // Diferido: não chamar a API dentro do callback (recomendação Supabase).
        setTimeout(() => void avaliarSessao(session), 0);
      }
    });
    return () => {
      activo = false;
      sub.subscription.unsubscribe();
    };
  }, [avaliarSessao]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setEstado({ tipo: "sem-sessao" });
  }, []);

  // Fim de sessão por inactividade
  const temporizador = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (estado.tipo !== "pronto") return;
    const reiniciar = () => {
      window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(() => void logout(), INACTIVIDADE_MS);
    };
    const eventos = ["mousemove", "keydown", "click", "scroll", "touchstart"] as const;
    eventos.forEach(e => window.addEventListener(e, reiniciar, { passive: true }));
    reiniciar();
    return () => {
      window.clearTimeout(temporizador.current);
      eventos.forEach(e => window.removeEventListener(e, reiniciar));
    };
  }, [estado.tipo, logout]);

  switch (estado.tipo) {
    case "a-verificar":
      return <Ecra><p className="text-xs font-bold text-zinc-400">A verificar sessão…</p></Ecra>;
    case "sem-sessao":
      return <LoginScreen theme={theme} onToggleTheme={onToggleTheme} />;
    case "recuperacao":
      return (
        <NovaPassword
          onConcluido={() => {
            emRecuperacao.current = false;
            void supabase.auth.getSession().then(({ data }) => avaliarSessao(data.session));
          }}
        />
      );
    case "sem-perfil":
      return (
        <Ecra>
          <ShieldAlert className="w-8 h-8 text-amber-500" />
          <h2 className="text-lg font-black text-white uppercase">Conta sem acesso</h2>
          <p className="text-xs text-zinc-400 max-w-sm">
            A conta <strong className="text-zinc-200">{estado.email}</strong> foi autenticada, mas ainda não tem perfil
            atribuído ou está desactivada. Peça ao Administrador do CAP-190 que lhe atribua um perfil.
          </p>
          <BotaoSair onClick={logout} />
        </Ecra>
      );
    case "mfa-registo":
      return <RegistoMfa user={estado.user} onConcluido={() => void supabase.auth.getSession().then(({ data }) => avaliarSessao(data.session))} onSair={logout} />;
    case "mfa-desafio":
      return <DesafioMfa factorId={estado.factorId} onConcluido={() => void supabase.auth.getSession().then(({ data }) => avaliarSessao(data.session))} onSair={logout} />;
    case "troca-obrigatoria":
      return (
        <NovaPassword
          titulo="Defina a sua password"
          explicacao="A sua conta foi criada com uma password temporária. Escolha agora uma password pessoal."
          onSair={logout}
          onConcluido={async () => {
            await supabase.rpc("password_alterada");
            const { data } = await supabase.auth.getSession();
            await avaliarSessao(data.session);
          }}
        />
      );
    case "pronto":
      return <>{children(estado.user, logout)}</>;
  }
}

// ---------------------------------------------------------------------------

function Ecra({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-xl p-8 flex flex-col items-center text-center gap-4">
        {children}
      </div>
    </div>
  );
}

function BotaoSair({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="mt-2 inline-flex items-center gap-2 text-[11px] font-black uppercase text-zinc-400 hover:text-white cursor-pointer">
      <LogOut className="w-3.5 h-3.5" /> Terminar sessão
    </button>
  );
}

function CampoCodigo({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={value}
      onChange={e => onChange(e.target.value.replace(/\D/g, ""))}
      placeholder="000000"
      className="w-40 text-center tracking-[0.5em] font-mono text-lg font-black rounded-lg py-2.5 bg-zinc-950 border border-zinc-700 text-white focus:border-red-600 outline-hidden"
      aria-label="Código de 6 dígitos"
    />
  );
}

function RegistoMfa({ user, onConcluido, onSair }: { user: UserSession; onConcluido: () => void; onSair: () => void }) {
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aEnviar, setAEnviar] = useState(false);

  useEffect(() => {
    (async () => {
      // Remove registos TOTP não verificados de tentativas anteriores.
      const { data: lista } = await supabase.auth.mfa.listFactors();
      for (const f of lista?.all ?? []) {
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `SGI CAP-190 ${Date.now()}` });
      if (error) { setErro(mensagemErro(error)); return; }
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
  }, []);

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factor) return;
    setAEnviar(true);
    setErro(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo });
    setAEnviar(false);
    if (error) { setErro("Código inválido. Tente novamente."); return; }
    onConcluido();
  };

  return (
    <Ecra>
      <ShieldCheck className="w-8 h-8 text-emerald-500" />
      <h2 className="text-lg font-black text-white uppercase">Activar segundo factor</h2>
      <p className="text-xs text-zinc-400">
        O perfil <strong className="text-zinc-200">{user.perfil}</strong> tem acesso a dados financeiros e pessoais sensíveis.
        Leia o código QR com uma aplicação autenticadora (Google Authenticator, Microsoft Authenticator, Authy…).
      </p>
      {factor ? (
        <>
          <img src={factor.qr} alt="Código QR para a aplicação autenticadora" className="w-44 h-44 bg-white rounded-lg p-2" />
          <p className="text-[10px] text-zinc-500 font-mono break-all">Chave manual: {factor.secret}</p>
          <form onSubmit={confirmar} className="flex flex-col items-center gap-3">
            <CampoCodigo value={codigo} onChange={setCodigo} />
            <button disabled={codigo.length !== 6 || aEnviar}
              className="bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-black text-xs uppercase py-2.5 px-6 rounded-lg cursor-pointer">
              Confirmar
            </button>
          </form>
        </>
      ) : !erro && <p className="text-xs text-zinc-500">A preparar…</p>}
      {erro && <p className="text-xs font-bold text-red-400">{erro}</p>}
      <BotaoSair onClick={onSair} />
    </Ecra>
  );
}

function DesafioMfa({ factorId, onConcluido, onSair }: { factorId: string; onConcluido: () => void; onSair: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aEnviar, setAEnviar] = useState(false);

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    setAEnviar(true);
    setErro(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: codigo });
    setAEnviar(false);
    if (error) { setErro("Código inválido ou expirado."); setCodigo(""); return; }
    onConcluido();
  };

  return (
    <Ecra>
      <KeyRound className="w-8 h-8 text-[#F9D71C]" />
      <h2 className="text-lg font-black text-white uppercase">Verificação em dois passos</h2>
      <p className="text-xs text-zinc-400">Introduza o código de 6 dígitos da sua aplicação autenticadora.</p>
      <form onSubmit={confirmar} className="flex flex-col items-center gap-3">
        <CampoCodigo value={codigo} onChange={setCodigo} />
        <button disabled={codigo.length !== 6 || aEnviar}
          className="bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-black text-xs uppercase py-2.5 px-6 rounded-lg cursor-pointer">
          Verificar
        </button>
      </form>
      {erro && <p className="text-xs font-bold text-red-400">{erro}</p>}
      <BotaoSair onClick={onSair} />
    </Ecra>
  );
}

function NovaPassword({ onConcluido, onSair, titulo = "Definir nova password", explicacao }: {
  onConcluido: () => void | Promise<void>;
  onSair?: () => void;
  titulo?: string;
  explicacao?: string;
}) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aGravar, setAGravar] = useState(false);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalida = validarNovaPassword(p1, p2);
    if (invalida) { setErro(invalida); return; }
    setAGravar(true);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setAGravar(false);
    if (error) {
      setErro(/same|different/i.test(error.message) ? "A nova password tem de ser diferente da anterior." : mensagemErro(error));
      return;
    }
    await onConcluido();
  };

  const campo = "w-full rounded-lg py-2.5 px-4 text-xs font-bold bg-zinc-950 border border-zinc-700 text-white focus:border-red-600 outline-hidden";
  return (
    <Ecra>
      <KeyRound className="w-8 h-8 text-[#F9D71C]" />
      <h2 className="text-lg font-black text-white uppercase">{titulo}</h2>
      {explicacao && <p className="text-xs text-zinc-400">{explicacao}</p>}
      <form onSubmit={guardar} className="w-full space-y-3" id="form-nova-password">
        <input type="password" autoComplete="new-password" placeholder={`Nova password (mín. ${passwordMin()} caracteres)`} value={p1} onChange={e => setP1(e.target.value)} className={campo} id="nova-password-1" />
        <input type="password" autoComplete="new-password" placeholder="Repetir password" value={p2} onChange={e => setP2(e.target.value)} className={campo} id="nova-password-2" />
        <button disabled={aGravar} className="w-full bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-black text-xs uppercase py-3 rounded-lg cursor-pointer">
          {aGravar ? "A guardar…" : "Guardar"}
        </button>
      </form>
      {erro && <p className="text-xs font-bold text-red-400" role="alert">{erro}</p>}
      {onSair && <BotaoSair onClick={onSair} />}
    </Ecra>
  );
}

/** Janela «Alterar password» para utilizadores com sessão iniciada. */
export function AlterarPasswordModal({ onFechar, onAlterada }: { onFechar: () => void; onAlterada: () => void }) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aGravar, setAGravar] = useState(false);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalida = validarNovaPassword(p1, p2);
    if (invalida) { setErro(invalida); return; }
    setAGravar(true);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setAGravar(false);
    if (error) {
      setErro(/same|different/i.test(error.message) ? "A nova password tem de ser diferente da anterior." : mensagemErro(error));
      return;
    }
    await supabase.rpc("password_alterada");
    onAlterada();
  };

  const campo = "w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600";
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-alterar-password">
      <form onSubmit={guardar} className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 space-y-3 text-xs">
        <h3 className="text-sm font-black uppercase text-zinc-900 flex items-center gap-2"><KeyRound className="w-4 h-4 text-red-700" /> Alterar password</h3>
        <p className="text-zinc-500 font-bold">Mínimo {passwordMin()} caracteres, com maiúsculas, minúsculas, números e um símbolo.</p>
        <input type="password" autoComplete="new-password" placeholder="Nova password" value={p1} onChange={e => setP1(e.target.value)} className={campo} />
        <input type="password" autoComplete="new-password" placeholder="Repetir password" value={p2} onChange={e => setP2(e.target.value)} className={campo} />
        {erro && <p className="text-red-700 font-bold" role="alert">{erro}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onFechar} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
          <button disabled={aGravar} className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">
            {aGravar ? "A guardar…" : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}
