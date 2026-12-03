// Declarações partilhadas pelas secções deste módulo (gerado na divisão do componente).

import { Militante, QuotaPayment } from "../../types";

export interface MilitantesViewProps {
  militants: Militante[];
  payments?: QuotaPayment[];
  onAddMilitante: (m: Omit<Militante, "id">) => Promise<boolean>;
  onUpdateMilitante: (m: Militante) => Promise<boolean>;
  onDeleteMilitante: (id: string, motivo: string) => Promise<boolean>;
  onAddNotification?: (notif: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;
  userRole?: string;
}
