// Separadores (Histórico / Matriz / Distribuição) e filtros partilhados.
import { Search, Filter, CreditCard, TrendingUp, Grid, AlertTriangle } from "lucide-react";
import { MONTHS_FULL } from "./comum";
import type { QuotasVM } from "./useQuotasView";

export function QuotasFiltros({ vm }: { vm: QuotasVM }) {
  const { anoActual, anosDisponiveis, onlyPendingCurrentMonth, quotaSubTab, searchTerm, sectorFilter, selectedMonthFilter, selectedYearFilter, setCurrentPage, setMatrixPage, setOnlyPendingCurrentMonth, setQuotaSubTab, setSearchTerm, setSectorFilter, setSelectedMonthFilter, setSelectedYearFilter, setZoneFilter, uniqueSectors, uniqueZones, zoneFilter } = vm;
  return (
    <>
      {/* 3. Sub-navigation within Quotas: List of Payments OR Interactive Matrix OR Monthly Distribution */}
      <div className="flex border-b border-zinc-200 no-print" id="quotas-subtabs">
        <button
          onClick={() => setQuotaSubTab("LIST")}
          className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 transition-all cursor-pointer ${
            quotaSubTab === "LIST"
              ? "border-red-600 text-red-600 bg-red-50/10"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
          id="subtab-list-btn"
        >
          <CreditCard className="w-4 h-4" />
          <span>Histórico de Pagamentos</span>
        </button>
        <button
          onClick={() => setQuotaSubTab("MATRIX")}
          className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 transition-all cursor-pointer ${
            quotaSubTab === "MATRIX"
              ? "border-red-600 text-red-600 bg-red-50/10"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
          id="subtab-matrix-btn"
        >
          <Grid className="w-4 h-4" />
          <span>Matriz de Quotas (Checklist)</span>
        </button>
        <button
          onClick={() => setQuotaSubTab("DISTRIBUICAO")}
          className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border-b-2 transition-all cursor-pointer ${
            quotaSubTab === "DISTRIBUICAO"
              ? "border-red-600 text-red-600 bg-red-50/10"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
          id="subtab-distribuicao-btn"
        >
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          <span>Distribuição de Receitas</span>
        </button>
      </div>

      {/* Shared Filters Panel (Applies to both LIST and MATRIX tabs) */}
      {quotaSubTab !== "DISTRIBUICAO" && (
      <div className="bg-white rounded-lg border border-zinc-200 p-4 shadow-sm space-y-3 mt-4" id="quotas-shared-search-filters">
        <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
          {/* Search Input */}
          <div className="relative w-full lg:w-80" id="quota-search-box">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Buscar por nome, setor ou zona..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
                setMatrixPage(0);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50"
              id="quota-search-input"
            />
          </div>

          {/* Month and Year Filters */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-end" id="quota-month-year-filters">
            {/* Month Filter */}
            <div className="flex items-center gap-1.5" id="quota-month-filter">
              <span className="text-xs font-bold text-zinc-500 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5 text-zinc-400" />
                Mês:
              </span>
              <select
                value={selectedMonthFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonthFilter(val === "Todos" ? "Todos" : parseInt(val, 10));
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 border border-zinc-200 cursor-pointer"
                id="quota-month-select"
              >
                <option value="Todos">Todos os Meses</option>
                {MONTHS_FULL.map((name, idx) => (
                  <option key={idx} value={idx + 1}>{name}</option>
                ))}
              </select>
            </div>

            {/* Year Filter */}
            <div className="flex items-center gap-1.5" id="quota-year-filter">
              <span className="text-xs font-bold text-zinc-500">Ano:</span>
              <select
                value={selectedYearFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedYearFilter(val === "Todos" ? "Todos" : parseInt(val, 10));
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 border border-zinc-200 cursor-pointer font-mono"
                id="quota-year-select"
              >
                <option value="Todos">Todos os Anos</option>
                {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Sector and Zone Filters Row */}
        <div className="pt-3 border-t border-zinc-100 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs font-bold" id="quota-setor-zona-filters">
          <div className="flex flex-wrap gap-4 items-center">
            <span className="text-[10px] uppercase font-extrabold text-zinc-400 tracking-wider">Filtrar por Área:</span>
            
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 font-bold">Setor:</span>
              <select
                value={sectorFilter}
                onChange={(e) => { setSectorFilter(e.target.value); setCurrentPage(1); setMatrixPage(0); }}
                className="px-2.5 py-1 text-xs border border-zinc-300 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                id="quota-sector-select"
              >
                {uniqueSectors.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 font-bold">Zona:</span>
              <select
                value={zoneFilter}
                onChange={(e) => { setZoneFilter(e.target.value); setCurrentPage(1); setMatrixPage(0); }}
                className="px-2.5 py-1 text-xs border border-zinc-300 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                id="quota-zone-select"
              >
                {uniqueZones.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick filter for current month's pending quotas */}
          <div className="flex items-center">
            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyPendingCurrentMonth}
                onChange={(e) => {
                  setOnlyPendingCurrentMonth(e.target.checked);
                  setCurrentPage(1);
                  setMatrixPage(0);
                  if (e.target.checked && quotaSubTab === "LIST") {
                    setQuotaSubTab("MATRIX");
                  }
                }}
                className="sr-only peer"
                id="quota-pending-current-month-checkbox"
              />
              <div className="w-8 h-4 bg-zinc-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-red-600"></div>
              <span className="ml-2 text-xs font-black text-red-700 uppercase tracking-tight flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 animate-bounce" />
                Apenas Não Regularizados ({MONTHS_FULL[new Date().getMonth()]} {anoActual})
              </span>
            </label>
          </div>
        </div>
      </div>
      )}

    </>
  );
}
