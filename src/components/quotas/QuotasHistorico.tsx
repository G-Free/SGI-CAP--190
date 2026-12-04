// Histórico de pagamentos com estorno e reposição.
import { Check, X, Calendar, AlertCircle } from "lucide-react";

import { MONTHS_FULL } from "./comum";
import type { QuotasVM } from "./useQuotasView";

export function QuotasHistorico({ vm }: { vm: QuotasVM }) {
  const { currentPage, filteredPayments, formatAKZ, handleToggle, isReadOnly, itemsPerPage, onlyPendingCurrentMonth, paginatedPayments, payments, quotaSubTab, setCurrentPage, setQuotaSubTab, totalPages } = vm;
  return (
    <>
      {/* 4. Sub-tab Content: History List of Payments */}
      {quotaSubTab === "LIST" && (
        <div className="space-y-4" id="quotas-list-content">
          {onlyPendingCurrentMonth && (
            <div className="bg-amber-50 border border-amber-200 text-amber-950 rounded-lg p-3 text-xs font-bold flex items-center gap-2 animate-in fade-in" id="list-pending-filter-alert">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>O filtro de "Apenas Não Regularizados" está ativo. Para visualizar a checklist de membros pendentes, consulte a <strong className="cursor-pointer underline text-red-700" onClick={() => setQuotaSubTab("MATRIX")}>Matriz de Quotas (Checklist)</strong>.</span>
            </div>
          )}
          {/* Table list */}
          <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden" id="payments-table-container">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" id="payments-table">
                <thead>
                  <tr className="bg-zinc-950 text-white text-[10px] uppercase font-black tracking-wider border-b border-zinc-800">
                    <th className="py-3 px-4">Militante</th>
                    <th className="py-3 px-4 w-40">Mês Pago</th>
                    <th className="py-3 px-4 w-40 text-right">Valor Contribuído</th>
                    <th className="py-3 px-4 w-32">Data Pagamento</th>
                    <th className="py-3 px-4 w-28">Estado</th>
                    <th className="py-3 px-4 w-24 text-center">Acções</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs font-semibold text-zinc-700">
                  {paginatedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center font-bold text-zinc-400">
                        <AlertCircle className="w-8 h-8 text-amber-500 mx-auto mb-2 animate-bounce" />
                        Nenhum pagamento registado nesta selecção.
                      </td>
                    </tr>
                  ) : (
                    paginatedPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50/50 transition-colors" id={`pay-row-${p.id}`}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-red-50 flex items-center justify-center text-red-600 font-black text-xs border border-red-200/50 shrink-0">
                              {p.militanteNome.charAt(0)}
                            </div>
                            <div className="leading-tight">
                              <span className="font-extrabold text-zinc-900 block">{p.militanteNome}</span>
                              <span className="text-[10px] font-mono text-zinc-400 font-bold block">ID: {p.militanteId.replace("militante-", "M")}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-bold text-zinc-700">
                          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                            {MONTHS_FULL[p.mes - 1]} / {p.ano}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-600">
                          {formatAKZ(p.valor)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-zinc-500 text-[11px]">
                          {p.dataPagamento || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            p.pago 
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}>
                            {p.pago ? "Pago" : "Estornado"}
                          </span>
                          {!p.pago && p.motivoEstorno && (
                            <span className="block text-[9px] font-bold text-zinc-400 mt-0.5 max-w-[160px] truncate" title={p.motivoEstorno}>
                              {p.motivoEstorno}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {isReadOnly ? (
                              <span className="text-zinc-400 text-[10px] font-black uppercase flex items-center gap-1 bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200">
                                <svg className="w-3 h-3 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                </svg>
                                Auditado
                              </span>
                            ) : (
                              (p.pago || !payments.some(x => x.pago && x.militanteId === p.militanteId && x.mes === p.mes && x.ano === p.ano)) ? (
                                <button
                                  onClick={() => handleToggle(p.id)}
                                  className={`p-1 border rounded cursor-pointer transition-colors ${
                                    p.pago 
                                      ? "text-zinc-500 hover:text-amber-600 bg-zinc-50 hover:bg-amber-50 border-zinc-200" 
                                      : "text-zinc-500 hover:text-emerald-600 bg-zinc-50 hover:bg-emerald-50 border-zinc-200"
                                  }`}
                                  title={p.pago ? "Estornar Pagamento" : "Repor Pagamento"}
                                  id={`toggle-pay-${p.id}`}
                                >
                                  {p.pago ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                                </button>
                              ) : (
                                <span className="text-[9px] font-black text-zinc-400 uppercase">Histórico</span>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filteredPayments.length > 0 && (
              <div className="bg-zinc-50 px-4 py-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-500 font-bold" id="quota-pagination">
                <div>
                  Mostrando <span className="text-zinc-900">{Math.min(filteredPayments.length, (currentPage - 1) * itemsPerPage + 1)}</span> a{" "}
                  <span className="text-zinc-900">{Math.min(filteredPayments.length, currentPage * itemsPerPage)}</span> de{" "}
                  <span className="text-zinc-900">{filteredPayments.length}</span> transações registadas.
                </div>
                
                <div className="flex items-center gap-2 justify-end">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    className="px-2 py-1 border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent transition-all cursor-pointer"
                    id="prev-pay-page"
                  >
                    Anterior
                  </button>
                  <span className="font-bold">Página {currentPage} de {totalPages}</span>
                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    className="px-2 py-1 border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent transition-all cursor-pointer"
                    id="next-pay-page"
                  >
                    Próxima
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </>
  );
}
