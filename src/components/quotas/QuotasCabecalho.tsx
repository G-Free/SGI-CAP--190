// Cabeçalho, aviso de perfil e cartões de resumo financeiro.
import { PlusCircle, Printer, FileText } from "lucide-react";
import type { QuotasVM } from "./useQuotasView";

export function QuotasCabecalho({ vm }: { vm: QuotasVM }) {
  const { formatAKZ, handleExportPaymentsCSV, isReadOnly, selectedYearFilter, setIsFormOpen, stats } = vm;
  return (
    <>
      {/* 1. View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-4" id="quotas-header">
        <div>
          <h3 className="text-xl font-black text-zinc-950 uppercase tracking-wide">
            Gestão Financeira & Quotas
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            Controle de arrecadação de contribuições do partido, registo de pagamentos e análise de adimplência.
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg shadow-sm transition-all cursor-pointer select-none no-print"
            id="print-quotas-btn"
          >
            <Printer className="w-4 h-4 text-yellow-500" />
            <span>Imprimir</span>
          </button>

          <button
            onClick={handleExportPaymentsCSV}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg shadow-sm transition-all cursor-pointer select-none no-print"
            id="export-payments-csv-btn"
          >
            <FileText className="w-4 h-4 text-emerald-600" />
            <span>Exportar (CSV)</span>
          </button>

          {isReadOnly ? (
          <div 
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-400 bg-zinc-200 border border-zinc-300 rounded-lg cursor-not-allowed select-none"
            title="O seu perfil de acesso (Secretário) não possui permissões para registrar ou estornar pagamentos."
            id="register-payment-btn-disabled"
          >
            <svg className="w-4 h-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v16m4 0h2m-2 0h-5m-9 0H3m2 0h5" />
            </svg>
            <span>Acesso Bloqueado</span>
          </div>
        ) : (
          <button
            onClick={() => setIsFormOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg shadow-sm transition-all cursor-pointer select-none"
            id="open-payment-form-btn"
          >
            <PlusCircle className="w-4 h-4 text-yellow-400" />
            <span>Registar Pagamento</span>
          </button>
        )}
        </div>
      </div>

      {/* Corporate Access Banner */}
      {isReadOnly && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-3" id="financial-read-only-alert">
          <svg className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div className="space-y-0.5 text-xs text-amber-800">
            <h4 className="font-black uppercase tracking-wider">Perfil de Acesso Corporativo: Modo de Leitura Financeiro</h4>
            <p className="font-bold leading-normal text-amber-700">
              O seu perfil (<span className="text-amber-950 font-black">Secretário</span>) possui atribuições focadas na gestão cadastral nominal de militantes. O registo de quotas, conciliações bancárias e estornos são competências delegadas exclusivamente ao <span className="text-amber-950 font-black">Tesoureiro</span> e à <span className="text-amber-950 font-black">Administração Geral</span>.
            </p>
          </div>
        </div>
      )}

      {/* 2. Top Finance Quick Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" id="quotas-quick-stats">
        <div className="bg-gradient-to-br from-blue-700 to-blue-900 rounded-lg p-4 shadow-sm text-white border border-blue-600">
          <span className="text-[10px] font-black tracking-wider text-blue-200 block uppercase">
            Valor Total Arrecadado
          </span>
          <span className="text-2xl md:text-3xl font-black tracking-tight mt-1.5 block">
            {formatAKZ(stats.totalCollected)}
          </span>
          <p className="text-[10px] text-blue-100 font-bold mt-2">
            {selectedYearFilter === "Todos" ? "Acumulado de todos os anos" : `Acumulado no ano fiscal de ${selectedYearFilter}`}
          </p>
        </div>

        <div className="bg-gradient-to-br from-purple-700 to-purple-900 rounded-lg p-4 shadow-sm text-white border border-purple-600">
          <span className="text-[10px] font-black tracking-wider text-purple-200 block uppercase">
            Número de Quotas Pagas
          </span>
          <span className="text-3xl font-black tracking-tight mt-1.5 block">
            {stats.totalCount} <span className="text-sm font-bold text-purple-200">mensalidades</span>
          </span>
          <p className="text-[10px] text-purple-100 font-bold mt-2">
            Transações processadas com sucesso
          </p>
        </div>

        <div className="bg-gradient-to-br from-amber-600 to-amber-800 rounded-lg p-4 shadow-sm text-white border border-amber-500">
          <span className="text-[10px] font-black tracking-wider text-amber-200 block uppercase">
            Valor Médio por Quota
          </span>
          <span className="text-2xl md:text-3xl font-black tracking-tight mt-1.5 block">
            {formatAKZ(stats.avgValue)}
          </span>
          <p className="text-[10px] text-amber-100 font-bold mt-2">
            Contribuição média individual por mês
          </p>
        </div>
      </div>

    </>
  );
}
