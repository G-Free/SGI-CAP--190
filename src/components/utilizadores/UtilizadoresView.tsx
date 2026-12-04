/**
 * Módulo «Utilizadores e Permissões» (só Administrador).
 *  - lista de contas com perfil, estado, 2.º factor e último acesso
 *  - criar conta (password temporária mostrada uma única vez)
 *  - alterar perfil / activar / desactivar / corrigir nome
 *  - repor password e 2.º factor
 *  - matriz de permissões editável e perfis personalizados (EditorPerfis)
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  UserPlus, ShieldCheck, ShieldOff, KeyRound, RefreshCw, Copy, Check, X, Pencil, Search, Lock,
} from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { EditorPerfis } from "./EditorPerfis";
import type { PerfilAcesso, PermissaoCatalogo, UserSession, UtilizadorGestao } from "../../types";

type Notify = (n: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;

interface Props {
  userSession: UserSession;
  onAddNotification: Notify;
}

/** Chama a Edge Function e devolve a mensagem de erro do servidor quando existe. */
async function gerir<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<{ data?: T; erro?: string }> {
  const { data, error } = await supabase.functions.invoke("gerir-utilizadores", { body });
  if (error) {
    let erro = "Não foi possível concluir a operação.";
    try {
      const ctx = (error as { context?: Response }).context;
      const j = ctx ? await ctx.json() : null;
      if (j?.error) erro = j.error;
    } catch { /* ignorar */ }
    return { erro };
  }
  return { data: data as T };
}

const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-AO", { dateStyle: "short", timeStyle: "short" }) : "Nunca";

