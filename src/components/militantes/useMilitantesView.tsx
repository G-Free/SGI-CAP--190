// Estado, dados derivados e acções do módulo (view-model). Gerado a partir de MilitantesView.tsx.
import { usePode } from "../../auth/sessao";
import React, { useState, useMemo } from "react";
import { Militante, MilitanteEstado } from "../../types";
import { useData } from "../../data/DataProvider";
import { mesesEmAtraso } from "../../lib/quotas";
import { currentYear, todayISO } from "../../lib/dates";
import { validarMilitante } from "../../lib/validation";
import { reduzirImagem } from "../../lib/image";
import { buildCsv, downloadCsv } from "../../lib/csv";
import { jsPDF } from "jspdf";
import { MilitantesViewProps } from "./comum";

export function useMilitantesView({ 
  militants, 
  payments = [],
  onAddMilitante, 
  onUpdateMilitante, 
  onDeleteMilitante,
  onAddNotification,
  userRole = "Administrador"
}: MilitantesViewProps) {
  const [searchTerm, setSearchTerm] = useState("");

  const [statusFilter, setStatusFilter] = useState<"Todos" | MilitanteEstado>("Todos");

  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 10;

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingMilitante, setEditingMilitante] = useState<Militante | null>(null);

  const [formNome, setFormNome] = useState("");

  const [formNumeroCartao, setFormNumeroCartao] = useState("");

  const [formEstado, setFormEstado] = useState<MilitanteEstado>("Activo");

  const [formTelefone, setFormTelefone] = useState("");

  const [formBairro, setFormBairro] = useState("Ingombota");

  const [formDataAdmissao, setFormDataAdmissao] = useState(new Date().toISOString().split("T")[0]);

  const [formEmail, setFormEmail] = useState("");

  const [formCargo, setFormCargo] = useState("Militantes");

  const [formProfissao, setFormProfissao] = useState("");

  const [formAnoInclusao, setFormAnoInclusao] = useState<number>(new Date().getFullYear());

  const [formDataNascimento, setFormDataNascimento] = useState("");

  const [formMorada, setFormMorada] = useState("");

  const [formSetor, setFormSetor] = useState("");

  const [formZona, setFormZona] = useState("");

  const [formFoto, setFormFoto] = useState("");

  const [formGenero, setFormGenero] = useState("Masculino");

  const [formRegistoEleitoral, setFormRegistoEleitoral] = useState<"Registado" | "Não Registado" | "Pendente">("Pendente");

  const [selectedMilitante, setSelectedMilitante] = useState<Militante | null>(null);

  const [bairroFilter, setBairroFilter] = useState("Todos");

  const [admissionYearFilter, setAdmissionYearFilter] = useState("Todos");

  const [regularityFilter, setRegularityFilter] = useState("Todos");

  const [sectorFilter, setSectorFilter] = useState("Todos");

  const [zoneFilter, setZoneFilter] = useState("Todos");

  const [cargoFilter, setCargoFilter] = useState("Todos");

  const [electoralFilter, setElectoralFilter] = useState("Todos");

  const { campanhaActiva: campanhaEleitoralActiva, registarExportacao } = useData();

  const [formConsentimento, setFormConsentimento] = useState(false);

  const [formErros, setFormErros] = useState<string[]>([]);

  const [aGravar, setAGravar] = useState(false);

  const [fotoErro, setFotoErro] = useState<string | null>(null);

  const [eliminarAlvo, setEliminarAlvo] = useState<Militante | null>(null);

  const [motivoEliminacao, setMotivoEliminacao] = useState("");

  const pode = usePode();
  const podeEliminar = pode("militantes.eliminar");

  const anoActual = currentYear();

  const carregarFoto = async (file: File | undefined) => {
    if (!file) return;
    setFotoErro(null);
    try {
      setFormFoto(await reduzirImagem(file));
    } catch (err) {
      setFotoErro(err instanceof Error ? err.message : "Imagem inválida.");
    }
  };

  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  const [selectedEmailRecipient, setSelectedEmailRecipient] = useState<Militante | "all" | null>(null);

  const [emailSubject, setEmailSubject] = useState("");

  const [emailBody, setEmailBody] = useState("");

  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const getOverdueMonths = (m: Militante) => mesesEmAtraso(m, payments);

  const formatAKZ = (val: number) => {
    return new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", maximumFractionDigits: 0 })
      .format(val)
      .replace("Kz", "AKZ")
      .trim();
  };

  const uniqueBairros = useMemo(() => {
    const bSet = new Set(militants.map(m => m.bairro).filter(Boolean));
    return ["Todos", ...Array.from(bSet)].sort();
  }, [militants]);

  const uniqueSectors = useMemo(() => {
    const sSet = new Set(militants.map(m => m.setor).filter(Boolean));
    return ["Todos", ...Array.from(sSet)].sort();
  }, [militants]);

  const uniqueZones = useMemo(() => {
    const zSet = new Set(militants.map(m => m.zona).filter(Boolean));
    return ["Todos", ...Array.from(zSet)].sort();
  }, [militants]);

  const uniqueCargos = useMemo(() => {
    const cSet = new Set(militants.map(m => m.cargo || "Membro do Partido").filter(Boolean));
    return ["Todos", ...Array.from(cSet)].sort();
  }, [militants]);

  const filteredMilitants = useMemo(() => {
    let result = militants;

    if (statusFilter !== "Todos") {
      result = result.filter(m => m.estado === statusFilter);
    }

    if (bairroFilter !== "Todos") {
      result = result.filter(m => m.bairro === bairroFilter);
    }

    if (sectorFilter !== "Todos") {
      result = result.filter(m => m.setor === sectorFilter);
    }

    if (zoneFilter !== "Todos") {
      result = result.filter(m => m.zona === zoneFilter);
    }

    if (cargoFilter !== "Todos") {
      result = result.filter(m => (m.cargo || "Membro do Partido") === cargoFilter);
    }

    if (electoralFilter !== "Todos") {
      result = result.filter(m => (m.registoEleitoral || "Pendente") === electoralFilter);
    }

    if (admissionYearFilter !== "Todos") {
      result = result.filter(m => {
        const year = m.dataAdmissao.split("-")[0];
        if (admissionYearFilter === "ANTES") {
          return parseInt(year, 10) < anoActual - 1;
        }
        return year === admissionYearFilter;
      });
    }

    if (regularityFilter !== "Todos") {
      result = result.filter(m => {
        const overdueCount = getOverdueMonths(m);
        if (regularityFilter === "Regular") {
          return m.estado === "Activo" && overdueCount === 0;
        } else if (regularityFilter === "Em Atraso") {
          return m.estado === "Activo" && overdueCount > 0 && overdueCount <= 3;
        } else if (regularityFilter === "Atraso Crítico (+3m)") {
          return m.estado === "Activo" && overdueCount > 3;
        }
        return true;
      });
    }

    if (searchTerm.trim() !== "") {
      const term = searchTerm.toLowerCase();
      const formatDateForSearch = (dateStr?: string) => {
        if (!dateStr) return "";
        const parts = dateStr.split("-");
        if (parts.length === 3) {
          return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateStr;
      };

      result = result.filter(
        m => m.nome.toLowerCase().includes(term) || 
             m.numeroCartao.toLowerCase().includes(term) ||
             (m.cargo && m.cargo.toLowerCase().includes(term)) ||
             (m.profissao && m.profissao.toLowerCase().includes(term)) ||
             (m.setor && m.setor.toLowerCase().includes(term)) ||
             (m.zona && m.zona.toLowerCase().includes(term)) ||
             m.dataAdmissao.includes(term) ||
             formatDateForSearch(m.dataAdmissao).includes(term) ||
             (m.dataNascimento && (m.dataNascimento.includes(term) || formatDateForSearch(m.dataNascimento).includes(term)))
      );
    }

    // Sort by card number or admission date (newest first)
    return [...result].sort((a, b) => b.dataAdmissao.localeCompare(a.dataAdmissao));
  }, [militants, searchTerm, statusFilter, bairroFilter, sectorFilter, zoneFilter, cargoFilter, electoralFilter, admissionYearFilter, regularityFilter, payments]);

  const totalPages = Math.ceil(filteredMilitants.length / itemsPerPage) || 1;

  const paginatedMilitants = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredMilitants.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredMilitants, currentPage]);

  const handleStatusFilterChange = (filter: "Todos" | MilitanteEstado) => {
    setStatusFilter(filter);
    setCurrentPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleOpenAddModal = () => {
    setEditingMilitante(null);
    setFormNome("");
    // Suggest sequential card number
    const nextNum = militants.length + 1;
    setFormNumeroCartao(`CAP190-${nextNum.toString().padStart(4, "0")}`);
    setFormEstado("Activo");
    setFormTelefone("");
    setFormBairro("Ingombota");
    setFormDataAdmissao(todayISO());
    setFormEmail("");
    setFormCargo("Militantes");
    setFormProfissao("");
    setFormAnoInclusao(new Date().getFullYear());
    setFormDataNascimento("");
    setFormMorada("");
    setFormSetor("");
    setFormZona("");
    setFormFoto("");
    setFormGenero("Masculino");
    setFormRegistoEleitoral("Pendente");
    setFormConsentimento(false);
    setFormErros([]);
    setFotoErro(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (m: Militante) => {
    setEditingMilitante(m);
    setFormNome(m.nome);
    setFormNumeroCartao(m.numeroCartao);
    setFormEstado(m.estado);
    setFormTelefone(m.telefone);
    setFormBairro(m.bairro);
    setFormDataAdmissao(m.dataAdmissao);
    setFormEmail(m.email || "");
    setFormCargo(m.cargo || "Militantes");
    setFormProfissao(m.profissao || "");
    setFormAnoInclusao(m.anoInclusao || new Date().getFullYear());
    setFormDataNascimento(m.dataNascimento || "");
    setFormMorada(m.morada || "");
    setFormSetor(m.setor || "");
    setFormZona(m.zona || "");
    setFormFoto(m.foto || "");
    setFormGenero(m.genero || "Masculino");
    setFormRegistoEleitoral(m.registoEleitoral || "Pendente");
    setFormConsentimento(true);
    setFormErros([]);
    setFotoErro(null);
    setIsModalOpen(true);
  };

  const handleSaveMilitante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aGravar) return;

    const dados: Omit<Militante, "id"> = {
      nome: formNome.trim(),
      numeroCartao: formNumeroCartao.trim(),
      estado: formEstado,
      telefone: formTelefone.trim(),
      bairro: formBairro,
      dataAdmissao: formDataAdmissao,
      email: formEmail.trim() || undefined,
      cargo: formCargo,
      profissao: formProfissao || undefined,
      anoInclusao: Number(formAnoInclusao) || undefined,
      dataNascimento: formDataNascimento || undefined,
      morada: formMorada || undefined,
      setor: formSetor || undefined,
      zona: formZona || undefined,
      genero: formGenero,
      foto: formFoto || undefined,
      registoEleitoral: formRegistoEleitoral,
    };

    const erros = validarMilitante(dados, militants, editingMilitante?.id);
    if (!editingMilitante && !formConsentimento) {
      erros.push("Confirme que o militante deu consentimento para o tratamento dos seus dados pessoais.");
    }
    setFormErros(erros);
    if (erros.length > 0) return;

    setAGravar(true);
    const ok = editingMilitante
      ? await onUpdateMilitante({ ...editingMilitante, ...dados })
      : await onAddMilitante({ ...dados, consentimentoEm: new Date().toISOString() });
    setAGravar(false);
    if (ok) setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const alvo = militants.find(m => m.id === id);
    if (!alvo || !podeEliminar) return;
    setMotivoEliminacao("");
    setEliminarAlvo(alvo);
  };

  const confirmarEliminacao = async () => {
    if (!eliminarAlvo || motivoEliminacao.trim().length < 3) return;
    const ok = await onDeleteMilitante(eliminarAlvo.id, motivoEliminacao.trim());
    if (ok) {
      if (selectedMilitante?.id === eliminarAlvo.id) setSelectedMilitante(null);
      setEliminarAlvo(null);
    }
  };

  const isReadOnly = !pode("militantes.editar");

  const handleExportFilteredPDF = () => {
    const doc = new jsPDF();
    
    // Header Style
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(185, 28, 28); // red-700
    doc.text("MPLA", 14, 20);
    
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(24, 24, 27); // Zinc-900
    doc.text("COMITE DE ACCAO DO PARTIDO - 190", 14, 27);
    
    doc.setFont("Helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(113, 113, 122); // Zinc-500
    doc.text("Ingombota - Luanda * Angola", 14, 32);
    const dateStr = new Date().toLocaleDateString("pt-AO");
    doc.text(`Lista de Militantes Filtrada * Gerado em ${dateStr}`, 14, 37);
    
    // Decorative Red Bar
    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(1.5);
    doc.line(14, 42, 196, 42);
    
    // Title
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(24, 24, 27);
    doc.text(`LISTA DE MILITANTES FILTRADA (${filteredMilitants.length} MEMBROS)`, 14, 52);
    
    doc.setFontSize(9);
    let startY = 62;
    
    // Header rect
    doc.setFillColor(244, 244, 245);
    doc.rect(14, startY, 182, 8, "F");
    doc.setFont("Helvetica", "bold");
    doc.text("N Card", 16, startY + 6);
    doc.text("Nome Completo", 55, startY + 6);
    doc.text("Bairro", 125, startY + 6);
    doc.text("Estado", 155, startY + 6);
    doc.text("Admissao", 175, startY + 6);
    
    startY += 8;
    doc.setFont("Helvetica", "normal");
    
    filteredMilitants.forEach((m) => {
      if (startY > 265) {
        doc.addPage();
        startY = 20;
        doc.setFillColor(244, 244, 245);
        doc.rect(14, startY, 182, 8, "F");
        doc.setFont("Helvetica", "bold");
        doc.text("N Card", 16, startY + 6);
        doc.text("Nome Completo", 55, startY + 6);
        doc.text("Bairro", 125, startY + 6);
        doc.text("Estado", 155, startY + 6);
        doc.text("Admissao", 175, startY + 6);
        startY += 8;
        doc.setFont("Helvetica", "normal");
      }
      doc.text(m.numeroCartao, 16, startY + 6);
      let nameText = m.nome;
      if (nameText.length > 30) nameText = nameText.substring(0, 30) + "...";
      doc.text(nameText, 55, startY + 6);
      doc.text(m.bairro, 125, startY + 6);
      doc.text(m.estado, 155, startY + 6);
      doc.text(m.dataAdmissao, 175, startY + 6);
      
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.2);
      doc.line(14, startY + 8, 196, startY + 8);
      startY += 8;
    });
    
    // Save PDF
    doc.save(`CAP190_Lista_Militantes_${dateStr.replace(/\//g, "-")}.pdf`);
    void registarExportacao("militantes_pdf", filteredMilitants.length);
  };

  const handleExportCSV = () => {
    const headers = [
      "No Cartao",
      "Nome Completo",
      "Cargo",
      "Estado",
      "Bairro",
      "Telefone",
      "Email",
      "Data Admissao",
      "Profissao",
      "Ano Inclusao",
      "Data Nascimento",
      "Setor",
      "Zona",
      "Morada"
    ];

    const rows = filteredMilitants.map(m => [
      m.numeroCartao,
      m.nome,
      m.cargo || "Membro",
      m.estado,
      m.bairro || "",
      m.telefone,
      m.email || "",
      m.dataAdmissao,
      m.profissao || "",
      m.anoInclusao ?? "",
      m.dataNascimento || "",
      m.setor || "",
      m.zona || "",
      m.morada || ""
    ]);

    downloadCsv(`militantes_cap190_${todayISO()}.csv`, buildCsv(headers, rows));
    void registarExportacao("militantes_csv", rows.length);
  };

  const criticalOverdueCount = useMemo(() => {
    return militants.filter(m => m.estado === "Activo" && getOverdueMonths(m) > 3).length;
  }, [militants, payments]);

  const genderStats = useMemo(() => {
    let mascTotal = 0;
    let mascComDivida = 0;
    let mascValorDivida = 0;
    let femTotal = 0;
    let femComDivida = 0;
    let femValorDivida = 0;

    militants.forEach((m) => {
      const gen = (m.genero || "Masculino").toLowerCase();
      const overdueMonths = getOverdueMonths(m);
      const isDevedor = overdueMonths > 0;
      const valorDivida = overdueMonths * 10000; // 10,000 AKZ per month

      if (gen === "feminino") {
        femTotal++;
        if (isDevedor) {
          femComDivida++;
          femValorDivida += valorDivida;
        }
      } else {
        // Default to Masculino
        mascTotal++;
        if (isDevedor) {
          mascComDivida++;
          mascValorDivida += valorDivida;
        }
      }
    });

    return {
      mascTotal,
      mascComDivida,
      mascValorDivida,
      femTotal,
      femComDivida,
      femValorDivida,
    };
  }, [militants, payments]);

  const electoralStats = useMemo(() => {
    const total = militants.length;
    const registados = militants.filter(m => m.registoEleitoral === "Registado").length;
    const pendentes = militants.filter(m => m.registoEleitoral === "Pendente").length;
    const naoRegistados = militants.filter(m => m.registoEleitoral === "Não Registado").length;
    
    const pctRegistados = total > 0 ? Math.round((registados / total) * 100) : 0;
    const pctPendentes = total > 0 ? Math.round((pendentes / total) * 100) : 0;
    const pctNaoRegistados = total > 0 ? Math.round((naoRegistados / total) * 100) : 0;

    return {
      total,
      registados,
      pendentes,
      naoRegistados,
      pctRegistados,
      pctPendentes,
      pctNaoRegistados
    };
  }, [militants]);

  return {
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    isModalOpen,
    setIsModalOpen,
    editingMilitante,
    setEditingMilitante,
    formNome,
    setFormNome,
    formNumeroCartao,
    setFormNumeroCartao,
    formEstado,
    setFormEstado,
    formTelefone,
    setFormTelefone,
    formBairro,
    setFormBairro,
    formDataAdmissao,
    setFormDataAdmissao,
    formEmail,
    setFormEmail,
    formCargo,
    setFormCargo,
    formProfissao,
    setFormProfissao,
    formAnoInclusao,
    setFormAnoInclusao,
    formDataNascimento,
    setFormDataNascimento,
    formMorada,
    setFormMorada,
    formSetor,
    setFormSetor,
    formZona,
    setFormZona,
    formFoto,
    setFormFoto,
    formGenero,
    setFormGenero,
    formRegistoEleitoral,
    setFormRegistoEleitoral,
    selectedMilitante,
    setSelectedMilitante,
    bairroFilter,
    setBairroFilter,
    admissionYearFilter,
    setAdmissionYearFilter,
    regularityFilter,
    setRegularityFilter,
    sectorFilter,
    setSectorFilter,
    zoneFilter,
    setZoneFilter,
    cargoFilter,
    setCargoFilter,
    electoralFilter,
    setElectoralFilter,
    campanhaEleitoralActiva,
    registarExportacao,
    formConsentimento,
    setFormConsentimento,
    formErros,
    setFormErros,
    aGravar,
    setAGravar,
    fotoErro,
    setFotoErro,
    eliminarAlvo,
    setEliminarAlvo,
    motivoEliminacao,
    setMotivoEliminacao,
    podeEliminar,
    anoActual,
    carregarFoto,
    isEmailModalOpen,
    setIsEmailModalOpen,
    selectedEmailRecipient,
    setSelectedEmailRecipient,
    emailSubject,
    setEmailSubject,
    emailBody,
    setEmailBody,
    isSendingEmail,
    setIsSendingEmail,
    getOverdueMonths,
    formatAKZ,
    uniqueBairros,
    uniqueSectors,
    uniqueZones,
    uniqueCargos,
    filteredMilitants,
    totalPages,
    paginatedMilitants,
    handleStatusFilterChange,
    handleSearchChange,
    handleOpenAddModal,
    handleOpenEditModal,
    handleSaveMilitante,
    handleDelete,
    confirmarEliminacao,
    isReadOnly,
    handleExportFilteredPDF,
    handleExportCSV,
    criticalOverdueCount,
    genderStats,
    electoralStats,
    militants,
    payments,
    onAddMilitante,
    onUpdateMilitante,
    onDeleteMilitante,
    onAddNotification,
    userRole
  };
}

export type MilitantesVM = ReturnType<typeof useMilitantesView>;
