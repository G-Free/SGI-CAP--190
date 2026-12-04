// Formulário de registo/edição de militante (com consentimento e fotografia).
import { Plus, Trash2, X, Check } from "lucide-react";
import { MilitanteEstado } from "../../types";
import type { MilitantesVM } from "./useMilitantesView";

export function FormularioMilitanteModal({ vm }: { vm: MilitantesVM }) {
  const { aGravar, carregarFoto, editingMilitante, formAnoInclusao, formBairro, formCargo, formConsentimento, formDataAdmissao, formDataNascimento, formEmail, formErros, formEstado, formFoto, formGenero, formMorada, formNome, formNumeroCartao, formProfissao, formRegistoEleitoral, formSetor, formTelefone, formZona, fotoErro, handleSaveMilitante, isModalOpen, setFormAnoInclusao, setFormBairro, setFormCargo, setFormConsentimento, setFormDataAdmissao, setFormDataNascimento, setFormEmail, setFormEstado, setFormFoto, setFormGenero, setFormMorada, setFormNome, setFormNumeroCartao, setFormProfissao, setFormRegistoEleitoral, setFormSetor, setFormTelefone, setFormZona, setIsModalOpen } = vm;
  return (
    <>
      {/* 5. Add / Edit Form Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" id="form-modal">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-3xl my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-zinc-950 text-white p-4 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-widest uppercase text-yellow-400">
                  {editingMilitante ? "Editar Militante" : "Cadastrar Novo Militante"}
                </span>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="p-1 hover:bg-zinc-900 rounded transition-colors text-zinc-400 hover:text-white cursor-pointer"
                id="close-form-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveMilitante} className="p-6 space-y-4 text-xs" id="militante-form">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Foto do Militante (Upload / Drag and Drop) */}
                <div className="space-y-2 sm:col-span-2 flex flex-col items-center justify-center pb-2 border-b border-zinc-100" id="photo-upload-container">
                  <span className="font-extrabold text-zinc-700 block text-center uppercase tracking-wider text-[10px]">Foto de Perfil do Militante</span>
                  <div className="flex items-center gap-4">
                    {/* circular preview */}
                    <div 
                      className="relative group w-20 h-20 rounded-full bg-zinc-50 border-2 border-dashed border-zinc-300 hover:border-red-600 flex items-center justify-center overflow-hidden transition-all shadow-inner"
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void carregarFoto(e.dataTransfer.files?.[0]);
                      }}
                    >
                      {formFoto ? (
                        <>
                          <img src={formFoto} className="w-full h-full object-cover" referrerPolicy="no-referrer" alt="Foto Militante" />
                          <button
                            type="button"
                            onClick={() => setFormFoto("")}
                            className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white font-black text-[9px] uppercase transition-opacity cursor-pointer"
                            title="Remover Foto"
                          >
                            <X className="w-4 h-4 text-white" />
                          </button>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full hover:bg-zinc-100/50 transition-colors">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              void carregarFoto(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                          <Plus className="w-5 h-5 text-zinc-400 group-hover:text-red-600 transition-colors" />
                          <span className="text-[8px] font-bold text-zinc-400 mt-1 uppercase">Upload</span>
                        </label>
                      )}
                    </div>
                    
                    <div className="space-y-1 text-left">
                      <p className="text-[10px] font-bold text-zinc-500 leading-normal">
                        Arraste ou clique no círculo para carregar a foto do camarada.
                      </p>
                      <p className="text-[9px] font-medium text-zinc-400 leading-tight">
                        Formatos suportados: PNG, JPG ou WEBP (máx. 8 MB). A foto é reduzida para 256 px antes de ser guardada.
                      </p>
                      {fotoErro && <p className="text-[9px] font-black text-red-600">{fotoErro}</p>}
                      {formFoto && (
                        <button
                          type="button"
                          onClick={() => setFormFoto("")}
                          className="text-[9px] font-black text-red-600 hover:text-red-800 uppercase tracking-wider flex items-center gap-1 cursor-pointer mt-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remover Foto</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Nome Completo */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="font-extrabold text-zinc-700 block">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    value={formNome}
                    onChange={(e) => setFormNome(e.target.value)}
                    placeholder="Ex: Manuel Francisco Chipenda"
                    className="w-full px-3 py-2 font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-nome"
                  />
                </div>

                {/* Número do Cartão */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Nº Cartão do Partido *</label>
                  <input
                    type="text"
                    required
                    value={formNumeroCartao}
                    onChange={(e) => setFormNumeroCartao(e.target.value)}
                    placeholder="Ex: CAP190-0351"
                    className="w-full px-3 py-2 font-mono font-black border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-card"
                  />
                </div>

                {/* Estado */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Estado de Registo *</label>
                  <select
                    value={formEstado}
                    onChange={(e) => setFormEstado(e.target.value as MilitanteEstado)}
                    className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="form-select-estado"
                  >
                    <option value="Activo">Activo</option>
                    <option value="Inactivo">Inactivo</option>
                    <option value="Suspenso">Suspenso</option>
                  </select>
                </div>

                {/* Telefone */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Número de Telefone *</label>
                  <input
                    type="text"
                    required
                    value={formTelefone}
                    onChange={(e) => setFormTelefone(e.target.value)}
                    placeholder="Ex: 923 456 789"
                    className="w-full px-3 py-2 font-mono font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-phone"
                  />
                </div>

                {/* Correio Electrónico */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Email (Opcional)</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="Ex: militante@email.com"
                    className="w-full px-3 py-2 font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-email"
                  />
                </div>

                {/* Bairro */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Bairro de Actuação</label>
                  <input
                    type="text"
                    value={formBairro}
                    onChange={(e) => setFormBairro(e.target.value)}
                    className="w-full px-3 py-2 font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-bairro"
                  />
                </div>

                {/* Data Admissão */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Data de Admissão *</label>
                  <input
                    type="date"
                    required
                    value={formDataAdmissao}
                    onChange={(e) => setFormDataAdmissao(e.target.value)}
                    className="w-full px-3 py-2 font-mono font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="form-input-date"
                  />
                </div>

                {/* Cargo */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="font-extrabold text-zinc-700 block">Cargo / Função no Comité</label>
                  <select
                    value={formCargo}
                    onChange={(e) => setFormCargo(e.target.value)}
                    className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer text-zinc-800"
                    id="form-select-cargo"
                  >
                    <option value="Primeiro (a) Secretário">Primeiro (a) Secretário</option>
                    <option value="Segundo Secretário">Segundo Secretário</option>
                    <option value="Secretário / Organização e Mobilização">Secretário / Organização e Mobilização</option>
                    <option value="Secretário P/ Questões Políticas e Eleitorais">Secretário P/ Questões Políticas e Eleitorais</option>
                    <option value="Secretário P/ Questões da Comunidade">Secretário P/ Questões da Comunidade</option>
                    <option value="Secretário P/ Informação e Propaganda">Secretário P/ Informação e Propaganda</option>
                    <option value="Secretário P/ Formação de Militantes e Educação Patriótica">Secretário P/ Formação de Militantes e Educação Patriótica</option>
                    <option value="Comissão de Auditoria, Ética e Disciplina">Comissão de Auditoria, Ética e Disciplina</option>
                    <option value="Tesoureiro">Tesoureiro</option>
                    <option value="Coordenadora da Secção da OMA">Coordenadora da Secção da OMA</option>
                    <option value="Coordenador (a) do Núcleo da JMPLA">Coordenador (a) do Núcleo da JMPLA</option>
                    <option value="Membros de direcção (suplentes)">Membros de direcção (suplentes)</option>
                    <option value="Militantes">Militantes</option>
                    <option value="Membro do Partido">Membro do Partido</option>
                  </select>
                </div>

                {/* Registo Eleitoral (Voter Status) */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Situação de Recenseamento</label>
                  <select
                    value={formRegistoEleitoral}
                    onChange={(e) => {
                      const val = e.target.value as "Registado" | "Não Registado" | "Pendente";
                      setFormRegistoEleitoral(val);
                    }}
                    className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer text-zinc-800"
                    id="form-select-registo-eleitoral"
                  >
                    <option value="Registado">✓ Registado / Recenseado</option>
                    <option value="Pendente">⚠ Recenseamento Pendente</option>
                    <option value="Não Registado">✗ Não Registado</option>
                  </select>
                </div>

                {/* Profissão */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Profissão</label>
                  <input
                    type="text"
                    value={formProfissao}
                    onChange={(e) => setFormProfissao(e.target.value)}
                    placeholder="Ex: Professor, Enfermeiro, etc."
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-profissao"
                  />
                </div>

                {/* Ano de Inclusão */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Ano de Inclusão</label>
                  <input
                    type="number"
                    value={formAnoInclusao}
                    onChange={(e) => setFormAnoInclusao(Number(e.target.value))}
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs font-mono"
                    id="form-input-anoinclusao"
                  />
                </div>

                {/* Data de Nascimento */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Data de Nascimento</label>
                  <input
                    type="date"
                    value={formDataNascimento}
                    onChange={(e) => setFormDataNascimento(e.target.value)}
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs font-mono cursor-pointer"
                    id="form-input-datanascimento"
                  />
                </div>

                {/* Setor */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Setor</label>
                  <input
                    type="text"
                    value={formSetor}
                    onChange={(e) => setFormSetor(e.target.value)}
                    placeholder="Ex: Setor A"
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-setor"
                  />
                </div>

                {/* Zona */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Zona</label>
                  <input
                    type="text"
                    value={formZona}
                    onChange={(e) => setFormZona(e.target.value)}
                    placeholder="Ex: Zona Norte"
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-zona"
                  />
                </div>

                {/* Morada Completa */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="font-extrabold text-zinc-700 block">Morada Completa</label>
                  <input
                    type="text"
                    value={formMorada}
                    onChange={(e) => setFormMorada(e.target.value)}
                    placeholder="Ex: Rua Direita da Samba, Casa nº 15"
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                    id="form-input-morada"
                  />
                </div>

                {/* Género */}
                <div className="space-y-1.5">
                  <label className="font-extrabold text-zinc-700 block">Género</label>
                  <select
                    value={formGenero}
                    onChange={(e) => setFormGenero(e.target.value)}
                    className="w-full px-3 py-2 font-semibold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                    id="form-input-genero"
                  >
                    <option value="Masculino">Masculino</option>
                    <option value="Feminino">Feminino (OMA)</option>
                  </select>
                </div>

              </div>

              {/* Consentimento (Lei n.º 22/11) */}
              {!editingMilitante && (
                <label className="flex items-start gap-2 p-3 rounded-lg border border-zinc-200 bg-zinc-50 cursor-pointer" id="consentimento-field">
                  <input
                    type="checkbox"
                    checked={formConsentimento}
                    onChange={(e) => setFormConsentimento(e.target.checked)}
                    className="mt-0.5 accent-red-700"
                  />
                  <span className="text-[11px] font-bold text-zinc-700 leading-snug">
                    Confirmo que o militante foi informado e deu consentimento para o tratamento dos seus dados pessoais
                    pelo CAP-190, nos termos da Lei n.º 22/11 (Protecção de Dados Pessoais). *
                  </span>
                </label>
              )}

              {formErros.length > 0 && (
                <ul className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[11px] font-bold list-disc pl-6 space-y-0.5" role="alert" id="form-errors">
                  {formErros.map(err => <li key={err}>{err}</li>)}
                </ul>
              )}

              {/* Form Actions */}
              <div className="pt-4 border-t border-zinc-100 flex items-center justify-end gap-2" id="form-actions">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg font-black transition-colors cursor-pointer"
                  id="cancel-form-btn"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={aGravar}
                  className="px-5 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg font-black shadow-sm transition-colors cursor-pointer flex items-center gap-1"
                  id="save-militante-submit"
                >
                  <Check className="w-4 h-4 text-yellow-400" />
                  <span>{aGravar ? "A gravar…" : "Salvar Registo"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
}
