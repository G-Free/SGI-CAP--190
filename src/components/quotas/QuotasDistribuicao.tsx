// Distribuição mensal de receitas: regras de partilha e balanço por mês.
import { Check, TrendingUp, FileText, AlertTriangle } from "lucide-react";
import { MONTHS_FULL } from "./comum";
import type { QuotasVM } from "./useQuotasView";

export function QuotasDistribuicao({ vm }: { vm: QuotasVM }) {
  const { anoActual, anosDisponiveis, approvals, beneficiarios, cardReportMonth, cardReportYear, formatAKZ, payments, podeEditarBeneficiarios, quotaSubTab, saveBeneficiarios, selectedYearFilter, setCardReportMonth, setCardReportYear, setReportEmissionDate, setSelectedReportMonth, setSelectedReportYear, setSelectedYearFilter } = vm;
  return (
    <>
      {/* 5.5. Sub-tab Content: Monthly Share Distribution */}
      {quotaSubTab === "DISTRIBUICAO" && (
        <div className="space-y-6" id="quotas-distribution-content">
          {/* Top Info Banner */}
          <div className="bg-gradient-to-r from-red-800 to-zinc-900 text-white rounded-lg p-4 shadow-sm border border-red-700">
            <h4 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-yellow-300" />
              Processamento Automatizado de Partilha de Quotas
            </h4>
            <p className="text-xs text-red-100 font-medium leading-relaxed mt-1">
              O sistema calcula mensalmente o total de quotas pagas e distribui de forma automática entre os beneficiários partidários configurados, conforme as percentagens oficiais das regras de negócio. Todos os relatórios gerados necessitam de homologação com assinaturas para obter validade regulamentar.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Rules and Configuration Panel */}
            <div className="lg:col-span-1 bg-white rounded-lg border border-zinc-200 p-4 shadow-sm space-y-4">
              <div 
                className="border-b border-zinc-200 pb-2 cursor-pointer hover:bg-zinc-50 p-1.5 rounded-lg transition-all"
                onClick={() => {
                  setSelectedReportMonth(cardReportMonth);
                  setSelectedReportYear(cardReportYear);
                  setReportEmissionDate(new Date().toISOString().split("T")[0]);
                }}
                title="Clique para Visualizar o Relatório de Partilha"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-zinc-900 uppercase tracking-wider block">
                    Regras de Partilha (%)
                  </span>
                  <span className="text-[9px] text-red-600 font-bold uppercase underline">
                    Visualizar Relatório
                  </span>
                </div>
                <span className="text-[10px] text-zinc-400 font-bold block mt-0.5">
                  Percentagens de destino por quota. Clique aqui para abrir o relatório.
                </span>
              </div>

              {/* List of Beneficiaries - read-only to satisfy requirement */}
              <div className="space-y-3">
                {beneficiarios.filter(b => b.percentagem > 0).map((b) => {
                  return (
                    <div key={b.id} className="flex items-center justify-between gap-2 bg-zinc-50 p-2.5 rounded border border-zinc-200">
                      <div className="leading-tight flex-1">
                        <span className="text-xs font-bold text-zinc-800 block">{b.nome}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative w-16">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled
                            value={b.percentagem}
                            className="w-full text-right pr-4 py-1 text-xs font-bold border border-zinc-200 rounded font-mono bg-zinc-100 text-zinc-500 cursor-not-allowed"
                          />
                          <span className="absolute right-1 top-1.5 text-[9px] text-zinc-400 font-bold">%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

                {/* O formulário manual de adição de destinatários está inativo para preservar a estabilidade das regras de partilha estatutárias */}

              {/* Percentages Summary and Warning Block with Presets & Auto-Balance */}
              {(() => {
                const totalPercent = beneficiarios.reduce((sum, b) => sum + b.percentagem, 0);
                const saldoPercent = Math.max(0, 100 - totalPercent);

                const handleAutoBalance = () => {
                  if (beneficiarios.length === 0) return;
                  if (totalPercent === 100) return;

                  if (totalPercent === 0) {
                    const count = beneficiarios.length;
                    const base = Math.floor(100 / count);
                    const remainder = 100 % count;
                    const balanced = beneficiarios.map((b, idx) => ({
                      ...b,
                      percentagem: base + (idx < remainder ? 1 : 0)
                    }));
                    saveBeneficiarios(balanced);
                    return;
                  }

                  let runningSum = 0;
                  const balanced = beneficiarios.map((b, idx) => {
                    if (idx === beneficiarios.length - 1) {
                      return {
                        ...b,
                        percentagem: 100 - runningSum
                      };
                    }
                    const newVal = Math.round((b.percentagem / totalPercent) * 100);
                    runningSum += newVal;
                    return {
                      ...b,
                      percentagem: newVal
                    };
                  });
                  saveBeneficiarios(balanced);
                };

                return (
                  <div className="pt-3 border-t border-zinc-200 space-y-3.5 text-xs font-bold">
                    {/* Preset Configurations */}
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400 font-extrabold uppercase block">
                        Modelos de Partilha (Exemplos)
                      </span>
                      <select
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "comite_partido_reserva") {
                            saveBeneficiarios([
                              { id: "comite", nome: "Comité Local (CAP-190)", percentagem: 50 },
                              { id: "partido", nome: "Partido Geral (Org. Superior)", percentagem: 30 },
                              { id: "fundo_reserva", nome: "Fundo Reserva e Apoio", percentagem: 20 },
                            ]);
                          } else if (val === "padrao") {
                            saveBeneficiarios([
                              { id: "cap190", nome: "CAP-190 (Comité Local)", percentagem: 40 },
                              { id: "distrito", nome: "Comité de Distrito (Ingombota)", percentagem: 25 },
                              { id: "provincial", nome: "Comité Provincial (Luanda)", percentagem: 15 },
                              { id: "central", nome: "Comité Central (Nacional)", percentagem: 10 },
                              { id: "solidariedade", nome: "Fundo de Solidariedade Social", percentagem: 10 },
                            ]);
                          } else if (val === "cc_cap_15_85") {
                            saveBeneficiarios([
                              { id: "cap190", nome: "CAP-190 (Comité Local)", percentagem: 85 },
                              { id: "distrito", nome: "Comité de Distrito (Ingombota)", percentagem: 0 },
                              { id: "provincial", nome: "Comité Provincial (Luanda)", percentagem: 0 },
                              { id: "central", nome: "Comité Central (Nacional)", percentagem: 15 },
                              { id: "solidariedade", nome: "Fundo de Solidariedade Social", percentagem: 0 },
                            ]);
                          } else if (val === "bipartido") {
                            saveBeneficiarios([
                              { id: "comite", nome: "Comité Local (CAP-190)", percentagem: 60 },
                              { id: "fundo_reserva", nome: "Fundo Reserva", percentagem: 40 },
                            ]);
                          }
                          e.target.value = ""; // reset index
                        }}
                        className="w-full px-2 py-1.5 text-xs border border-zinc-300 rounded focus:outline-none bg-zinc-50 font-black text-zinc-700 cursor-pointer"
                        id="preset-presets-selector"
                        disabled={!podeEditarBeneficiarios}
                        title={podeEditarBeneficiarios ? undefined : "Apenas o Administrador pode alterar o modelo de partilha."}
                      >
                        <option value="">-- Escolher Modelo Rápido 100% --</option>
                        <option value="cc_cap_15_85">Modelo Comité Central (15%) e CAP (85%)</option>
                        <option value="padrao">Padrão Estatutário (CAP 40%, Distrito 25%, Prov. 15%, Central 10%, Solid. 10%)</option>
                        <option value="comite_partido_reserva">Comitê (50%), Partido (30%), Fundo Reserva (20%)</option>
                        <option value="bipartido">Bipartido Local (Comitê 60%, Fundo Reserva 40%)</option>
                      </select>
                    </div>

                    <div className="flex justify-between items-center text-zinc-600">
                      <span>Total Configurado:</span>
                      <span className={totalPercent !== 100 ? "text-red-600 font-extrabold flex items-center gap-1 bg-red-50 px-1.5 py-0.5 rounded" : "text-emerald-700 font-extrabold flex items-center gap-1 bg-emerald-50 px-1.5 py-0.5 rounded"}>
                        {totalPercent}%
                        {totalPercent === 100 && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </div>

                    {totalPercent !== 100 && (
                      <div className="flex justify-between items-center text-zinc-600">
                        <span>Saldo Pendente:</span>
                        <span className="text-zinc-900 font-mono font-black">{100 - totalPercent}%</span>
                      </div>
                    )}

                    {totalPercent !== 100 ? (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded text-[10px] leading-relaxed space-y-1.5">
                        <div className="flex items-start gap-1">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                          <span>
                            <strong>Regra de Negócio:</strong> A soma das percentagens deve ser de <strong>exatamente 100%</strong> para obter um relatório homologável. Atualmente está em {totalPercent}%.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleAutoBalance}
                          disabled={!podeEditarBeneficiarios}
                          className="w-full py-1 px-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[9px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <Check className="w-3 h-3 text-yellow-300" />
                          <span>Auto-Equilibrar para 100%</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded text-[10px] leading-relaxed flex items-start gap-1 font-medium">
                        <Check className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                        <span>As regras de distribuição somam exatamente 100% e estão prontas para homologação!</span>
                      </div>
                    )}

                    {/* Fast Report Generator in Card */}
                    <div className="pt-3 border-t border-zinc-200 mt-2 space-y-2.5">
                      <span className="text-[10px] font-black uppercase text-zinc-500 block tracking-wider">
                        Visualizar Relatório do Mês
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9px] text-zinc-400 font-bold block uppercase mb-1">Mês</label>
                          <select
                            value={cardReportMonth}
                            onChange={(e) => setCardReportMonth(parseInt(e.target.value, 10))}
                            className="w-full px-2 py-1.5 text-xs border border-zinc-300 rounded focus:outline-none bg-white font-bold"
                          >
                            {MONTHS_FULL.map((m, i) => (
                              <option key={i} value={i + 1}>{m}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] text-zinc-400 font-bold block uppercase mb-1">Ano</label>
                          <select
                            value={cardReportYear}
                            onChange={(e) => setCardReportYear(parseInt(e.target.value, 10))}
                            className="w-full px-2 py-1.5 text-xs border border-zinc-300 rounded focus:outline-none bg-white font-mono font-bold"
                          >
                            {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
                          </select>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReportMonth(cardReportMonth);
                          setSelectedReportYear(cardReportYear);
                          setReportEmissionDate(new Date().toISOString().split("T")[0]);
                        }}
                        className={`w-full py-2 text-white rounded-lg text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                          totalPercent === 100
                            ? "bg-red-700 hover:bg-red-800 cursor-pointer"
                            : "bg-zinc-400 cursor-not-allowed opacity-60"
                        }`}
                        id="generate-card-report-btn"
                        disabled={totalPercent !== 100}
                        title={totalPercent !== 100 ? "A soma das regras deve ser de exatamente 100%." : "Gerar o Relatório Oficial"}
                      >
                        <FileText className="w-4 h-4 text-yellow-300" />
                        <span>Gerar o Relatório Oficial</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Monthly Calculation and Process Board */}
            <div className="lg:col-span-2 bg-white rounded-lg border border-zinc-200 p-4 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                <div>
                  <span className="text-xs font-black text-zinc-900 uppercase tracking-wider block">
                    Balanço Mensal de Distribuição
                  </span>
                  <span className="text-[10px] text-zinc-400 font-bold block mt-0.5">
                    Demonstração de arrecadação e destinação de receitas para o ano selecionado.
                  </span>
                </div>

                {/* Year Select specifically for Distribution */}
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase font-extrabold text-zinc-400">Ano Fiscal:</span>
                  <select
                    value={selectedYearFilter === "Todos" ? anoActual : selectedYearFilter}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setSelectedYearFilter(val);
                    }}
                    className="px-2 py-1 text-xs border border-zinc-300 rounded font-bold font-mono bg-zinc-50 hover:bg-zinc-100 cursor-pointer text-zinc-700"
                  >
                    {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              </div>

              {/* Monthly Shares Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-bold text-zinc-700">
                  <thead>
                    <tr className="bg-zinc-950 text-white text-[10px] uppercase font-black tracking-wider border-b border-zinc-800">
                      <th className="py-2.5 px-3">Mês</th>
                      <th className="py-2.5 px-3 text-right">Total Arrecadado</th>
                      <th className="py-2.5 px-3 text-right">Total Distribuído</th>
                      <th className="py-2.5 px-3 text-right">Saldo CAP</th>
                      <th className="py-2.5 px-3 text-center">Homologação</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-semibold text-zinc-700">
                    {Array.from({ length: 12 }).map((_, idx) => {
                      const monthNum = idx + 1;
                      const yearNum = selectedYearFilter === "Todos" ? anoActual : selectedYearFilter;
                      
                      // Calculate values
                      const collected = payments
                        .filter(p => p.pago && p.mes === monthNum && p.ano === yearNum)
                        .reduce((sum, p) => sum + p.valor, 0);

                      const totalPercent = beneficiarios.reduce((sum, b) => sum + b.percentagem, 0);
                      const distributed = Math.round(collected * (totalPercent / 100));
                      const saldo = collected - distributed;

                      // Approval status
                      const approvalKey = `${monthNum}-${yearNum}`;
                      const appState = approvals[approvalKey] || {};
                      
                      // Fluxo de homologação: elaborado (Tesoureiro) → autorizado (Coordenador) → submetido
                      let signedCount = 0;
                      if (appState.elaborado?.assinado) signedCount++;
                      if (appState.autorizado?.assinado) signedCount++;

                      let statusBadge = (
                        <span className="inline-block px-2 py-0.5 rounded text-[9px] font-black bg-zinc-100 text-zinc-400 border border-zinc-200 uppercase">
                          PENDENTE (0/2)
                        </span>
                      );
                      if (appState.submetido) {
                        statusBadge = (
                          <span className="inline-block px-2 py-0.5 rounded text-[9px] font-black bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                            ✓ SUBMETIDO
                          </span>
                        );
                      } else if (signedCount === 2) {
                        statusBadge = (
                          <span className="inline-block px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                            ✓ HOMOLOGADO
                          </span>
                        );
                      } else if (signedCount > 0) {
                        statusBadge = (
                          <span className="inline-block px-2 py-0.5 rounded text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                            PROCESSANDO ({signedCount}/2)
                          </span>
                        );
                      }

                      return (
                        <tr key={monthNum} className="hover:bg-zinc-50/50 transition-all">
                          <td className="py-3 px-3">
                            <span className="font-extrabold text-zinc-900 block uppercase text-[11px] tracking-tight">
                              {MONTHS_FULL[idx]}
                            </span>
                            <span className="text-[9px] text-zinc-400 block font-mono">Competência {monthNum}/{yearNum}</span>
                          </td>
                          
                          <td className="py-3 px-3 text-right font-mono font-black text-zinc-900">
                            {formatAKZ(collected)}
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-emerald-600 font-extrabold">
                            {formatAKZ(distributed)}
                          </td>

                          <td className="py-3 px-3 text-right font-mono text-blue-600 font-extrabold">
                            {formatAKZ(Math.max(0, saldo))}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {statusBadge}
                          </td>

                           <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedReportMonth(monthNum);
                                setSelectedReportYear(yearNum);
                                setReportEmissionDate(new Date().toISOString().split("T")[0]);
                              }}
                              disabled={totalPercent !== 100}
                              className={`px-2.5 py-1 text-[10px] font-black uppercase rounded text-white shadow-xs transition-all flex items-center gap-1.5 ml-auto ${
                                totalPercent === 100
                                  ? "bg-red-700 hover:bg-red-800 cursor-pointer"
                                  : "bg-zinc-400 cursor-not-allowed opacity-50"
                              }`}
                              id={`generate-report-btn-${monthNum}`}
                              title={totalPercent !== 100 ? "A soma das regras de partilha deve ser de exatamente 100% para visualizar relatórios." : "Visualizar Relatório de Partilha"}
                            >
                              <FileText className="w-3.5 h-3.5 text-yellow-300" />
                              <span>Visualizar</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
