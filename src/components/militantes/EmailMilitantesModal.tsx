// Simulador de envio de mensagens aos militantes.
import { X, Check, Mail } from "lucide-react";
import type { MilitantesVM } from "./useMilitantesView";

export function EmailMilitantesModal({ vm }: { vm: MilitantesVM }) {
  const { emailBody, emailSubject, formatAKZ, getOverdueMonths, isEmailModalOpen, isSendingEmail, militants, onAddNotification, selectedEmailRecipient, setEmailBody, setEmailSubject, setIsEmailModalOpen, setIsSendingEmail, setSelectedEmailRecipient } = vm;
  return (
    <>
      {/* 6. Email Simulator Modal */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto" id="email-simulator-modal">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-2xl w-full max-w-lg my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-zinc-950 text-white p-4 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-yellow-400 shrink-0" />
                <span className="text-xs font-black tracking-widest uppercase text-yellow-400">
                  Simulador de Envio de Notificação por Email
                </span>
              </div>
              <button 
                onClick={() => setIsEmailModalOpen(false)} 
                className="p-1 hover:bg-zinc-900 rounded transition-colors text-zinc-400 hover:text-white cursor-pointer"
                id="close-email-sim-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs font-semibold text-zinc-700">
              <p className="text-zinc-500 font-bold leading-relaxed">
                Este simulador permite estruturar e registar mensagens de cobrança para militantes com quotas em atraso superior a 3 meses. O envio gera um registo de log no histórico de notificações do CAP-190.
              </p>

              {/* Recipient Selector */}
              <div className="space-y-1.5">
                <label className="font-extrabold text-zinc-700 block">Destinatário do Email *</label>
                <select
                  value={selectedEmailRecipient === "all" ? "all" : (selectedEmailRecipient?.id || "")}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "all") {
                      setSelectedEmailRecipient("all");
                      setEmailSubject("Aviso Geral: Regularização de Quotas Partidárias em Atraso");
                      setEmailBody(`Estimados camaradas,

Escrevemos a presente notificação formal para informar que se encontram valores pendentes referentes às quotas partidárias mensais por um período superior a 3 meses.

A contribuição pontual é um dever fundamental para assegurar a sustentabilidade das actividades do Comité de Acção do Partido nº 190.

Solicitamos que visitem a Tesouraria com brevidade para regularizar a vossa situação cadastral de quotas.

Com saudações militantes,
Comissão Executiva do CAP-190`);
                    } else {
                      const found = militants.find(m => m.id === val);
                      if (found) {
                        setSelectedEmailRecipient(found);
                        const overdueCount = getOverdueMonths(found);
                        setEmailSubject(`Aviso Urgente: Regularização de Quotas - ${found.nome}`);
                        setEmailBody(`Caro(a) camarada ${found.nome},

Escrevemos a presente notificação formal para informar que constam no sistema quotas partidárias pendentes em seu nome, relativas ao cartão de identificação partidária nº ${found.numeroCartao}.

O montante total acumulado em dívida é de ${formatAKZ(overdueCount * 10000)} (referente a ${overdueCount} meses em atraso).

A contribuição pontual é um dever estatutário fundamental para garantir a manutenção e o desenvolvimento das actividades políticas do nosso Comité de Acção do Partido nº 190 (CAP-190).

Pedimos que efectue o pagamento ou contacte a nossa Tesouraria com a maior brevidade possível para proceder à devida regularização fiscal partidária.

Com saudações militantes,
Comissão Executiva do CAP-190`);
                      }
                    }
                  }}
                  className="w-full px-3 py-2 font-bold border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs cursor-pointer"
                  id="email-recipient-select"
                >
                  <option value="all">Múltiplos Destinatários (Todos em Atraso Crítico)</option>
                  {militants.filter(m => m.estado === "Activo" && getOverdueMonths(m) > 3).map(m => (
                    <option key={m.id} value={m.id}>{m.nome} ({m.numeroCartao}) - {getOverdueMonths(m)} meses em falta</option>
                  ))}
                </select>
              </div>

              {/* Email Subject */}
              <div className="space-y-1.5">
                <label className="font-extrabold text-zinc-700 block">Assunto da Mensagem *</label>
                <input
                  type="text"
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Ex: Regularização Urgente de Contribuição de Quotas"
                  className="w-full px-3 py-2 font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs"
                  id="email-subject-input"
                />
              </div>

              {/* Email Body Textarea */}
              <div className="space-y-1.5">
                <label className="font-extrabold text-zinc-700 block">Corpo do Correio Electrónico *</label>
                <textarea
                  required
                  rows={6}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  placeholder="Escreva a mensagem aqui..."
                  className="w-full px-3 py-2 font-medium border border-zinc-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-600 focus:border-red-600 bg-zinc-50 text-xs font-sans resize-none"
                  id="email-body-textarea"
                />
              </div>

              {/* Simulated Delivery Note */}
              <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 text-[10px] text-zinc-500 font-bold space-y-1">
                <span className="text-zinc-700 font-extrabold uppercase tracking-wider block">Nota de Simulação SMTP:</span>
                <p className="leading-normal">
                  Ao confirmar, o sistema enviará um payload simulado, disparando o webhook de registo do CAP-190 e inserindo um log permanente no histórico de notificações do sistema para fins de auditoria interna.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-zinc-100 flex items-center justify-end gap-2" id="email-actions">
                <button
                  type="button"
                  disabled={isSendingEmail}
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg font-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  id="cancel-email-btn"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSendingEmail || !emailSubject.trim() || !emailBody.trim()}
                  onClick={() => {
                    setIsSendingEmail(true);
                    setTimeout(() => {
                      if (onAddNotification) {
                        if (selectedEmailRecipient === "all") {
                          onAddNotification({
                            type: "warning",
                            title: "Notificação em Lote Simulada",
                            message: `Disparo de notificações de cobrança por email realizado para todos os militantes activos em atraso crítico de quotas.`
                          });
                        } else if (selectedEmailRecipient) {
                          onAddNotification({
                            type: "success",
                            title: `Email de Cobrança: ${selectedEmailRecipient.nome}`,
                            message: `Simulação de e-mail enviada para ${selectedEmailRecipient.nome} (${selectedEmailRecipient.email || "sem e-mail corporativo cadastrado"}). Assunto: "${emailSubject}"`
                          });
                        }
                      }
                      setIsSendingEmail(false);
                      setIsEmailModalOpen(false);
                      alert("Simulação de envio efetuada com sucesso! O registo foi inserido no histórico de notificações do CAP-190.");
                    }, 1200);
                  }}
                  className="px-5 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg font-black shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  id="send-email-submit"
                >
                  {isSendingEmail ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-1 h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>A processar envio...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-yellow-400" />
                      <span>Confirmar e Enviar Simulador</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
