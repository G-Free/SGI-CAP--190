// Matriz anual de quotas (checklist por militante e mês).
import { AlertCircle, FileText } from "lucide-react";

import { MONTHS_SHORT } from "./comum";
import type { QuotasVM } from "./useQuotasView";

export function QuotasMatriz({ vm }: { vm: QuotasVM }) {
  const { anoActual, filteredMilitantesForMatrix, formatAKZ, handleExportMatrixCSV, handleMatrixCellClick, matrixMilitantes, matrixPage, matrixPageSize, matrixYear, payments, quotaSubTab, selectedMonthFilter, selectedYearFilter, setMatrixPage, totalMatrixPages } = vm;
  return (
    <>
      {/* 5. Sub-tab Content: Interactive Matrix */}
      {quotaSubTab === "MATRIX" && (
        <div className="space-y-4" id="quotas-matrix-content">
          {selectedYearFilter === "Todos" && (
            <div className="bg-blue-50 border border-blue-200 text-blue-950 rounded-lg p-3 text-xs font-bold leading-relaxed flex items-center gap-2" id="matrix-todos-years-banner">
              <span className="flex h-2 w-2 relative shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
              </span>
              <span>
                Visualização Consolidada: Como selecionou <strong className="text-blue-900 font-black">"Todos os Anos"</strong> no filtro superior, a Matriz de Quotas está a exibir o ano de <strong className="text-blue-900 font-black">{anoActual}</strong> por predefinição. Altere o filtro de ano acima para gerir outros períodos.
              </span>
            </div>
          )}

          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs font-bold leading-relaxed flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-amber-950">Como funciona a Matriz de Quotas de {matrixYear}?</p>
              <p className="font-medium text-[11px] mt-0.5">
                Esta tabela representa o controle consolidado anual de pagamentos por membro para o ano de <strong className="font-extrabold text-amber-955">{matrixYear}</strong>. 
                Células com <span className="text-emerald-600 font-extrabold">✓</span> indicam que o membro já pagou. 
                Células vazias indicam pendências. 
                <span className="font-extrabold"> Clique em qualquer célula</span> para alternar ou criar rapidamente um pagamento padrão de 10.000 AKZ para o ano de {matrixYear}!
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50 border border-zinc-200 rounded-lg p-3 animate-in fade-in" id="matrix-export-action-bar">
            <div className="text-xs text-zinc-500 font-bold">
              Estão listados <span className="text-zinc-950 font-extrabold">{filteredMilitantesForMatrix.length}</span> militantes sob as regras de filtro actuais.
            </div>
            <button
              onClick={handleExportMatrixCSV}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 rounded shadow-sm transition-all cursor-pointer select-none no-print"
              id="export-matrix-csv-btn"
              title="Exportar checklist anual consolidada com status de todos os meses para Excel"
            >
              <FileText className="w-4 h-4 text-yellow-300 shrink-0" />
              <span>Exportar Matriz {matrixYear} (CSV)</span>
            </button>
          </div>

          <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden" id="matrix-container">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" id="matrix-table">
                <thead>
                  <tr className="bg-zinc-950 text-white text-[10px] uppercase font-black tracking-wider border-b border-zinc-800 text-center">
                    <th className="py-3 px-3 text-left min-w-[180px]">Militante</th>
                    {MONTHS_SHORT.map((m, idx) => {
                      const monthNum = idx + 1;
                      const isHighlighted = selectedMonthFilter !== "Todos" && selectedMonthFilter === monthNum;
                      return (
                        <th 
                          key={idx} 
                          className={`py-3 px-1 border-l border-zinc-800 w-11 transition-all ${
                            isHighlighted 
                              ? "bg-red-800 text-yellow-300 font-extrabold shadow-inner" 
                              : "text-white"
                          }`}
                        >
                          {m}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs font-bold text-zinc-700">
                  {matrixMilitantes.map((m) => (
                    <tr key={m.id} className="hover:bg-zinc-50/50 transition-colors" id={`matrix-row-${m.id}`}>
                      <td className="py-2.5 px-3">
                        <div className="leading-tight">
                          <span className="font-extrabold text-zinc-900 block truncate max-w-[180px]">{m.nome}</span>
                          <span className="text-[9px] font-mono text-zinc-400 font-bold block">{m.numeroCartao} • {m.estado}</span>
                        </div>
                      </td>
                      {Array.from({ length: 12 }).map((_, monthIdx) => {
                        const monthNum = monthIdx + 1;
                        // Check if this member has paid this month in the selected year
                        const payment = payments.find(p => p.militanteId === m.id && p.mes === monthNum && p.ano === matrixYear && p.pago);
                        const isHighlighted = selectedMonthFilter !== "Todos" && selectedMonthFilter === monthNum;
                        
                        return (
                          <td 
                            key={monthIdx}
                            onClick={() => handleMatrixCellClick(m.id, monthNum)}
                            className={`py-2 px-1 border-l border-zinc-100 text-center select-none cursor-pointer hover:bg-zinc-100/80 transition-all font-mono text-[11px] ${
                              payment 
                                ? isHighlighted 
                                  ? "bg-emerald-100 text-emerald-800 font-black border-x-2 border-emerald-400" 
                                  : "bg-emerald-50/75 text-emerald-600 font-black" 
                                : isHighlighted 
                                  ? "bg-amber-50/70 text-zinc-400 font-bold border-x-2 border-amber-300"
                                  : "text-zinc-300 hover:text-red-500 font-normal"
                            }`}
                            title={payment ? `Paga em ${payment.dataPagamento} (${formatAKZ(payment.valor)})` : `Registrar quota de ${MONTHS_SHORT[monthIdx]} / ${matrixYear}`}
                            id={`cell-${m.id}-${monthNum}`}
                          >
                            {payment ? (
                              <div className="flex flex-col items-center">
                                <span>✓</span>
                                <span className="text-[7px] text-emerald-500 leading-none">pago</span>
                              </div>
                            ) : (
                              <span className="opacity-0 hover:opacity-100 font-bold text-red-600">+</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Matrix Pagination Controls */}
            <div className="bg-zinc-50 px-4 py-3.5 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500 font-bold" id="matrix-pagination">
              <span>
                Mostrando militantes <span className="text-zinc-900">{matrixPage * matrixPageSize + 1}</span> a{" "}
                <span className="text-zinc-900">{Math.min(filteredMilitantesForMatrix.length, (matrixPage + 1) * matrixPageSize)}</span> de{" "}
                <span className="text-zinc-900">{filteredMilitantesForMatrix.length}</span> (Filtrado em 12 colunas anuais de {matrixYear}).
              </span>
              
              <div className="flex items-center gap-2">
                <button
                  disabled={matrixPage === 0}
                  onClick={() => setMatrixPage(p => Math.max(0, p - 1))}
                  className="px-2.5 py-1 bg-white border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
                  id="prev-matrix-btn"
                >
                  Anterior
                </button>
                <span>Módulo {matrixPage + 1} de {totalMatrixPages}</span>
                <button
                  disabled={matrixPage === totalMatrixPages - 1}
                  onClick={() => setMatrixPage(p => Math.min(totalMatrixPages - 1, p + 1))}
                  className="px-2.5 py-1 bg-white border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
                  id="next-matrix-btn"
                >
                  Próximo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
