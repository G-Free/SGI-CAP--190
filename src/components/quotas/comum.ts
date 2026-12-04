// Declarações partilhadas pelas secções deste módulo (gerado na divisão do componente).

import { Militante, QuotaPayment, UserSession } from "../../types";
import { type NovaQuotaInput } from "../../data/DataProvider";

export interface QuotasViewProps {
  militants: Militante[];
  payments: QuotaPayment[];
  onAddPayment: (p: NovaQuotaInput | NovaQuotaInput[]) => Promise<boolean>;
  onEstornarPayment: (id: string, motivo: string) => Promise<boolean>;
  userRole?: string;
  userSession?: UserSession;
}
export const MONTHS_FULL = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];
export const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
