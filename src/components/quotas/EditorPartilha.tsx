// Regras de partilha: consulta e edição das percentagens por beneficiário.
// A edição exige a permissão «partilha.configurar»; a base de dados valida que a soma é 100 %.
import React, { useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { Beneficiario } from "../../types";

interface Props {
  beneficiarios: Beneficiario[];
  podeEditar: boolean;
  onGuardar: (lista: Beneficiario[]) => Promise<boolean>;
}

export function validarPartilha(lista: Beneficiario[]): string | null {
  if (lista.length === 0) return "Adicione pelo menos um beneficiário.";
  if (lista.some(b => b.nome.trim().length < 2)) return "Todos os beneficiários precisam de nome.";
  if (lista.some(b => !Number.isInteger(b.percentagem) || b.percentagem < 0 || b.percentagem > 100)) {
    return "Use percentagens inteiras entre 0 e 100.";
  }
  const nomes = lista.map(b => b.nome.trim().toLowerCase());
  if (new Set(nomes).size !== nomes.length) return "Há beneficiários com o mesmo nome.";
  const total = lista.reduce((s, b) => s + b.percentagem, 0);
  if (total !== 100) return `As percentagens somam ${total}% — têm de somar exactamente 100%.`;
  return null;
}

const novoId = () => `benef-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function EditorPartilha({ beneficiarios, podeEditar, onGuardar }: Props) {
  const [rascunho, setRascunho] = useState<Beneficiario[] | null>(null);
  const [aGravar, setAGravar] = useState(false);
  const aEditar = rascunho !== null;
  const lista = rascunho ?? beneficiarios;
  const total = useMemo(() => lista.reduce((s, b) => s + (Number.isFinite(b.percentagem) ? b.percentagem : 0), 0), [lista]);
  const erro = aEditar ? validarPartilha(rascunho) : null;

  const alterar = (id: string, campo: "nome" | "percentagem", valor: string) =>
    setRascunho(r => (r ?? []).map(b => (b.id !== id ? b : campo === "nome" ? { ...b, nome: valor } : { ...b, percentagem: valor === "" ? 0 : Math.round(Number(valor)) })));

  const guardar = async () => {
    if (!rascunho || erro) return;
    setAGravar(true);
    const ok = await onGuardar(rascunho.map(b => ({ ...b, nome: b.nome.trim() })));
    setAGravar(false);
    if (ok) setRascunho(null);
  };

  return (
    <div className="space-y-3" id="editor-partilha">
      {lista.map(b => (
        <div key={b.id} className="flex items-center justify-between gap-2 bg-zinc-50 p-2.5 rounded border border-zinc-200">
          <div className="leading-tight flex-1 min-w-0">
            {aEditar ? (
              <input
                value={b.nome}
                onChange={e => alterar(b.id, "nome", e.target.value)}
                maxLength={120}
                className="w-full px-2 py-1 text-xs font-bold border border-zinc-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-red-600"
                aria-label="Nome do beneficiário"
              />
            ) : (
              <span className={`text-xs font-bold block ${b.percentagem > 0 ? "text-zinc-800" : "text-zinc-400"}`}>{b.nome}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative w-16">
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                disabled={!aEditar}
                value={b.percentagem}
                onChange={e => alterar(b.id, "percentagem", e.target.value)}
                className={`w-full text-right pr-4 py-1 text-xs font-bold border rounded font-mono ${
                  aEditar ? "bg-white border-zinc-300 text-zinc-900 focus:outline-none focus:ring-1 focus:ring-red-600" : "bg-zinc-100 border-zinc-200 text-zinc-500 cursor-not-allowed"
                }`}
                aria-label={`Percentagem de ${b.nome}`}
                id={`partilha-pct-${b.id}`}
              />
              <span className="absolute right-1 top-1.5 text-[9px] text-zinc-400 font-bold">%</span>
            </div>
            {aEditar && (
              <button type="button" onClick={() => setRascunho(r => (r ?? []).filter(x => x.id !== b.id))}
                className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer" title="Remover beneficiário" aria-label={`Remover ${b.nome}`}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ))}

      {aEditar ? (
        <div className="space-y-2">
          <button type="button" onClick={() => setRascunho(r => [...(r ?? []), { id: novoId(), nome: "", percentagem: 0 }])}
            className="w-full py-1.5 border border-dashed border-zinc-300 rounded text-[10px] font-black uppercase text-zinc-600 hover:bg-zinc-50 cursor-pointer flex items-center justify-center gap-1"
            id="partilha-adicionar">
            <Plus className="w-3.5 h-3.5" /> Adicionar beneficiário
          </button>
          <div className={`text-[11px] font-bold px-2 py-1.5 rounded border ${erro ? "bg-red-50 border-red-200 text-red-700" : "bg-emerald-50 border-emerald-200 text-emerald-700"}`} role="status">
            {erro ?? `Total ${total}% — pronto a guardar.`}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setRascunho(null)}
              className="flex-1 py-1.5 bg-zinc-100 hover:bg-zinc-200 rounded text-[10px] font-black uppercase cursor-pointer flex items-center justify-center gap-1">
              <X className="w-3.5 h-3.5" /> Cancelar
            </button>
            <button type="button" onClick={() => void guardar()} disabled={!!erro || aGravar} id="partilha-guardar"
              className="flex-1 py-1.5 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded text-[10px] font-black uppercase cursor-pointer flex items-center justify-center gap-1">
              <Check className="w-3.5 h-3.5" /> {aGravar ? "A guardar…" : "Guardar"}
            </button>
          </div>
          <p className="text-[10px] font-semibold text-zinc-400 leading-snug">
            As novas percentagens aplicam-se aos meses ainda não elaborados. Os meses já elaborados mantêm as percentagens
            em vigor na altura.
          </p>
        </div>
      ) : podeEditar ? (
        <button type="button" onClick={() => setRascunho(beneficiarios.map(b => ({ ...b })))} id="partilha-editar"
          className="w-full py-1.5 border border-zinc-300 rounded text-[10px] font-black uppercase text-zinc-700 hover:bg-zinc-50 cursor-pointer flex items-center justify-center gap-1">
          <Pencil className="w-3.5 h-3.5" /> Editar percentagens
        </button>
      ) : (
        <p className="text-[10px] font-semibold text-zinc-400">O seu perfil não permite alterar as percentagens.</p>
      )}
    </div>
  );
}
