// Ficha detalhada do militante.
import { X, Mail, Phone, Calendar, MapPin } from "lucide-react";

import type { MilitantesVM } from "./useMilitantesView";

export function FichaMilitanteModal({ vm }: { vm: MilitantesVM }) {
  const { anoActual, handleDelete, handleOpenEditModal, isReadOnly, onAddNotification, onUpdateMilitante, podeEliminar, selectedMilitante, setSelectedMilitante } = vm;
  return (
    <>
      {/* 4. Drawer modal of militante detail */}
      {selectedMilitante && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" id="detail-drawer">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-2xl my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-zinc-950 text-white p-4 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-600" />
                <span className="text-xs font-black tracking-widest uppercase text-yellow-400">Dados do Militante</span>
              </div>
              <button 
                onClick={() => setSelectedMilitante(null)} 
                className="p-1 hover:bg-zinc-900 rounded transition-colors text-zinc-400 hover:text-white cursor-pointer"
                id="close-detail-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="p-6 space-y-5" id="detail-body">
              {/* Profile Card Summary */}
              <div className="flex items-start gap-4 pb-4 border-b border-zinc-100">
                {selectedMilitante.foto ? (
                  <img src={selectedMilitante.foto} className="w-14 h-14 rounded-full object-cover border border-red-200 shadow-inner shrink-0" referrerPolicy="no-referrer" alt="" />
                ) : (
                  <div className="w-14 h-14 bg-red-50 rounded-full border border-red-200 flex items-center justify-center text-red-600 font-black text-lg shadow-inner shrink-0">
                    {selectedMilitante.nome.charAt(0)}
                  </div>
                )}
                <div className="space-y-1">
                  <h4 className="text-base font-black text-zinc-950 leading-tight">{selectedMilitante.nome}</h4>
                  <p className="text-xs font-black font-mono text-zinc-400">{selectedMilitante.numeroCartao}</p>
                  <p className="text-xs font-extrabold text-red-700 bg-red-50/50 inline-block px-2 py-0.5 rounded border border-red-200/40">
                    {selectedMilitante.cargo || "Membro"}
                  </p>
                </div>
              </div>

              {/* Grid of attributes */}
              <div className="grid grid-cols-2 gap-4 text-xs font-bold text-zinc-700">
                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Estado do Registo</span>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    selectedMilitante.estado === "Activo"
                      ? "bg-emerald-100 text-emerald-800"
                      : selectedMilitante.estado === "Inactivo"
                      ? "bg-red-100 text-red-800"
                      : "bg-amber-100 text-amber-800"
                  }`}>
                    {selectedMilitante.estado}
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Bairro de Actuação</span>
                  <span className="flex items-center gap-1 text-zinc-900 font-bold">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                    {selectedMilitante.bairro}
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Telefone Directo</span>
                  <span className="flex items-center gap-1 text-zinc-900 font-mono font-bold">
                    <Phone className="w-3.5 h-3.5 text-zinc-400" />
                    {selectedMilitante.telefone}
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Data de Admissão</span>
                  <span className="flex items-center gap-1 text-zinc-900 font-mono font-bold">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                    {selectedMilitante.dataAdmissao}
                  </span>
                </div>

                {selectedMilitante.profissao && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Profissão</span>
                    <span className="text-zinc-900 font-bold">{selectedMilitante.profissao}</span>
                  </div>
                )}

                {selectedMilitante.anoInclusao && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Ano de Inclusão</span>
                    <span className="text-zinc-900 font-mono font-bold">{selectedMilitante.anoInclusao}</span>
                  </div>
                )}

                {selectedMilitante.dataNascimento && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Data de Nascimento</span>
                    <span className="flex items-center gap-1 text-zinc-900 font-mono font-bold">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      {selectedMilitante.dataNascimento}
                    </span>
                  </div>
                )}

                {(selectedMilitante.setor || selectedMilitante.zona) && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Setor / Zona</span>
                    <span className="text-zinc-900 font-bold">
                      {selectedMilitante.setor || "S/S"} • {selectedMilitante.zona || "S/Z"}
                    </span>
                  </div>
                )}

                {selectedMilitante.morada && (
                  <div className="space-y-1 col-span-2 border-t border-zinc-100 pt-3">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Morada Completa</span>
                    <span className="flex items-center gap-1 text-zinc-900 font-bold">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      {selectedMilitante.morada}
                    </span>
                  </div>
                )}

                {selectedMilitante.email && (
                  <div className="space-y-1 col-span-2 border-t border-zinc-50 pt-3">
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wide block">Correio Electrónico</span>
                    <span className="flex items-center gap-1 text-zinc-900 font-bold truncate">
                      <Mail className="w-3.5 h-3.5 text-zinc-400" />
                      {selectedMilitante.email}
                    </span>
                  </div>
                )}
              </div>

              {/* Voter Campaign Information (Impacto Temporário) */}
              <div className="bg-zinc-50 border border-zinc-200/60 rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wide font-extrabold">Recenseamento Eleitoral {anoActual}</span>
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                    selectedMilitante.registoEleitoral === "Registado"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : selectedMilitante.registoEleitoral === "Não Registado"
                      ? "bg-red-50 text-red-800 border border-red-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                  }`}>
                    {selectedMilitante.registoEleitoral || "Pendente"}
                  </span>
                </div>
                
                {selectedMilitante.registoEleitoral !== "Registado" && !isReadOnly && (
                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        onUpdateMilitante({
                          ...selectedMilitante,
                          registoEleitoral: "Registado"
                        });
                        setSelectedMilitante({
                          ...selectedMilitante,
                          registoEleitoral: "Registado"
                        });
                        onAddNotification?.({
                          type: "success",
                          title: "Registo Concluído",
                          message: `Registo do militante ${selectedMilitante.nome} foi validado com sucesso.`
                        });
                      }}
                      className="w-full text-center py-1.5 bg-red-600 hover:bg-red-700 text-white font-black rounded text-[10px] uppercase cursor-pointer"
                    >
                      Validar Recenseamento
                    </button>
                  </div>
                )}
              </div>

              {/* Actions Footer inside detail modal */}
              <div className="pt-4 border-t border-zinc-100 flex items-center gap-2 justify-end">
                <button
                  onClick={() => {
                    handleOpenEditModal(selectedMilitante);
                    setSelectedMilitante(null);
                  }}
                  className="px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-xs font-black cursor-pointer transition-colors"
                  id="detail-edit-shortcut"
                >
                  Editar Registo
                </button>
                {podeEliminar && <button
                  onClick={() => handleDelete(selectedMilitante.id)}
                  className="px-3.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-xs font-black cursor-pointer transition-colors"
                  id="detail-delete-shortcut"
                >
                  Eliminar
                </button>}
              </div>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
