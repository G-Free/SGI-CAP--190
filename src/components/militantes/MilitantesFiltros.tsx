// Pesquisa, filtros avançados e exportações.
import { Search, Filter } from "lucide-react";
import type { MilitantesVM } from "./useMilitantesView";

export function MilitantesFiltros({ vm }: { vm: MilitantesVM }) {
  const { admissionYearFilter, anoActual, bairroFilter, campanhaEleitoralActiva, cargoFilter, electoralFilter, handleSearchChange, handleStatusFilterChange, regularityFilter, searchTerm, sectorFilter, setAdmissionYearFilter, setBairroFilter, setCargoFilter, setCurrentPage, setElectoralFilter, setRegularityFilter, setSectorFilter, setZoneFilter, statusFilter, uniqueBairros, uniqueCargos, uniqueSectors, uniqueZones, zoneFilter } = vm;
  return (
    <>
      {/* 2. Filter & Search Action Bar */}
      <div className="bg-white rounded-lg border border-zinc-200 p-4 shadow-sm space-y-4" id="militantes-action-bar">
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          {/* Search Input */}
          <div className="relative w-full md:w-80" id="search-box">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Buscar por nome, nº cartão ou data de adesão..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="w-full pl-9 pr-4 py-2 text-xs font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50"
              id="search-input"
            />
          </div>

          {/* Tab filters */}
          <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto justify-end" id="filters-box">
            <span className="text-xs font-bold text-zinc-500 flex items-center gap-1.5 mr-2">
              <Filter className="w-3.5 h-3.5" />
              Estado:
            </span>
            {(["Todos", "Activo", "Inactivo", "Suspenso"] as const).map((status) => (
              <button
                key={status}
                onClick={() => handleStatusFilterChange(status)}
                className={`px-3 py-1.5 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                  statusFilter === status
                    ? status === "Activo"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : status === "Inactivo"
                      ? "bg-red-600 text-white shadow-sm"
                      : status === "Suspenso"
                      ? "bg-amber-500 text-white shadow-sm"
                      : "bg-zinc-800 text-white shadow-sm"
                    : "bg-zinc-50 text-zinc-600 hover:bg-zinc-100 border border-zinc-200"
                }`}
                id={`filter-btn-${status.toLowerCase()}`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Advanced Filters Block */}
        <div className={`border-t border-zinc-200 pt-3.5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 ${campanhaEleitoralActiva ? "xl:grid-cols-7" : "xl:grid-cols-6"} gap-3`} id="advanced-filters">
          {/* Sector / Bairro Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Sector de Residência</label>
            <select
              value={bairroFilter}
              onChange={(e) => { setBairroFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="bairro-filter-select"
            >
              {uniqueBairros.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Setor Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Filtro por Setor</label>
            <select
              value={sectorFilter}
              onChange={(e) => { setSectorFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="sector-filter-select"
            >
              {uniqueSectors.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Zona Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Filtro por Zona</label>
            <select
              value={zoneFilter}
              onChange={(e) => { setZoneFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="zone-filter-select"
            >
              {uniqueZones.map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          </div>

          {/* Cargo Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Filtro por Cargo</label>
            <select
              value={cargoFilter}
              onChange={(e) => { setCargoFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="cargo-filter-select"
            >
              {uniqueCargos.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Admission Year Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Ano de Admissão</label>
            <select
              value={admissionYearFilter}
              onChange={(e) => { setAdmissionYearFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="admission-year-filter-select"
            >
              <option value="Todos">Todos os Anos</option>
              <option value={String(anoActual)}>{anoActual}</option>
              <option value={String(anoActual - 1)}>{anoActual - 1}</option>
              <option value="ANTES">Antes de {anoActual - 1}</option>
            </select>
          </div>

          {/* Quota Regularity Select */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider block">Regularidade das Quotas</label>
            <select
              value={regularityFilter}
              onChange={(e) => { setRegularityFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 cursor-pointer"
              id="regularity-filter-select"
            >
              <option value="Todos">Todos os Estados</option>
              <option value="Regular">Regular (Sem Dívidas)</option>
              <option value="Em Atraso">Em Atraso (1 a 3 meses)</option>
              <option value="Atraso Crítico (+3m)">Atraso Crítico (+3 meses)</option>
            </select>
          </div>

          {/* Situação Eleitoral Select (Impacto Temporário) */}
          {campanhaEleitoralActiva && (
            <div className="space-y-1 animate-in slide-in-from-top-1 duration-200">
              <label className="text-[10px] font-extrabold text-red-600 uppercase tracking-wider block flex items-center gap-1">
                <span className="w-1 h-1 rounded-full bg-red-500 animate-ping" />
                Situação Eleitoral
              </label>
              <select
                value={electoralFilter}
                onChange={(e) => { setElectoralFilter(e.target.value); setCurrentPage(1); }}
                className="w-full px-3 py-2 text-xs font-bold border border-red-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-red-50/50 text-red-800 cursor-pointer"
                id="electoral-filter-select"
              >
                <option value="Todos">Todas as Situações</option>
                <option value="Registado">✓ Registado</option>
                <option value="Pendente">⚠ Recenseamento Pendente</option>
                <option value="Não Registado">✗ Não Registado</option>
              </select>
            </div>
          )}
        </div>
      </div>

    </>
  );
}
