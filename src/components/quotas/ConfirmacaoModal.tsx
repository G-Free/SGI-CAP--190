// Confirmação de estorno / reposição / lançamento rápido, com motivo.
import { AlertTriangle } from "lucide-react";

import type { QuotasVM } from "./useQuotasView";

export function ConfirmacaoModal({ vm }: { vm: QuotasVM }) {
  const { confirmAction, motivoAccao, setConfirmAction, setMotivoAccao } = vm;
  return (
    <>
      {/* 7. Beautiful Confirmation Dialog Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" id="confirmation-dialog-modal">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header with appropriate theme colors depending on the action type */}
            <div className={`p-4 flex items-center gap-2.5 border-b text-white ${
              confirmAction.type === "ESTORNAR" || confirmAction.type === "DELETE"
                ? "bg-red-700 border-red-800" 
                : "bg-emerald-700 border-emerald-800"
            }`}>
              <AlertTriangle className="w-5 h-5 text-yellow-400 animate-pulse shrink-0" />
              <span className="text-xs font-black tracking-widest uppercase">
                {confirmAction.title}
              </span>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4 text-xs font-bold text-zinc-700 leading-normal">
              <p className="text-zinc-600 font-medium">
                {confirmAction.message}
              </p>
              
              {confirmAction.details && (
                <div className="bg-zinc-50 border border-zinc-100 rounded-lg p-3 space-y-1 font-mono text-[10px]">
                  {confirmAction.details.militante && (
                    <p className="flex justify-between border-b border-zinc-200/60 pb-1 text-zinc-500">
                      <span>Militante:</span>
                      <span className="font-extrabold text-zinc-950">{confirmAction.details.militante}</span>
                    </p>
                  )}
                  {confirmAction.details.ref && (
                    <p className="flex justify-between border-b border-zinc-200/60 pb-1 text-zinc-500 pt-1">
                      <span>Referência:</span>
                      <span className="font-extrabold text-zinc-950 uppercase">{confirmAction.details.ref}</span>
                    </p>
                  )}
                  {confirmAction.details.valor && (
                    <p className="flex justify-between text-zinc-500 pt-1">
                      <span>Valor:</span>
                      <span className="font-black text-emerald-600">{confirmAction.details.valor}</span>
                    </p>
                  )}
                </div>
              )}

              {confirmAction.requerMotivo && (
                <label className="block space-y-1">
                  <span className="text-[10px] font-extrabold text-zinc-700 uppercase tracking-wider">Motivo do estorno *</span>
                  <textarea
                    value={motivoAccao}
                    onChange={(e) => setMotivoAccao(e.target.value)}
                    rows={2}
                    maxLength={300}
                    className="w-full p-2 border border-zinc-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-1 focus:ring-red-600"
                    placeholder="Ex.: pagamento lançado em duplicado"
                    id="modal-motivo-estorno"
                  />
                </label>
              )}

              <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider text-center pt-1">
                Esta ação será auditada e registada no sistema.
              </p>
            </div>

            {/* Actions */}
            <div className="bg-zinc-50 px-5 py-3.5 border-t border-zinc-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setConfirmAction(null); setMotivoAccao(""); }}
                className="px-3.5 py-2 bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 font-black uppercase text-[10px] tracking-wider rounded-md cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmAction.requerMotivo && motivoAccao.trim().length < 3}
                onClick={async () => {
                  const accao = confirmAction;
                  const motivo = motivoAccao.trim();
                  setConfirmAction(null);
                  setMotivoAccao("");
                  await accao.onConfirm(motivo);
                }}
                className={`px-4 py-2 text-white font-black uppercase text-[10px] tracking-wider rounded-md cursor-pointer transition-colors shadow-xs disabled:opacity-50 ${
                  confirmAction.type === "ESTORNAR" || confirmAction.type === "DELETE"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
                id="modal-confirm-action-btn"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
