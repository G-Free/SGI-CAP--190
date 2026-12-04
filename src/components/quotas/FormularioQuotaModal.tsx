// Formulário de registo de quota (simples ou adiantada).
import { Check, X, User } from "lucide-react";

import { todayISO } from "../../lib/dates";
import { MONTHS_FULL, MONTHS_SHORT } from "./comum";
import type { QuotasVM } from "./useQuotasView";

export function FormularioQuotaModal({ vm }: { vm: QuotasVM }) {
  const { aGravar, formAno, formDataPagamento, formErros, formMes, formMesesQtd, formMilitanteId, formValor, formatAKZ, handleAddQuotaSubmit, isFormOpen, setFormAno, setFormDataPagamento, setFormMes, setFormMesesQtd, setFormMilitanteId, setFormValor, setIsFormOpen, sortedMilitantes } = vm;
  return (
    <>
      {/* 6. Form Modal to Record New Payment */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" id="payment-form-modal">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-zinc-950 text-white p-4 flex items-center justify-between border-b border-zinc-800">
              <span className="text-xs font-black tracking-widest uppercase text-yellow-400">
                Registar Contribuição de Quota
              </span>
              <button 
                onClick={() => setIsFormOpen(false)} 
                className="p-1 hover:bg-zinc-900 rounded transition-colors text-zinc-400 hover:text-white cursor-pointer"
                id="close-payform-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleAddQuotaSubmit} className="p-6 space-y-4 text-xs font-bold text-zinc-700" id="quota-form-fields">
              
              {/* Select Militante */}
              <div className="space-y-1.5">
                <label className="text-zinc-700 block">Selecione o Militante *</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                  <select
                    required
                    value={formMilitanteId}
                    onChange={(e) => setFormMilitanteId(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="payform-select-militante"
                  >
                    <option value="">-- Seleccionar Militante --</option>
                    {sortedMilitantes.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.nome} ({m.numeroCartao} • {m.estado})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Grid month / year */}
              <div className="grid grid-cols-2 gap-4">
                
                {/* Mês de Início */}
                <div className="space-y-1.5">
                  <label className="text-zinc-700 block">Mês de Referência (Início) *</label>
                  <select
                    value={formMes}
                    onChange={(e) => setFormMes(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="payform-select-month"
                  >
                    {MONTHS_FULL.map((name, idx) => (
                      <option key={idx} value={idx + 1}>{name}</option>
                    ))}
                  </select>
                </div>

                {/* Ano de Referência */}
                <div className="space-y-1.5">
                  <label className="text-zinc-700 block">Ano de Referência *</label>
                  <input
                    type="number"
                    required
                    value={formAno}
                    onChange={(e) => setFormAno(parseInt(e.target.value, 10))}
                    min={2000}
                    max={2100}
                    className="w-full px-3 py-2 font-mono font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="payform-input-year"
                  />
                </div>

                {/* Valor Mensal */}
                <div className="space-y-1.5">
                  <label className="text-zinc-700 block">Valor Mensal da Quota *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-[9px] font-black text-zinc-400 font-mono">AKZ</span>
                    <input
                      type="number"
                      required
                      value={formValor}
                      onChange={(e) => setFormValor(e.target.value)}
                      min={1}
                      max={10000000}
                      step={1}
                      placeholder="Ex: 10000"
                      className="w-full pl-11 pr-3 py-2 font-mono font-black border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                      id="payform-input-amount"
                    />
                  </div>
                </div>

                {/* Quantidade de Meses a Pagar */}
                <div className="space-y-1.5">
                  <label className="text-zinc-700 block">Número de Meses (Adiantar) *</label>
                  <select
                    value={formMesesQtd}
                    onChange={(e) => setFormMesesQtd(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="payform-select-months-qty"
                  >
                    <option value={1}>1 Mês (Regular)</option>
                    <option value={2}>2 Meses (Adiantado)</option>
                    <option value={3}>3 Meses (Trimestral)</option>
                    <option value={4}>4 Meses</option>
                    <option value={5}>5 Meses</option>
                    <option value={6}>6 Meses (Semestral)</option>
                    <option value={12}>12 Meses (Anual)</option>
                  </select>
                </div>

                {/* Data de Pagamento */}
                <div className="space-y-1.5 col-span-2">
                  <label className="text-zinc-700 block">Data do Pagamento *</label>
                  <input
                    type="date"
                    required
                    value={formDataPagamento}
                    max={todayISO()}
                    onChange={(e) => setFormDataPagamento(e.target.value)}
                    className="w-full px-3 py-2 font-mono font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="payform-input-paydate"
                  />
                </div>

              </div>

              {/* Automatic Bill Calculation Display */}
              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg space-y-1.5" id="auto-calc-display">
                <div className="flex justify-between items-center text-zinc-900">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Total a Pagar (Automático)</span>
                  <span className="text-sm font-black text-red-700 font-mono">
                    {formatAKZ(formMesesQtd * (parseInt(formValor, 10) || 0))}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-500 font-bold leading-relaxed border-t border-zinc-200/60 pt-1.5">
                  <span className="text-zinc-700">Meses abrangidos:</span>{" "}
                  {Array.from({ length: formMesesQtd }).map((_, i) => {
                    const currentStepMes = ((formMes - 1 + i) % 12) + 1;
                    const currentStepAno = formAno + Math.floor((formMes - 1 + i) / 12);
                    return `${MONTHS_SHORT[currentStepMes - 1]}/${currentStepAno}`;
                  }).join(", ")}
                </div>
              </div>

              {formErros.length > 0 && (
                <ul className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[11px] font-bold list-disc pl-6 space-y-0.5" role="alert" id="payform-errors">
                  {formErros.map(err => <li key={err}>{err}</li>)}
                </ul>
              )}

              {/* Footer buttons */}
              <div className="pt-4 border-t border-zinc-100 flex items-center justify-end gap-2" id="payform-actions">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg font-black cursor-pointer transition-colors"
                  id="payform-cancel"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={aGravar}
                  className="px-5 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black shadow-sm transition-colors cursor-pointer flex items-center gap-1"
                  id="payform-submit"
                >
                  <Check className="w-4 h-4 text-yellow-400" />
                  <span>{aGravar ? "A gravar…" : "Registar Pagamento"}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </>
  );
}
