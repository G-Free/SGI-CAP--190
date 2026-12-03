// Eliminação lógica com motivo (apenas Administrador).
import { AlertTriangle } from "lucide-react";
import type { MilitantesVM } from "./useMilitantesView";

export function EliminarMilitanteModal({ vm }: { vm: MilitantesVM }) {
  const { confirmarEliminacao, eliminarAlvo, motivoEliminacao, setEliminarAlvo, setMotivoEliminacao } = vm;
  return (
    <>
      {/* Eliminação lógica com motivo (apenas Administrador) */}
      {eliminarAlvo && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" id="modal-eliminar-militante">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-sm font-black uppercase">Eliminar militante</h3>
            </div>
            <p className="font-bold text-zinc-700">
              {eliminarAlvo.nome} ({eliminarAlvo.numeroCartao}) deixará de aparecer nas listas. O histórico de quotas é
              preservado e a operação fica registada na auditoria.
            </p>
            <label className="block space-y-1">
              <span className="font-extrabold text-zinc-700">Motivo da eliminação *</span>
              <textarea
                value={motivoEliminacao}
                onChange={(e) => setMotivoEliminacao(e.target.value)}
                rows={3}
                maxLength={500}
                className="w-full p-2 border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600"
                placeholder="Ex.: pedido de desvinculação do próprio militante"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEliminarAlvo(null)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 rounded-lg font-black cursor-pointer">Cancelar</button>
              <button type="button" onClick={() => void confirmarEliminacao()} disabled={motivoEliminacao.trim().length < 3}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black cursor-pointer">
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
