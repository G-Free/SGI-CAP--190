/**
 * Matriz de permissões editável: uma coluna por perfil, uma linha por permissão.
 *  - marcar/desmarcar permissões e «2.º factor obrigatório» de cada perfil
 *  - criar perfis novos (em branco ou a partir de um existente)
 *  - renomear e eliminar perfis sem utilizadores
 * O perfil Administrador é de sistema e não pode ser alterado.
 */
import React, { useMemo, useState } from "react";
import { Check, Copy, Lock, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import type { PerfilAcesso, PermissaoCatalogo } from "../../types";

type Notify = (n: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;

interface Props {
  perfis: PerfilAcesso[];
  catalogo: PermissaoCatalogo[];
  utilizadoresPorPerfil: Record<string, number>;
  meuPerfilId: string;
  onAlterado: () => Promise<void>;
  onAddNotification: Notify;
}

type Rascunho = Record<string, { permissoes: Set<string>; exige_mfa: boolean }>;

export function EditorPerfis({ perfis, catalogo, utilizadoresPorPerfil, meuPerfilId, onAlterado, onAddNotification }: Props) {
  const [rascunho, setRascunho] = useState<Rascunho>({});
  const [aGravar, setAGravar] = useState<string | null>(null);
  const [novo, setNovo] = useState<{ nome: string; descricao: string; base: string } | null>(null);
  const [aRenomear, setARenomear] = useState<PerfilAcesso | null>(null);

  const modulos = useMemo(() => {
    const m = new Map<string, PermissaoCatalogo[]>();
    [...catalogo].sort((a, b) => a.ordem - b.ordem).forEach(p => m.set(p.modulo, [...(m.get(p.modulo) ?? []), p]));
    return Array.from(m.entries());
  }, [catalogo]);

  const estado = (p: PerfilAcesso) => rascunho[p.id] ?? { permissoes: new Set(p.permissoes), exige_mfa: p.exige_mfa };
  const alterado = (p: PerfilAcesso) => {
    const r = rascunho[p.id];
    if (!r) return false;
    const orig = new Set(p.permissoes);
    return r.exige_mfa !== p.exige_mfa || r.permissoes.size !== orig.size || [...r.permissoes].some(x => !orig.has(x));
  };

  const alternar = (p: PerfilAcesso, codigo: string) => {
    const e = estado(p);
    const s = new Set(e.permissoes);
    if (s.has(codigo)) s.delete(codigo); else s.add(codigo);
    setRascunho(r => ({ ...r, [p.id]: { ...e, permissoes: s } }));
  };
  const alternarMfa = (p: PerfilAcesso) => {
    const e = estado(p);
    setRascunho(r => ({ ...r, [p.id]: { ...e, exige_mfa: !e.exige_mfa } }));
  };
  const descartar = (p: PerfilAcesso) => setRascunho(r => { const c = { ...r }; delete c[p.id]; return c; });

  const guardar = async (p: PerfilAcesso, nome = p.nome, descricao = p.descricao) => {
    const e = estado(p);
    if (p.id === meuPerfilId && !e.permissoes.has("utilizadores.gerir")) {
      onAddNotification({ type: "error", title: "Alteração recusada", message: "Não pode retirar ao seu próprio perfil a gestão de utilizadores." });
      return;
    }
    setAGravar(p.id);
    const { error } = await supabase.rpc("guardar_perfil", {
      p_id: p.id, p_nome: nome, p_descricao: descricao, p_exige_mfa: e.exige_mfa, p_permissoes: [...e.permissoes],
    });
    setAGravar(null);
    if (error) {
      onAddNotification({ type: "error", title: "Erro ao guardar perfil", message: mensagemErro(error) });
      return;
    }
    descartar(p);
    onAddNotification({ type: "success", title: "Perfil actualizado", message: `As permissões de «${nome}» foram guardadas. Aplicam-se no próximo acesso de cada utilizador.` });
    await onAlterado();
  };

  const criar = async () => {
    if (!novo) return;
    const base = perfis.find(p => p.id === novo.base);
    const { error } = await supabase.rpc("guardar_perfil", {
      p_id: null, p_nome: novo.nome, p_descricao: novo.descricao,
      p_exige_mfa: base?.exige_mfa ?? false, p_permissoes: base?.permissoes ?? [],
    });
    if (error) {
      onAddNotification({ type: "error", title: "Erro ao criar perfil", message: mensagemErro(error) });
      return;
    }
    setNovo(null);
    onAddNotification({ type: "success", title: "Perfil criado", message: `«${novo.nome}» foi criado. Marque as permissões na matriz e guarde.` });
    await onAlterado();
  };

  const eliminar = async (p: PerfilAcesso) => {
    if (!confirm(`Eliminar o perfil «${p.nome}»?`)) return;
    const { error } = await supabase.rpc("eliminar_perfil", { p_id: p.id });
    if (error) {
      onAddNotification({ type: "error", title: "Erro ao eliminar perfil", message: mensagemErro(error) });
      return;
    }
    onAddNotification({ type: "warning", title: "Perfil eliminado", message: `«${p.nome}» foi eliminado.` });
    await onAlterado();
  };

  return (
    <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden" id="matriz-permissoes">
      <div className="p-4 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs font-bold text-zinc-500 max-w-3xl">
          Marque o que cada perfil pode fazer e carregue em <strong>Guardar</strong> na coluna do perfil. As regras são
          aplicadas pela base de dados. O perfil <strong>Administrador</strong> é de sistema e tem sempre acesso total.
        </p>
        <button type="button" onClick={() => setNovo({ nome: "", descricao: "", base: "" })} id="novo-perfil-btn"
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer shrink-0">
          <Plus className="w-4 h-4 text-yellow-400" /> Novo perfil
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs" id="tabela-matriz">
          <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
            <tr>
              <th className="text-left py-3 px-4 min-w-[260px]">Permissão</th>
              {perfis.map(p => (
                <th key={p.id} className="text-center py-3 px-3 min-w-[130px]">
                  <span className="flex items-center justify-center gap-1">
                    {p.sistema && <Lock className="w-3 h-3 text-yellow-400" />}
                    {p.nome}
                  </span>
                  <span className="block text-[9px] font-bold text-zinc-400 normal-case">
                    {utilizadoresPorPerfil[p.id] ?? 0} utilizador(es)
                  </span>
                  {!p.sistema && (
                    <span className="flex justify-center gap-1.5 mt-1">
                      <button type="button" onClick={() => setARenomear(p)} title="Renomear" aria-label={`Renomear ${p.nome}`}
                        className="text-zinc-400 hover:text-white cursor-pointer"><Pencil className="w-3 h-3" /></button>
                      <button type="button" onClick={() => setNovo({ nome: `${p.nome} (cópia)`, descricao: p.descricao, base: p.id })}
                        title="Duplicar" aria-label={`Duplicar ${p.nome}`} className="text-zinc-400 hover:text-white cursor-pointer"><Copy className="w-3 h-3" /></button>
                      <button type="button" onClick={() => void eliminar(p)} disabled={(utilizadoresPorPerfil[p.id] ?? 0) > 0}
                        title={(utilizadoresPorPerfil[p.id] ?? 0) > 0 ? "Tem utilizadores atribuídos" : "Eliminar"} aria-label={`Eliminar ${p.nome}`}
                        className="text-zinc-400 hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer" id={`eliminar-perfil-${p.id}`}>
                        <Trash2 className="w-3 h-3" /></button>
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {modulos.map(([modulo, perms]) => (
              <React.Fragment key={modulo}>
                <tr className="bg-zinc-50">
                  <td colSpan={perfis.length + 1} className="py-1.5 px-4 text-[10px] font-black uppercase tracking-wider text-zinc-500">{modulo}</td>
                </tr>
                {perms.map(perm => (
                  <tr key={perm.codigo} className="hover:bg-zinc-50/60">
                    <td className="py-2 px-4 font-bold text-zinc-800">
                      {perm.descricao}
                      <span className="block text-[9px] font-mono text-zinc-400">{perm.codigo}</span>
                    </td>
                    {perfis.map(p => {
                      const marcado = estado(p).permissoes.has(perm.codigo);
                      return (
                        <td key={p.id} className="py-2 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={marcado}
                            disabled={p.sistema}
                            onChange={() => alternar(p, perm.codigo)}
                            className="w-4 h-4 accent-red-700 cursor-pointer disabled:cursor-not-allowed"
                            aria-label={`${p.nome}: ${perm.descricao}`}
                            id={`perm-${p.id}-${perm.codigo}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </React.Fragment>
            ))}
            <tr className="bg-amber-50/40">
              <td className="py-2.5 px-4 font-bold text-zinc-800">
                Verificação em dois passos obrigatória
                <span className="block text-[9px] font-semibold text-zinc-400">Recomendado para perfis com acesso financeiro ou administrativo.</span>
              </td>
              {perfis.map(p => (
                <td key={p.id} className="py-2.5 px-3 text-center">
                  <input type="checkbox" checked={estado(p).exige_mfa} disabled={p.sistema} onChange={() => alternarMfa(p)}
                    className="w-4 h-4 accent-red-700 cursor-pointer disabled:cursor-not-allowed" aria-label={`${p.nome}: 2.º factor obrigatório`}
                    id={`mfa-${p.id}`} />
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-4" />
              {perfis.map(p => (
                <td key={p.id} className="py-3 px-3 text-center">
                  {p.sistema ? (
                    <span className="text-[9px] font-black text-zinc-400 uppercase">Protegido</span>
                  ) : alterado(p) ? (
                    <span className="flex flex-col gap-1 items-center">
                      <button type="button" onClick={() => void guardar(p)} disabled={aGravar === p.id} id={`guardar-perfil-${p.id}`}
                        className="px-2.5 py-1 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded text-[10px] font-black uppercase cursor-pointer flex items-center gap-1">
                        <Save className="w-3 h-3" /> {aGravar === p.id ? "A guardar…" : "Guardar"}
                      </button>
                      <button type="button" onClick={() => descartar(p)} className="text-[9px] font-bold text-zinc-500 underline cursor-pointer">Descartar</button>
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-emerald-600 flex items-center justify-center gap-1"><Check className="w-3 h-3" /> Guardado</span>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {novo && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-novo-perfil">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase text-zinc-900">Novo perfil</h3>
              <button type="button" onClick={() => setNovo(null)} aria-label="Fechar" className="text-zinc-400 hover:text-zinc-800 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Nome *</span>
              <input value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} maxLength={60} id="novo-perfil-nome"
                className="w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-red-600"
                placeholder="Ex.: Auditor Interno, Coordenador de Zona" /></label>
            <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Descrição</span>
              <input value={novo.descricao} onChange={e => setNovo({ ...novo, descricao: e.target.value })} maxLength={300}
                className="w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg bg-zinc-50 focus:outline-none focus:ring-1 focus:ring-red-600" /></label>
            <label className="block space-y-1"><span className="font-extrabold text-zinc-700">Começar com as permissões de</span>
              <select value={novo.base} onChange={e => setNovo({ ...novo, base: e.target.value })} id="novo-perfil-base"
                className="w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg bg-zinc-50">
                <option value="">— Nenhuma (perfil em branco) —</option>
                {perfis.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select></label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setNovo(null)} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
              <button type="button" onClick={() => void criar()} disabled={novo.nome.trim().length < 2} id="novo-perfil-criar"
                className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">Criar perfil</button>
            </div>
          </div>
        </div>
      )}

      {aRenomear && (
        <RenomearPerfil
          perfil={aRenomear}
          onFechar={() => setARenomear(null)}
          onGuardar={async (nome, descricao) => { const p = aRenomear; setARenomear(null); await guardar(p, nome, descricao); }}
        />
      )}
    </div>
  );
}

function RenomearPerfil({ perfil, onFechar, onGuardar }: {
  perfil: PerfilAcesso; onFechar: () => void; onGuardar: (nome: string, descricao: string) => void | Promise<void>;
}) {
  const [nome, setNome] = useState(perfil.nome);
  const [descricao, setDescricao] = useState(perfil.descricao);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-3 text-xs">
        <h3 className="text-sm font-black uppercase text-zinc-900">Renomear perfil</h3>
        <input value={nome} onChange={e => setNome(e.target.value)} maxLength={60}
          className="w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600" />
        <input value={descricao} onChange={e => setDescricao(e.target.value)} maxLength={300} placeholder="Descrição"
          className="w-full px-3 py-2 text-xs font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600" />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
          <button type="button" onClick={() => void onGuardar(nome.trim(), descricao.trim())} disabled={nome.trim().length < 2}
            className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">Guardar</button>
        </div>
      </div>
    </div>
  );
}