export function UtilizadoresView({ userSession, onAddNotification }: Props) {
  const [lista, setLista] = useState<UtilizadorGestao[]>([]);
  const [perfis, setPerfis] = useState<PerfilAcesso[]>([]);
  const [catalogo, setCatalogo] = useState<PermissaoCatalogo[]>([]);
  const [aCarregar, setACarregar] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [pesquisa, setPesquisa] = useState("");
  const [aba, setAba] = useState<"CONTAS" | "PERMISSOES">("CONTAS");

  const [novoAberto, setNovoAberto] = useState(false);
  const [passwordMostrada, setPasswordMostrada] = useState<{ email: string; password: string } | null>(null);
  const [confirmacao, setConfirmacao] = useState<{ titulo: string; texto: string; accao: () => Promise<void> } | null>(null);
  const [aEditarNome, setAEditarNome] = useState<UtilizadorGestao | null>(null);

  const carregar = useCallback(async () => {
    setACarregar(true);
    const [u, p, pp, c] = await Promise.all([
      supabase.rpc("listar_utilizadores"),
      supabase.from("perfis").select("id,nome,descricao,exige_mfa,sistema").order("sistema", { ascending: false }).order("nome"),
      supabase.from("perfil_permissoes").select("perfil_id,permissao"),
      supabase.from("permissoes").select("codigo,modulo,descricao,ordem").order("ordem"),
    ]);
    const erroCarga = u.error ?? p.error ?? pp.error ?? c.error;
    if (erroCarga) setErro(mensagemErro(erroCarga));
    else {
      setErro(null);
      setLista((u.data ?? []) as UtilizadorGestao[]);
      const porPerfil = new Map<string, string[]>();
      for (const r of (pp.data ?? []) as { perfil_id: string; permissao: string }[]) {
        porPerfil.set(r.perfil_id, [...(porPerfil.get(r.perfil_id) ?? []), r.permissao]);
      }
      setPerfis(((p.data ?? []) as Omit<PerfilAcesso, "permissoes">[]).map(x => ({ ...x, permissoes: porPerfil.get(x.id) ?? [] })));
      setCatalogo((c.data ?? []) as PermissaoCatalogo[]);
    }
    setACarregar(false);
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const filtrados = useMemo(() => {
    const t = pesquisa.trim().toLowerCase();
    return t ? lista.filter(u => u.nome.toLowerCase().includes(t) || u.email.toLowerCase().includes(t)) : lista;
  }, [lista, pesquisa]);

  const resumo = useMemo(() => ({
    total: lista.length,
    activos: lista.filter(u => u.activo && u.perfil_id).length,
    semPerfil: lista.filter(u => !u.perfil_id).length,
    semMfa: lista.filter(u => u.activo && u.exige_mfa && !u.mfa_activo).length,
  }), [lista]);

  const utilizadoresPorPerfil = useMemo(() => {
    const m: Record<string, number> = {};
    lista.forEach(u => { if (u.perfil_id) m[u.perfil_id] = (m[u.perfil_id] ?? 0) + 1; });
    return m;
  }, [lista]);

  const definirPerfil = async (u: UtilizadorGestao, perfilId: string | null, activo: boolean) => {
    const { error } = await supabase.rpc("definir_perfil", { p_utilizador: u.id, p_perfil: perfilId, p_activo: activo });
    if (error) {
      onAddNotification({ type: "error", title: "Erro ao actualizar utilizador", message: mensagemErro(error) });
      return;
    }
    onAddNotification({
      type: "info",
      title: "Utilizador actualizado",
      message: `${u.nome}: ${activo ? (perfis.find(p => p.id === perfilId)?.nome ?? "sem perfil") : "conta desactivada"}.`,
    });
    await carregar();
  };

  const reporPassword = (u: UtilizadorGestao) =>
    setConfirmacao({
      titulo: "Repor password",
      texto: `Será gerada uma nova password temporária para ${u.nome}. A password actual deixa de funcionar e a pessoa terá de definir uma nova no próximo acesso.`,
      accao: async () => {
        const r = await gerir<{ password_temporaria: string }>({ accao: "repor_password", utilizador: u.id });
        if (r.erro || !r.data) {
          onAddNotification({ type: "error", title: "Erro ao repor password", message: r.erro ?? "" });
          return;
        }
        setPasswordMostrada({ email: u.email, password: r.data.password_temporaria });
        await carregar();
      },
    });

  const reporMfa = (u: UtilizadorGestao) =>
    setConfirmacao({
      titulo: "Repor verificação em dois passos",
      texto: `Os códigos da aplicação autenticadora de ${u.nome} deixam de ser aceites. No próximo acesso terá de registar a aplicação de novo. Use isto quando a pessoa perder o telemóvel.`,
      accao: async () => {
        const r = await gerir({ accao: "repor_mfa", utilizador: u.id });
        if (r.erro) {
          onAddNotification({ type: "error", title: "Erro ao repor 2.º factor", message: r.erro });
          return;
        }
        onAddNotification({ type: "warning", title: "2.º factor reposto", message: `${u.nome} terá de registar novamente a aplicação autenticadora.` });
        await carregar();
      },
    });

  return (
    <div className="space-y-6" id="utilizadores-view">
      <div className="border-b border-zinc-200 pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-zinc-950 uppercase tracking-wide">Utilizadores e Permissões</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Contas de acesso ao SGI CAP-190, perfis atribuídos e o que cada perfil pode fazer.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void carregar()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Actualizar
          </button>
          <button type="button" onClick={() => setNovoAberto(true)} id="novo-utilizador-btn"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg shadow-sm cursor-pointer">
            <UserPlus className="w-4 h-4 text-yellow-400" /> Novo Utilizador
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Cartao titulo="Contas" valor={resumo.total} />
        <Cartao titulo="Com acesso" valor={resumo.activos} />
        <Cartao titulo="Sem perfil" valor={resumo.semPerfil} alerta={resumo.semPerfil > 0} />
        <Cartao titulo="2.º factor por activar" valor={resumo.semMfa} alerta={resumo.semMfa > 0}
          nota="Perfis que o exigem activam no próximo acesso." />
      </div>

      <div className="flex gap-1 border-b border-zinc-200">
        {(["CONTAS", "PERMISSOES"] as const).map(a => (
          <button key={a} type="button" onClick={() => setAba(a)} id={`utilizadores-aba-${a.toLowerCase()}`}
            className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer ${
              aba === a ? "border-red-700 text-red-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}>
            {a === "CONTAS" ? "Contas de acesso" : "Perfis e permissões"}
          </button>
        ))}
      </div>

      {aba === "CONTAS" && (
        <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-3 border-b border-zinc-100 flex items-center gap-2">
            <Search className="w-4 h-4 text-zinc-400" />
            <input value={pesquisa} onChange={e => setPesquisa(e.target.value)} placeholder="Pesquisar por nome ou email"
              className="flex-1 text-xs font-semibold outline-hidden" aria-label="Pesquisar utilizadores" />
          </div>
          {erro && <p className="p-4 text-xs font-bold text-red-700">{erro}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-xs" id="tabela-utilizadores">
              <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="text-left py-3 px-4">Utilizador</th>
                  <th className="text-left py-3 px-4">Perfil</th>
                  <th className="text-left py-3 px-4">Estado</th>
                  <th className="text-left py-3 px-4">2.º factor</th>
                  <th className="text-left py-3 px-4">Último acesso</th>
                  <th className="text-right py-3 px-4">Acções</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {aCarregar && lista.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-zinc-400 font-bold">A carregar…</td></tr>
                )}
                {!aCarregar && filtrados.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-zinc-400 font-bold">Nenhum utilizador encontrado.</td></tr>
                )}
                {filtrados.map(u => {
                  const proprio = u.id === userSession.id;
                  return (
                    <tr key={u.id} className={`hover:bg-zinc-50 ${!u.activo ? "opacity-60" : ""}`} id={`utilizador-${u.id}`}>
                      <td className="py-3 px-4">
                        <span className="font-extrabold text-zinc-900 flex items-center gap-1.5">
                          {u.nome}
                          {proprio && <span className="text-[9px] font-black text-zinc-400 uppercase">(eu)</span>}
                          <button type="button" onClick={() => setAEditarNome(u)} title="Editar nome e email" aria-label={`Editar ${u.nome}`} id={`editar-utilizador-${u.id}`}
                            className="text-zinc-300 hover:text-zinc-700 cursor-pointer"><Pencil className="w-3 h-3" /></button>
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500">{u.email}</span>
                        {u.deve_alterar_password && (
                          <span className="block text-[9px] font-black text-amber-700 uppercase mt-0.5">Password temporária por trocar</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.perfil_id ?? ""}
                          disabled={proprio}
                          onChange={e => void definirPerfil(u, e.target.value || null, u.activo)}
                          className="px-2 py-1 text-xs font-bold border border-zinc-300 rounded bg-zinc-50 cursor-pointer disabled:cursor-not-allowed"
                          aria-label={`Perfil de ${u.nome}`}
                          id={`perfil-${u.id}`}
                        >
                          <option value="">— Sem acesso —</option>
                          {perfis.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={proprio}
                          onClick={() => void definirPerfil(u, u.perfil_id, !u.activo)}
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border cursor-pointer disabled:cursor-not-allowed ${
                            u.activo ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-zinc-100 text-zinc-500 border-zinc-200"
                          }`}
                          title={proprio ? "Não pode desactivar a sua própria conta" : u.activo ? "Desactivar conta" : "Reactivar conta"}
                          id={`estado-${u.id}`}
                        >
                          {u.activo ? "Activa" : "Desactivada"}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        {u.mfa_activo ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-black text-[10px]"><ShieldCheck className="w-3.5 h-3.5" /> Activo</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-zinc-400 font-black text-[10px]"><ShieldOff className="w-3.5 h-3.5" /> Não</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-zinc-500">{dataHora(u.ultimo_acesso)}</td>
                      <td className="py-3 px-4">
                        {proprio ? (
                          <span className="text-[9px] font-black text-zinc-400 uppercase flex items-center justify-end gap-1"><Lock className="w-3 h-3" /> A sua conta</span>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <button type="button" onClick={() => reporPassword(u)} id={`repor-password-${u.id}`}
                              className="px-2 py-1 text-[10px] font-black border border-zinc-200 rounded hover:bg-zinc-100 cursor-pointer flex items-center gap-1">
                              <KeyRound className="w-3 h-3" /> Password
                            </button>
                            <button type="button" onClick={() => reporMfa(u)} disabled={!u.mfa_activo} id={`repor-mfa-${u.id}`}
                              className="px-2 py-1 text-[10px] font-black border border-zinc-200 rounded hover:bg-zinc-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
                              <ShieldOff className="w-3 h-3" /> 2.º factor
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {aba === "PERMISSOES" && (
        <EditorPerfis
          perfis={perfis}
          catalogo={catalogo}
          utilizadoresPorPerfil={utilizadoresPorPerfil}
          meuPerfilId={userSession.perfilId}
          onAlterado={carregar}
          onAddNotification={onAddNotification}
        />
      )}

      {novoAberto && (
        <NovoUtilizadorModal
          perfis={perfis}
          onFechar={() => setNovoAberto(false)}
          onCriado={async (email, password, nome, perfilNome) => {
            setNovoAberto(false);
            setPasswordMostrada({ email, password });
            onAddNotification({ type: "success", title: "Utilizador criado", message: `${nome} (${perfilNome}) pode agora entrar no sistema.` });
            await carregar();
          }}
        />
      )}

      {passwordMostrada && <PasswordTemporariaModal {...passwordMostrada} onFechar={() => setPasswordMostrada(null)} />}

      {aEditarNome && (
        <EditarUtilizadorModal
          utilizador={aEditarNome}
          onFechar={() => setAEditarNome(null)}
          onGuardado={async (msg) => {
            setAEditarNome(null);
            onAddNotification({ type: "success", title: "Utilizador actualizado", message: msg });
            await carregar();
          }}
          onErro={m => onAddNotification({ type: "error", title: "Erro ao actualizar utilizador", message: m })}
        />
      )}

      {confirmacao && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-confirmar-utilizador">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="text-sm font-black uppercase text-zinc-900">{confirmacao.titulo}</h3>
            <p className="font-bold text-zinc-600">{confirmacao.texto}</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmacao(null)} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
              <button type="button" id="confirmar-utilizador-btn"
                onClick={async () => { const c = confirmacao; setConfirmacao(null); await c.accao(); }}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg font-black cursor-pointer">Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Cartao({ titulo, valor, alerta, nota }: { titulo: string; valor: number; alerta?: boolean; nota?: string }) {
  return (
    <div className={`bg-white border rounded-lg p-4 shadow-sm ${alerta ? "border-amber-300" : "border-zinc-200"}`}>
      <span className="text-[10px] font-black text-zinc-400 uppercase tracking-wider block">{titulo}</span>
      <span className={`text-2xl font-black font-mono ${alerta ? "text-amber-600" : "text-zinc-900"}`}>{valor}</span>
      {nota && <span className="block text-[10px] font-bold text-zinc-400 mt-1">{nota}</span>}
    </div>
  );
}

function NovoUtilizadorModal({ perfis, onFechar, onCriado }: {
  perfis: PerfilAcesso[];
  onFechar: () => void;
  onCriado: (email: string, password: string, nome: string, perfil: string) => void | Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [perfilId, setPerfilId] = useState<string>(() => perfis.find(p => !p.sistema)?.id ?? perfis[0]?.id ?? "");
  const perfil = perfis.find(p => p.id === perfilId);
  const [erro, setErro] = useState<string | null>(null);
  const [aGravar, setAGravar] = useState(false);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 2) { setErro("Indique o nome completo."); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setErro("Email inválido."); return; }
    setAGravar(true);
    setErro(null);
    if (!perfil) { setErro("Escolha um perfil."); return; }
    const r = await gerir<{ email: string; password_temporaria: string }>({ accao: "criar", nome: nome.trim(), email: email.trim(), perfil_id: perfilId });
    setAGravar(false);
    if (r.erro || !r.data) { setErro(r.erro ?? "Erro."); return; }
    await onCriado(r.data.email, r.data.password_temporaria, nome.trim(), perfil.nome);
  };

  const campo = "w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 bg-zinc-50";
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-novo-utilizador">
      <form onSubmit={criar} className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase text-zinc-900">Novo utilizador</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="text-zinc-400 hover:text-zinc-800 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Nome completo *</span>
          <input value={nome} onChange={e => setNome(e.target.value)} className={campo} id="novo-utilizador-nome" /></label>
        <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Email *</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={campo} id="novo-utilizador-email" /></label>
        <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Perfil *</span>
          <select value={perfilId} onChange={e => setPerfilId(e.target.value)} className={campo} id="novo-utilizador-perfil">
            {perfis.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select></label>
        <p className="text-[11px] font-semibold text-zinc-500">
          É gerada uma password temporária, que verá uma única vez. Entregue-a à pessoa por um meio seguro; no primeiro
          acesso terá de definir a sua própria password{perfil?.exige_mfa ? " e activar a verificação em dois passos" : ""}.
        </p>
        {erro && <p className="text-red-700 font-bold" role="alert">{erro}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onFechar} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
          <button disabled={aGravar} id="novo-utilizador-criar" className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">
            {aGravar ? "A criar…" : "Criar conta"}
          </button>
        </div>
      </form>
    </div>
  );
}

function PasswordTemporariaModal({ email, password, onFechar }: { email: string; password: string; onFechar: () => void }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-password-temporaria">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 text-xs">
        <h3 className="text-sm font-black uppercase text-zinc-900">Password temporária</h3>
        <p className="font-bold text-zinc-600">
          Entregue estes dados à pessoa. <strong className="text-red-700">Esta password não volta a ser mostrada.</strong> No
          primeiro acesso será pedida uma password nova.
        </p>
        <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 space-y-1 font-mono">
          <p><span className="text-zinc-400">Email:</span> {email}</p>
          <p className="flex items-center justify-between gap-2">
            <span><span className="text-zinc-400">Password:</span> <strong id="password-temporaria-valor">{password}</strong></span>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(password); setCopiada(true); }}
              className="flex items-center gap-1 px-2 py-1 border border-zinc-300 rounded bg-white font-sans font-black text-[10px] cursor-pointer">
              {copiada ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />} {copiada ? "Copiada" : "Copiar"}
            </button>
          </p>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={onFechar} className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg font-black cursor-pointer">Já entreguei</button>
        </div>
      </div>
    </div>
  );
}

function EditarUtilizadorModal({ utilizador, onFechar, onGuardado, onErro }: {
  utilizador: UtilizadorGestao;
  onFechar: () => void;
  onGuardado: (mensagem: string) => void | Promise<void>;
  onErro: (m: string) => void;
}) {
  const [nome, setNome] = useState(utilizador.nome);
  const [email, setEmail] = useState(utilizador.email);
  const [aGravar, setAGravar] = useState(false);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeNovo = nome.trim();
    const emailNovo = email.trim().toLowerCase();
    if (nomeNovo.length < 2) { onErro("Indique o nome completo."); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailNovo)) { onErro("Email inválido."); return; }
    setAGravar(true);
    const mudancas: string[] = [];
    if (nomeNovo !== utilizador.nome) {
      const { error } = await supabase.rpc("definir_nome_utilizador", { p_utilizador: utilizador.id, p_nome: nomeNovo });
      if (error) { setAGravar(false); onErro(mensagemErro(error)); return; }
      mudancas.push("nome");
    }
    if (emailNovo !== utilizador.email.toLowerCase()) {
      const r = await gerir({ accao: "alterar_email", utilizador: utilizador.id, email: emailNovo });
      if (r.erro) { setAGravar(false); onErro(r.erro); return; }
      mudancas.push("email (o próximo acesso usa o novo email)");
    }
    setAGravar(false);
    if (mudancas.length === 0) { onFechar(); return; }
    await onGuardado(`${nomeNovo}: alterado ${mudancas.join(" e ")}.`);
  };

  const campo = "w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 bg-zinc-50";
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-editar-utilizador">
      <form onSubmit={guardar} className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 space-y-3 text-xs">
        <h3 className="text-sm font-black uppercase text-zinc-900">Editar utilizador</h3>
        <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Nome completo</span>
          <input value={nome} onChange={e => setNome(e.target.value)} maxLength={120} className={campo} id="editar-utilizador-nome" /></label>
        <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Email de acesso</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={campo} id="editar-utilizador-email" /></label>
        <p className="text-[11px] font-semibold text-zinc-500">
          Ao mudar o email, a pessoa passa a entrar com o novo endereço. A password e a verificação em dois passos mantêm-se.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
          <button disabled={aGravar} id="editar-utilizador-guardar" className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">
            {aGravar ? "A guardar…" : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}
