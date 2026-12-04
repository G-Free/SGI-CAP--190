// Lista paginada de militantes com acções.
import { Edit, Trash2, AlertTriangle, ChevronLeft, ChevronRight, Eye, Mail } from "lucide-react";
import type { MilitantesVM } from "./useMilitantesView";

export function MilitantesTabela({ vm }: { vm: MilitantesVM }) {
  const { campanhaEleitoralActiva, currentPage, filteredMilitants, formatAKZ, getOverdueMonths, handleDelete, handleOpenEditModal, isReadOnly, itemsPerPage, onAddNotification, onUpdateMilitante, paginatedMilitants, podeEliminar, setCurrentPage, setEmailBody, setEmailSubject, setIsEmailModalOpen, setSelectedEmailRecipient, setSelectedMilitante, totalPages } = vm;
  return (
    <>
      {/* 3. Militantes List Table */}
      <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden" id="militantes-table-container">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="militantes-table">
            <thead>
              <tr className="bg-zinc-950 text-white text-[10px] uppercase font-black tracking-wider border-b border-zinc-800">
                <th className="py-3 px-4 w-28">Nº Cartão</th>
                <th className="py-3 px-4">Nome Completo</th>
                <th className="py-3 px-4 w-24">Sexo</th>
                <th className="py-3 px-4">Cargo</th>
                {campanhaEleitoralActiva && (
                  <th className="py-3 px-4 w-44 text-red-400 font-extrabold">Registo Eleitoral</th>
                )}
                <th className="py-3 px-4">Bairro</th>
                <th className="py-3 px-4 w-28">Estado</th>
                <th className="py-3 px-4 w-32">Admissão</th>
                <th className="py-3 px-4 w-28 text-center">Acções</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs font-semibold text-zinc-700">
              {paginatedMilitants.length === 0 ? (
                <tr>
                  <td colSpan={campanhaEleitoralActiva ? 9 : 8} className="py-10 text-center font-bold text-zinc-400">
                    <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2 animate-bounce" />
                    Nenhum militante encontrado para os critérios de busca.
                  </td>
                </tr>
              ) : (
                paginatedMilitants.map((m) => {
                  const overdueCount = getOverdueMonths(m);
                  return (
                    <tr 
                      key={m.id} 
                      className="hover:bg-zinc-50/50 transition-colors"
                      id={`row-${m.id}`}
                    >
                      <td className="py-3 px-4 font-mono font-black text-zinc-900">
                        {m.numeroCartao}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {/* Photo or Initials */}
                          {m.foto ? (
                            <img src={m.foto} className="w-8 h-8 rounded-full object-cover border border-zinc-200 shadow-xs shrink-0" referrerPolicy="no-referrer" alt="" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-red-50 border border-red-100 text-red-700 font-extrabold flex items-center justify-center text-[11px] uppercase shadow-inner shrink-0">
                              {m.nome.substring(0, 2)}
                            </div>
                          )}
                          <div className="space-y-0.5">
                            <div className="font-extrabold text-zinc-900">{m.nome}</div>
                            {m.estado === "Activo" && overdueCount > 0 && (
                              <div className="flex items-center gap-1.5">
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                                  overdueCount > 3 
                                    ? "bg-red-100 text-red-800 border border-red-200 animate-pulse" 
                                    : "bg-amber-100 text-amber-800 border border-amber-200"
                                }`}>
                                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                  <span>{overdueCount} {overdueCount === 1 ? "mês" : "meses"} em atraso</span>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          (m.genero || "Masculino") === "Feminino"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}>
                          {m.genero || "Masculino"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-zinc-500 text-[11px]">
                        {m.cargo || "Membro do Partido"}
                      </td>
                      {campanhaEleitoralActiva && (
                        <td className="py-3 px-4">
                          {m.registoEleitoral === "Registado" ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <span className="w-1 h-1 rounded-full bg-emerald-500" />
                                Registado
                              </span>
                            </div>
                          ) : m.registoEleitoral === "Não Registado" ? (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-red-50 text-red-800 border border-red-200">
                                Sem Registo
                              </span>
                              {!isReadOnly && (
                                <button
                                  onClick={() => {
                                    onUpdateMilitante({
                                      ...m,
                                      registoEleitoral: "Pendente"
                                    });
                                  }}
                                  className="text-[9px] text-red-600 hover:underline font-extrabold cursor-pointer"
                                  id={`mark-pendente-btn-${m.id}`}
                                >
                                  Mudar para Pendente
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                                Pendente
                              </span>
                              {!isReadOnly && (
                                <button
                                  onClick={() => {
                                    onUpdateMilitante({
                                      ...m,
                                      registoEleitoral: "Registado"
                                    });
                                    onAddNotification?.({
                                      type: "success",
                                      title: "Registo Concluído",
                                      message: `O recenseamento do militante ${m.nome} foi validado com sucesso.`
                                    });
                                  }}
                                  className="text-[9px] text-red-600 hover:underline font-black cursor-pointer flex items-center gap-0.5 shrink-0"
                                  title="Validar recenseamento do militante"
                                  id={`validate-voter-${m.id}`}
                                >
                                  <span>Validar</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-4 font-medium text-zinc-500">
                        {m.bairro}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          m.estado === "Activo"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : m.estado === "Inactivo"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            m.estado === "Activo" ? "bg-emerald-500" : m.estado === "Inactivo" ? "bg-red-500" : "bg-amber-500"
                          }`} />
                          {m.estado}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-zinc-500 text-[11px]">
                        {m.dataAdmissao}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedMilitante(m)}
                            className="p-1 text-zinc-500 hover:text-blue-600 bg-zinc-50 hover:bg-blue-50 border border-zinc-200 rounded cursor-pointer transition-colors"
                            title="Visualizar Detalhes"
                            id={`detail-btn-${m.id}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          
                          {m.estado === "Activo" && overdueCount > 3 && (
                            <button
                              onClick={() => {
                                setSelectedEmailRecipient(m);
                                const overdueCountVal = getOverdueMonths(m);
                                setEmailSubject(`Aviso Urgente: Regularização de Quotas - ${m.nome}`);
                                setEmailBody(`Caro(a) camarada ${m.nome},

Escrevemos a presente notificação formal para informar que constam no sistema quotas partidárias pendentes em seu nome, relativas ao cartão de identificação partidária nº ${m.numeroCartao}.

O montante total acumulado em dívida é de ${formatAKZ(overdueCountVal * 10000)} (referente a ${overdueCountVal} meses em atraso).

A contribuição pontual é um dever estatutário fundamental para garantir a manutenção e o desenvolvimento das actividades políticas do nosso Comité de Acção do Partido nº 190 (CAP-190).

Pedimos que efectue o pagamento ou contacte a nossa Tesouraria com a maior brevidade possível para proceder à devida regularização fiscal partidária.

Com saudações militantes,
Comissão Executiva do CAP-190`);
                                setIsEmailModalOpen(true);
                              }}
                              className="p-1 text-zinc-500 hover:text-red-700 bg-zinc-50 hover:bg-red-50 border border-zinc-200 rounded cursor-pointer transition-colors animate-pulse"
                              title="Simular Notificação por Email"
                              id={`email-sim-btn-${m.id}`}
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {!isReadOnly && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(m)}
                                className="p-1 text-zinc-500 hover:text-yellow-600 bg-zinc-50 hover:bg-yellow-50 border border-zinc-200 rounded cursor-pointer transition-colors"
                                title="Editar Dados"
                                id={`edit-btn-${m.id}`}
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {podeEliminar && <button
                                onClick={() => handleDelete(m.id)}
                                className="p-1 text-zinc-500 hover:text-red-600 bg-zinc-50 hover:bg-red-50 border border-zinc-200 rounded cursor-pointer transition-colors"
                                title="Excluir Registo"
                                id={`delete-btn-${m.id}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredMilitants.length > 0 && (
          <div className="bg-zinc-50 px-4 py-3.5 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-500 font-bold" id="militantes-pagination">
            <div>
              Mostrando <span className="text-zinc-900">{Math.min(filteredMilitants.length, (currentPage - 1) * itemsPerPage + 1)}</span> a{" "}
              <span className="text-zinc-900">{Math.min(filteredMilitants.length, currentPage * itemsPerPage)}</span> de{" "}
              <span className="text-zinc-900">{filteredMilitants.length}</span> militantes registados.
            </div>
            
            <div className="flex items-center gap-2.5 justify-end">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-2 py-1.5 border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent transition-all cursor-pointer"
                id="prev-page-btn"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-bold">Página {currentPage} de {totalPages}</span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-2 py-1.5 border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent transition-all cursor-pointer"
                id="next-page-btn"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

    </>
  );
}
