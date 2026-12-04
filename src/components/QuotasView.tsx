/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// QuotasView: composição das secções. Estado e acções em ./quotas/useQuotasView.tsx.

import { useQuotasView } from "./quotas/useQuotasView";
import { QuotasCabecalho } from "./quotas/QuotasCabecalho";
import { QuotasFiltros } from "./quotas/QuotasFiltros";
import { QuotasHistorico } from "./quotas/QuotasHistorico";
import { QuotasMatriz } from "./quotas/QuotasMatriz";
import { QuotasDistribuicao } from "./quotas/QuotasDistribuicao";
import { RelatorioPartilhaModal } from "./quotas/RelatorioPartilhaModal";
import { FormularioQuotaModal } from "./quotas/FormularioQuotaModal";
import { ConfirmacaoModal } from "./quotas/ConfirmacaoModal";
import type { QuotasViewProps } from "./quotas/comum";

export type { QuotasViewProps };

export function QuotasView(props: QuotasViewProps) {
  const vm = useQuotasView(props);
  return (
    <div className="space-y-6" id="quotas-view">
      <QuotasCabecalho vm={vm} />
      <QuotasFiltros vm={vm} />
      <QuotasHistorico vm={vm} />
      <QuotasMatriz vm={vm} />
      <QuotasDistribuicao vm={vm} />
      <RelatorioPartilhaModal vm={vm} />
      <FormularioQuotaModal vm={vm} />
      <ConfirmacaoModal vm={vm} />
    </div>
  );
}
