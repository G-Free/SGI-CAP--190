// Estado, dados derivados e acções do módulo (view-model). Gerado a partir de QuotasView.tsx.
import { usePode } from "../../auth/sessao";
import React, { useState, useMemo } from "react";

import { Beneficiario } from "../../types";
import { useData, type NovaQuotaInput } from "../../data/DataProvider";
import { currentYear, todayISO, yearOptions } from "../../lib/dates";
import { buildCsv, downloadCsv } from "../../lib/csv";
import { validarQuotas } from "../../lib/validation";
import { VALOR_QUOTA_PADRAO } from "../../lib/quotas";
import { QuotasViewProps, MONTHS_FULL } from "./comum";

export function useQuotasView({ 
  militants, 
  payments, 
  onAddPayment, 
  onEstornarPayment,
  userRole = "Administrador",
  userSession
}: QuotasViewProps) {
  const data = useData();

  const anoActual = currentYear();

  const anosDisponiveis = useMemo(() => yearOptions(payments.map(p => p.ano)), [payments]);

  const [quotaSubTab, setQuotaSubTab] = useState<"LIST" | "MATRIX" | "DISTRIBUICAO">("LIST");

  const beneficiarios = data.beneficiarios;

  const approvals = data.approvals;

  const pode = usePode();
  const podeEditarBeneficiarios = pode("partilha.configurar");
  const podeEstornar = pode("quotas.estornar");

  const saveBeneficiarios = async (newBenefs: Beneficiario[]): Promise<boolean> => {
    if (!podeEditarBeneficiarios) return false;
    return data.setSetting("beneficiarios_partilha", newBenefs);
  };

  const [selectedReportMonth, setSelectedReportMonth] = useState<number | null>(null);

  const [selectedReportYear, setSelectedReportYear] = useState<number | null>(null);

  const [reportEmissionDate, setReportEmissionDate] = useState(() => new Date().toISOString().split("T")[0]);

  const [cardReportMonth, setCardReportMonth] = useState<number>(new Date().getMonth() + 1);

  const [cardReportYear, setCardReportYear] = useState<number>(currentYear());

  const [isAddingBeneficiary, setIsAddingBeneficiary] = useState(false);

  const [newBenefNome, setNewBenefNome] = useState("");

  const [newBenefPct, setNewBenefPct] = useState<number>(5);

  const [searchTerm, setSearchTerm] = useState("");

  const [selectedMonthFilter, setSelectedMonthFilter] = useState<number | "Todos">("Todos");

  const [selectedYearFilter, setSelectedYearFilter] = useState<number | "Todos">(currentYear());

  const [sectorFilter, setSectorFilter] = useState("Todos");

  const [zoneFilter, setZoneFilter] = useState("Todos");

  const [onlyPendingCurrentMonth, setOnlyPendingCurrentMonth] = useState(false);

  const uniqueSectors = useMemo(() => {
    const sSet = new Set(militants.map(m => m.setor).filter(Boolean));
    return ["Todos", ...Array.from(sSet)].sort();
  }, [militants]);

  const uniqueZones = useMemo(() => {
    const zSet = new Set(militants.map(m => m.zona).filter(Boolean));
    return ["Todos", ...Array.from(zSet)].sort();
  }, [militants]);

  const [isFormOpen, setIsFormOpen] = useState(false);

  const [formMilitanteId, setFormMilitanteId] = useState("");

  const [formMes, setFormMes] = useState<number>(new Date().getMonth() + 1);

  const [formAno, setFormAno] = useState<number>(currentYear());

  const [formValor, setFormValor] = useState<string>(String(VALOR_QUOTA_PADRAO));

  const [formMesesQtd, setFormMesesQtd] = useState<number>(1);

  const [formDataPagamento, setFormDataPagamento] = useState(todayISO());

  const [formErros, setFormErros] = useState<string[]>([]);

  const [aGravar, setAGravar] = useState(false);

  const [motivoAccao, setMotivoAccao] = useState("");

  const [confirmAction, setConfirmAction] = useState<{
    type: "VALIDATE" | "ESTORNAR" | "DELETE";
    title: string;
    message: string;
    details?: {
      militante: string;
      ref: string;
      valor: string;
    };
    /** Estornos exigem motivo (fica na auditoria). */
    requerMotivo?: boolean;
    onConfirm: (motivo: string) => void | Promise<unknown>;
  } | null>(null);

  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 12;

  const sortedMilitantes = useMemo(() => {
    return [...militants].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [militants]);

  const filteredPayments = useMemo(() => {
    let result = payments;

    if (selectedMonthFilter !== "Todos") {
      result = result.filter(p => p.mes === selectedMonthFilter);
    }

    if (selectedYearFilter !== "Todos") {
      result = result.filter(p => p.ano === selectedYearFilter);
    }

    if (sectorFilter !== "Todos") {
      result = result.filter(p => {
        const mil = militants.find(m => m.id === p.militanteId || m.nome === p.militanteNome);
        return mil?.setor === sectorFilter;
      });
    }

    if (zoneFilter !== "Todos") {
      result = result.filter(p => {
        const mil = militants.find(m => m.id === p.militanteId || m.nome === p.militanteNome);
        return mil?.zona === zoneFilter;
      });
    }

    if (searchTerm.trim() !== "") {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        p => p.militanteNome.toLowerCase().includes(term) || 
             p.militanteId.toLowerCase().includes(term) ||
             (() => {
               const mil = militants.find(m => m.id === p.militanteId || m.nome === p.militanteNome);
               return (mil?.setor && mil.setor.toLowerCase().includes(term)) || 
                      (mil?.zona && mil.zona.toLowerCase().includes(term));
             })()
      );
    }

    // Sort by payment date newest first
    return [...result].sort((a, b) => {
      if (a.mes !== b.mes) return b.mes - a.mes;
      return (b.dataPagamento || "").localeCompare(a.dataPagamento || "");
    });
  }, [payments, searchTerm, selectedMonthFilter, selectedYearFilter, sectorFilter, zoneFilter, militants]);

  const totalPages = Math.ceil(filteredPayments.length / itemsPerPage) || 1;

  const paginatedPayments = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredPayments.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredPayments, currentPage]);

  const formatAKZ = (val: number) => {
    return new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", maximumFractionDigits: 0 })
      .format(val)
      .replace("Kz", "AKZ")
      .trim();
  };

  const stats = useMemo(() => {
    const totalCollected = filteredPayments.filter(p => p.pago).reduce((sum, p) => sum + p.valor, 0);
    const totalCount = filteredPayments.filter(p => p.pago).length;
    const avgValue = totalCount > 0 ? Math.round(totalCollected / totalCount) : 0;
    
    return {
      totalCollected,
      totalCount,
      avgValue
    };
  }, [filteredPayments]);

  const handleAddQuotaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aGravar) return;

    const singleMonthValue = Number(formValor);
    const paymentsList: NovaQuotaInput[] = [];
    for (let i = 0; i < formMesesQtd; i++) {
      paymentsList.push({
        militanteId: formMilitanteId,
        mes: ((formMes - 1 + i) % 12) + 1,
        ano: formAno + Math.floor((formMes - 1 + i) / 12),
        valor: singleMonthValue,
        dataPagamento: formDataPagamento,
      });
    }

    const erros = validarQuotas(paymentsList, payments, todayISO());
    setFormErros(erros);
    if (erros.length > 0) return;

    setAGravar(true);
    const ok = await onAddPayment(paymentsList);
    setAGravar(false);
    if (ok) {
      setIsFormOpen(false);
      setFormMilitanteId("");
      setFormMesesQtd(1);
    }
  };

  const handleToggle = (id: string) => {
    const p = payments.find(pay => pay.id === id);
    if (!p) return;
    if (p.pago && !podeEstornar) return;
    if (!p.pago && !pode("quotas.registar")) return;
    const details = {
      militante: p.militanteNome,
      ref: `${MONTHS_FULL[p.mes - 1]} / ${p.ano}`,
      valor: formatAKZ(p.valor)
    };

    if (p.pago) {
      setConfirmAction({
        type: "ESTORNAR",
        title: "Estornar Pagamento",
        message: `O registo é mantido com o estado "Estornado" e o valor sai do balanço. Indique o motivo — fica registado na auditoria.`,
        details,
        requerMotivo: true,
        onConfirm: (motivo) => onEstornarPayment(id, motivo)
      });
    } else {
      const jaPago = payments.some(x => x.pago && x.militanteId === p.militanteId && x.mes === p.mes && x.ano === p.ano);
      if (jaPago) return;
      setConfirmAction({
        type: "VALIDATE",
        title: "Repor Pagamento",
        message: `Será lançado um novo pagamento desta quota com data de hoje. O registo estornado mantém-se no histórico.`,
        details,
        onConfirm: () => onAddPayment({ militanteId: p.militanteId, mes: p.mes, ano: p.ano, valor: p.valor, dataPagamento: todayISO() })
      });
    }
  };

  const handleDelete = (id: string) => {
    const p = payments.find(pay => pay.id === id);
    if (p?.pago) handleToggle(id);
  };

  const matrixYear = useMemo(() => {
    return selectedYearFilter === "Todos" ? anoActual : selectedYearFilter;
  }, [selectedYearFilter]);

  const filteredMilitantesForMatrix = useMemo(() => {
    let result = sortedMilitantes;

    if (sectorFilter !== "Todos") {
      result = result.filter(m => m.setor === sectorFilter);
    }

    if (zoneFilter !== "Todos") {
      result = result.filter(m => m.zona === zoneFilter);
    }

    if (onlyPendingCurrentMonth) {
      const curMonth = new Date().getMonth() + 1;
      const curYear = anoActual;
      result = result.filter(m => {
        const hasPaid = payments.some(
          p => p.militanteId === m.id && p.mes === curMonth && p.ano === curYear && p.pago
        );
        return !hasPaid;
      });
    }

    if (searchTerm.trim() !== "") {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        m => m.nome.toLowerCase().includes(term) || 
             m.id.toLowerCase().includes(term) ||
             (m.numeroCartao && m.numeroCartao.toLowerCase().includes(term)) ||
             (m.setor && m.setor.toLowerCase().includes(term)) ||
             (m.zona && m.zona.toLowerCase().includes(term))
      );
    }

    return result;
  }, [sortedMilitantes, sectorFilter, zoneFilter, onlyPendingCurrentMonth, payments, searchTerm]);

  const [matrixPage, setMatrixPage] = useState(0);

  const matrixPageSize = 15;

  const totalMatrixPages = Math.ceil(filteredMilitantesForMatrix.length / matrixPageSize) || 1;

  const matrixMilitantes = useMemo(() => {
    const start = matrixPage * matrixPageSize;
    return filteredMilitantesForMatrix.slice(start, start + matrixPageSize);
  }, [filteredMilitantesForMatrix, matrixPage]);

  const isReadOnly = !pode("quotas.registar") && !pode("quotas.estornar");

  const handleMatrixCellClick = (militanteId: string, mesNum: number) => {
    if (isReadOnly) return; // Prevent any modifications in read-only mode
    
    // Check if there is already a paid quota for this specific year
    const existingPayment = payments.find(p => p.militanteId === militanteId && p.mes === mesNum && p.ano === matrixYear && p.pago);
    const selectedMilitante = militants.find(m => m.id === militanteId);
    if (!selectedMilitante) return;

    if (existingPayment) {
      handleToggle(existingPayment.id);
    } else {
      // Lançamento rápido do valor de referência, pago hoje
      const quickValor = VALOR_QUOTA_PADRAO;
      setConfirmAction({
        type: "VALIDATE",
        title: "Lançamento Rápido (Matriz)",
        message: `Confirma o lançamento da quota de ${MONTHS_FULL[mesNum - 1]} de ${matrixYear}, paga hoje?`,
        details: {
          militante: selectedMilitante.nome,
          ref: `${MONTHS_FULL[mesNum - 1]} / ${matrixYear}`,
          valor: formatAKZ(quickValor)
        },
        onConfirm: () => onAddPayment({ militanteId, mes: mesNum, ano: matrixYear, valor: quickValor, dataPagamento: todayISO() })
      });
    }
  };

  const handleExportPaymentsCSV = () => {
    const headers = [
      "Militante",
      "Mes Pago",
      "Ano",
      "Valor Contribuido",
      "Data Pagamento",
      "Estado"
    ];

    const rows = filteredPayments.map(p => [
      p.militanteNome,
      MONTHS_FULL[p.mes - 1],
      p.ano,
      p.valor,
      p.dataPagamento || "",
      p.pago ? "Pago" : `Estornado${p.motivoEstorno ? ` (${p.motivoEstorno})` : ""}`
    ]);

    downloadCsv(`pagamentos_cap190_${todayISO()}.csv`, buildCsv(headers, rows));
    void data.registarExportacao("quotas_csv", rows.length);
  };

  const handleExportMatrixCSV = () => {
    const headers = [
      "ID Militante",
      "Nome Completo",
      "Cartao Partido",
      "Setor",
      "Zona",
      "Estado Cadastral",
      ...MONTHS_FULL,
      "Total de Meses Pagos",
      "Total Contribuido (AKZ)"
    ];

    const rows = filteredMilitantesForMatrix.map(m => {
      const monthStatuses = Array.from({ length: 12 }).map((_, idx) => {
        const monthNum = idx + 1;
        const p = payments.find(pay => pay.militanteId === m.id && pay.mes === monthNum && pay.ano === matrixYear && pay.pago);
        return p ? "PAGO" : "PENDENTE";
      });

      const totalPaidMonths = Array.from({ length: 12 }).filter((_, idx) => {
        const monthNum = idx + 1;
        return payments.some(pay => pay.militanteId === m.id && pay.mes === monthNum && pay.ano === matrixYear && pay.pago);
      }).length;

      const totalValue = payments
        .filter(pay => pay.militanteId === m.id && pay.ano === matrixYear && pay.pago)
        .reduce((sum, pay) => sum + pay.valor, 0);

      return [
        m.id,
        m.nome,
        m.numeroCartao || "",
        m.setor || "",
        m.zona || "",
        m.estado,
        ...monthStatuses,
        totalPaidMonths,
        totalValue
      ];
    });

    downloadCsv(`matriz_arrecadacao_${matrixYear}_${todayISO()}.csv`, buildCsv(headers, rows));
    void data.registarExportacao("matriz_quotas_csv", rows.length);
  };

  return {
    data,
    anoActual,
    anosDisponiveis,
    quotaSubTab,
    setQuotaSubTab,
    beneficiarios,
    approvals,
    podeEditarBeneficiarios,
    saveBeneficiarios,
    selectedReportMonth,
    setSelectedReportMonth,
    selectedReportYear,
    setSelectedReportYear,
    reportEmissionDate,
    setReportEmissionDate,
    cardReportMonth,
    setCardReportMonth,
    cardReportYear,
    setCardReportYear,
    isAddingBeneficiary,
    setIsAddingBeneficiary,
    newBenefNome,
    setNewBenefNome,
    newBenefPct,
    setNewBenefPct,
    searchTerm,
    setSearchTerm,
    selectedMonthFilter,
    setSelectedMonthFilter,
    selectedYearFilter,
    setSelectedYearFilter,
    sectorFilter,
    setSectorFilter,
    zoneFilter,
    setZoneFilter,
    onlyPendingCurrentMonth,
    setOnlyPendingCurrentMonth,
    uniqueSectors,
    uniqueZones,
    isFormOpen,
    setIsFormOpen,
    formMilitanteId,
    setFormMilitanteId,
    formMes,
    setFormMes,
    formAno,
    setFormAno,
    formValor,
    setFormValor,
    formMesesQtd,
    setFormMesesQtd,
    formDataPagamento,
    setFormDataPagamento,
    formErros,
    setFormErros,
    aGravar,
    setAGravar,
    motivoAccao,
    setMotivoAccao,
    confirmAction,
    setConfirmAction,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    sortedMilitantes,
    filteredPayments,
    totalPages,
    paginatedPayments,
    formatAKZ,
    stats,
    handleAddQuotaSubmit,
    handleToggle,
    handleDelete,
    matrixYear,
    filteredMilitantesForMatrix,
    matrixPage,
    setMatrixPage,
    matrixPageSize,
    totalMatrixPages,
    matrixMilitantes,
    isReadOnly,
    handleMatrixCellClick,
    handleExportPaymentsCSV,
    handleExportMatrixCSV,
    militants,
    payments,
    onAddPayment,
    onEstornarPayment,
    userRole,
    pode,
    podeEstornar,
    userSession
  };
}

export type QuotasVM = ReturnType<typeof useQuotasView>;
