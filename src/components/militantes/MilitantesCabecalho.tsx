// Cabeçalho, estatísticas por género, aviso de perfil e alerta de quotas em atraso.
import { AlertTriangle, UserPlus, Mail, ShieldAlert, Download, Printer, FileText } from "lucide-react";

import type { MilitantesVM } from "./useMilitantesView";

export function MilitantesCabecalho({ vm }: { vm: MilitantesVM }) {
  const { criticalOverdueCount, formatAKZ, genderStats, handleExportCSV, handleExportFilteredPDF, handleOpenAddModal, isReadOnly, setEmailBody, setEmailSubject, setIsEmailModalOpen, setSelectedEmailRecipient } = vm;
  return (
    <>
      {/* 1. View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-4" id="militantes-header">
        <div>
          <h3 className="text-xl font-black text-zinc-950 uppercase tracking-wide">
            Gestão de Militantes
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            Pesquise, adicione, edite dados e acompanhe o estado de registo dos membros do CAP-190.
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg shadow-sm transition-all cursor-pointer select-none no-print"
            id="print-militantes-btn"
          >
            <Printer className="w-4 h-4 text-yellow-500" />
            <span>Imprimir</span>
          </button>

          <button
            onClick={handleExportFilteredPDF}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg shadow-sm transition-all cursor-pointer select-none"
            id="export-militantes-pdf-btn"
          >
            <Download className="w-4 h-4 text-red-600" />
            <span>Exportar Lista (PDF)</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-300 rounded-lg shadow-sm transition-all cursor-pointer select-none"
            id="export-militantes-csv-btn"
          >
            <FileText className="w-4 h-4 text-emerald-600" />
            <span>Exportar (CSV)</span>
          </button>

          {isReadOnly ? (
            <div 
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-400 bg-zinc-200 border border-zinc-300 rounded-lg cursor-not-allowed select-none"
              title="O seu perfil de acesso (Tesoureiro) não possui permissões para criar novos militantes."
              id="add-militante-btn-disabled"
            >
              <svg className="w-4 h-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>Acesso Bloqueado</span>
            </div>
          ) : (
            <button
              onClick={handleOpenAddModal}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg shadow-sm transition-all cursor-pointer select-none"
              id="add-militante-btn"
            >
              <UserPlus className="w-4 h-4 text-yellow-400" />
              <span>Novo Militante</span>
            </button>
          )}
        </div>
      </div>

      {/* Gender Statistics Dashboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="militantes-gender-stats">
        {/* Male Statistics Card */}
        <div className="bg-white border border-zinc-200 rounded-xl p-4 shadow-sm flex items-center justify-between hover:border-zinc-300 transition-all">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              Género Masculino
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-zinc-900">{genderStats.mascTotal}</span>
              <span className="text-xs text-zinc-500 font-bold">militantes registados</span>
            </div>
            <div className="text-xs font-semibold text-zinc-600">
              Membros Devedores: <span className="font-extrabold text-red-600">{genderStats.mascComDivida}</span>
            </div>
          </div>
          <div className="text-right space-y-1">
            <span className="text-[10px] text-zinc-400 font-extrabold uppercase tracking-wider block">Total Devido (Quotas)</span>
            <span className="text-lg font-black text-red-700 font-mono">
              {formatAKZ(genderStats.mascValorDivida)}
            </span>
          </div>
        </div>

        {/* Female Statistics Card */}
        <div className="bg-white border border-zinc-200 rounded-xl p-4 shadow-sm flex items-center justify-between hover:border-zinc-300 transition-all">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Género Feminino
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-zinc-900">{genderStats.femTotal}</span>
              <span className="text-xs text-zinc-500 font-bold">militantes registadas</span>
            </div>
            <div className="text-xs font-semibold text-zinc-600">
              Membros Devedores: <span className="font-extrabold text-red-600">{genderStats.femComDivida}</span>
            </div>
          </div>
          <div className="text-right space-y-1">
            <span className="text-[10px] text-zinc-400 font-extrabold uppercase tracking-wider block">Total Devido (Quotas)</span>
            <span className="text-lg font-black text-red-700 font-mono">
              {formatAKZ(genderStats.femValorDivida)}
            </span>
          </div>
        </div>
      </div>

      {/* Corporate Access Banner */}
      {isReadOnly && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-3" id="read-only-alert-banner">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
          <div className="space-y-0.5 text-xs text-amber-800">
            <h4 className="font-black uppercase tracking-wider">Perfil de Acesso Corporativo: Modo de Leitura</h4>
            <p className="font-bold leading-normal text-amber-700">
              O seu perfil (<span className="text-amber-950 font-black">Tesoureiro</span>) foi configurado para supervisão e auditoria de fluxo de caixa. Alterações em dados cadastrais de militantes, exclusões ou novos cadastros são delegados exclusivamente à Administração e Secretaria Geral.
            </p>
          </div>
        </div>
      )}

      {/* Overdue Alerts & Email Simulator Launcher Banner */}
      {criticalOverdueCount > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" id="overdue-alerts-banner">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5 animate-pulse" />
            <div className="space-y-0.5 text-xs text-red-800">
              <h4 className="font-black uppercase tracking-wider">Militantes com Quotas Críticas em Atraso</h4>
              <p className="font-bold leading-normal text-red-700">
                Existem <span className="font-black text-red-950">{criticalOverdueCount} militantes activos</span> com quotas em atraso superior a 3 meses. Utilize o simulador para enviar notificações formais por correio electrónico.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setSelectedEmailRecipient("all");
              setEmailSubject("Aviso Geral: Regularização de Quotas Partidárias em Atraso");
              setEmailBody(`Estimados camaradas,

Escrevemos a presente notificação formal para informar que se encontram valores pendentes referentes às quotas partidárias mensais por um período superior a 3 meses.

A contribuição pontual é um dever fundamental para assegurar a sustentabilidade das actividades do Comité de Acção do Partido nº 190.

Solicitamos que visitem a Tesouraria com brevidade para regularizar a vossa situação cadastral de quotas.

Com saudações militantes,
Comissão Executiva do CAP-190`);
              setIsEmailModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-black text-white bg-red-700 hover:bg-red-800 rounded shadow-sm shrink-0 self-start sm:self-center cursor-pointer transition-colors"
            id="launch-email-simulator-btn"
          >
            <Mail className="w-3.5 h-3.5 text-yellow-400" />
            <span>Simular Email de Cobrança</span>
          </button>
        </div>
      )}

    </>
  );
}
