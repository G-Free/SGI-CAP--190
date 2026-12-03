/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// MilitantesView: composição das secções. Estado e acções em ./militantes/useMilitantesView.tsx.

import { useMilitantesView } from "./militantes/useMilitantesView";
import { MilitantesCabecalho } from "./militantes/MilitantesCabecalho";
import { MilitantesFiltros } from "./militantes/MilitantesFiltros";
import { MilitantesTabela } from "./militantes/MilitantesTabela";
import { FichaMilitanteModal } from "./militantes/FichaMilitanteModal";
import { FormularioMilitanteModal } from "./militantes/FormularioMilitanteModal";
import { EmailMilitantesModal } from "./militantes/EmailMilitantesModal";
import { EliminarMilitanteModal } from "./militantes/EliminarMilitanteModal";
import type { MilitantesViewProps } from "./militantes/comum";

export type { MilitantesViewProps };

export function MilitantesView(props: MilitantesViewProps) {
  const vm = useMilitantesView(props);
  return (
    <div className="space-y-6" id="militantes-view">
      <MilitantesCabecalho vm={vm} />
      <MilitantesFiltros vm={vm} />
      <MilitantesTabela vm={vm} />
      <FichaMilitanteModal vm={vm} />
      <FormularioMilitanteModal vm={vm} />
      <EmailMilitantesModal vm={vm} />
      <EliminarMilitanteModal vm={vm} />
    </div>
  );
}
