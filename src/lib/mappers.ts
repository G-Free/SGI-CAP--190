/** Conversão entre linhas da base de dados (snake_case) e tipos da interface. */
import type {
  Actividade, ApprovalsMap, Beneficiario, EtapaAprovacao, Militante, QuotaPayment,
} from "../types";

/**
 * Percentagens a usar na partilha de um mês: as guardadas na elaboração (se o
 * mês já foi elaborado) ou, caso contrário, o modelo em vigor.
 */
export function regrasDoMes(approvals: ApprovalsMap, mes: number, ano: number, actuais: Beneficiario[]): Beneficiario[] {
  return approvals[`${mes}-${ano}`]?.regras ?? actuais;
}

export interface MilitanteRow {
  id: string;
  nome: string;
  numero_cartao: string;
  estado: Militante["estado"];
  telefone: string;
  bairro: string | null;
  data_admissao: string;
  email: string | null;
  cargo: string | null;
  profissao: string | null;
  ano_inclusao: number | null;
  data_nascimento: string | null;
  morada: string | null;
  setor: string | null;
  zona: string | null;
  genero: string | null;
  foto: string | null;
  registo_eleitoral: NonNullable<Militante["registoEleitoral"]>;
  numero_eleitor: string | null;
  local_votacao: string | null;
  mesa_voto: string | null;
  consentimento_em: string;
  deleted_at: string | null;
  motivo_eliminacao: string | null;
}

const u = <T,>(v: T | null): T | undefined => (v === null ? undefined : v);
const n = (v: string | undefined): string | null => (v === undefined || v.trim() === "" ? null : v.trim());

export function militanteFromRow(r: MilitanteRow): Militante {
  return {
    id: r.id,
    nome: r.nome,
    numeroCartao: r.numero_cartao,
    estado: r.estado,
    telefone: r.telefone,
    bairro: r.bairro ?? "",
    dataAdmissao: r.data_admissao,
    email: u(r.email),
    cargo: u(r.cargo),
    profissao: u(r.profissao),
    anoInclusao: u(r.ano_inclusao),
    dataNascimento: u(r.data_nascimento),
    morada: u(r.morada),
    setor: u(r.setor),
    zona: u(r.zona),
    genero: u(r.genero),
    foto: u(r.foto),
    registoEleitoral: r.registo_eleitoral,
    numeroEleitor: u(r.numero_eleitor),
    localVotacao: u(r.local_votacao),
    mesaVoto: u(r.mesa_voto),
    consentimentoEm: r.consentimento_em,
    deletedAt: u(r.deleted_at),
    motivoEliminacao: u(r.motivo_eliminacao),
  };
}

/** Colunas editáveis (as que a base de dados concede a "authenticated"). */
export function militanteToRow(m: Omit<Militante, "id">) {
  return {
    nome: m.nome.trim(),
    numero_cartao: m.numeroCartao.trim(),
    estado: m.estado,
    telefone: m.telefone.trim(),
    bairro: n(m.bairro),
    data_admissao: m.dataAdmissao,
    email: n(m.email),
    cargo: n(m.cargo),
    profissao: n(m.profissao),
    ano_inclusao: m.anoInclusao ?? null,
    data_nascimento: n(m.dataNascimento),
    morada: n(m.morada),
    setor: n(m.setor),
    zona: n(m.zona),
    genero: m.genero === "Masculino" || m.genero === "Feminino" ? m.genero : null,
    foto: m.foto ?? null,
    registo_eleitoral: m.registoEleitoral ?? "Pendente",
    numero_eleitor: n(m.numeroEleitor),
    local_votacao: n(m.localVotacao),
    mesa_voto: n(m.mesaVoto),
  };
}

export interface QuotaRow {
  id: string;
  militante_id: string;
  mes: number;
  ano: number;
  valor: number | string;
  data_pagamento: string;
  estado: "PAGO" | "ESTORNADO";
  estornado_em: string | null;
  motivo_estorno: string | null;
}

export function quotaFromRow(r: QuotaRow, nomes: Map<string, string>): QuotaPayment {
  return {
    id: r.id,
    militanteId: r.militante_id,
    militanteNome: nomes.get(r.militante_id) ?? "(militante eliminado)",
    mes: r.mes,
    ano: r.ano,
    valor: Number(r.valor),
    pago: r.estado === "PAGO",
    dataPagamento: r.data_pagamento,
    estornadoEm: u(r.estornado_em),
    motivoEstorno: u(r.motivo_estorno),
  };
}

export interface ActividadeRow {
  id: string;
  titulo: string;
  descricao: string;
  data: string;
  local: string;
  responsavel: string;
  estado: Actividade["estado"];
  tipo: Actividade["tipo"];
  custo_previsto: number | string;
}

export function actividadeFromRow(r: ActividadeRow): Actividade {
  return {
    id: r.id,
    titulo: r.titulo,
    descricao: r.descricao,
    data: r.data,
    local: r.local,
    responsavel: r.responsavel,
    estado: r.estado,
    tipo: r.tipo,
    custoPrevisto: Number(r.custo_previsto),
  };
}

export function actividadeToRow(a: Omit<Actividade, "id">) {
  return {
    titulo: a.titulo.trim(),
    descricao: a.descricao ?? "",
    data: a.data,
    local: a.local.trim(),
    responsavel: a.responsavel.trim(),
    estado: a.estado,
    tipo: a.tipo,
    custo_previsto: Math.max(0, a.custoPrevisto ?? 0),
  };
}

export interface AprovacaoRow {
  mes: number; ano: number; etapa: EtapaAprovacao; nome: string; assinado_por: string; assinado_em: string;
  regras?: Beneficiario[] | null;
}
export interface SubmissaoRow { mes: number; ano: number; submetido_em: string; }

export function approvalsFromRows(aprovacoes: AprovacaoRow[], submissoes: SubmissaoRow[]): ApprovalsMap {
  const map: ApprovalsMap = {};
  for (const a of aprovacoes) {
    const k = `${a.mes}-${a.ano}`;
    map[k] = map[k] ?? {};
    map[k][a.etapa] = { nome: a.nome, data: a.assinado_em.slice(0, 10), assinado: true, assinadoPor: a.assinado_por };
    if (a.etapa === "elaborado" && Array.isArray(a.regras)) map[k].regras = a.regras;
  }
  for (const s of submissoes) {
    const k = `${s.mes}-${s.ano}`;
    map[k] = { ...(map[k] ?? {}), submetido: true, dataSubmissao: s.submetido_em.slice(0, 10) };
  }
  return map;
}
