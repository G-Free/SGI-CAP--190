/**
 * Importação de militantes e quotas a partir de folhas Excel (modelos do SGI).
 * Este ficheiro não depende do Excel: recebe as linhas já lidas (matriz de
 * células) e devolve, linha a linha, os dados prontos a gravar ou os erros.
 */
import type { Militante, QuotaPayment } from "../types";
import { MONTHS_FULL } from "./dates";
import { VALOR_QUOTA_PADRAO } from "./quotas";
import { validarMilitante, validarQuotas, type NovaQuota } from "./validation";

export type Celula = string | number | boolean | Date | null | undefined;

export interface Coluna {
  chave: string;
  titulo: string;
  obrigatorio: boolean;
  ajuda: string;
  lista?: string[];
  /** Lista fechada (recusa outros valores) ou só sugestão. */
  listaFechada?: boolean;
  largura: number;
  data?: boolean;
}

export const CARGOS = [
  "Primeiro (a) Secretário", "Segundo Secretário", "Secretário / Organização e Mobilização",
  "Secretário P/ Questões Políticas e Eleitorais", "Secretário P/ Questões da Comunidade",
  "Secretário P/ Informação e Propaganda", "Secretário P/ Formação de Militantes e Educação Patriótica",
  "Comissão de Auditoria, Ética e Disciplina", "Tesoureiro", "Coordenadora da Secção da OMA",
  "Coordenador (a) do Núcleo da JMPLA", "Membros de direcção (suplentes)", "Militantes", "Membro do Partido",
];

export const COLUNAS_MILITANTES: Coluna[] = [
  { chave: "nome", titulo: "Nome Completo", obrigatorio: true, ajuda: "Nome e apelidos (2 a 160 caracteres).", largura: 32 },
  { chave: "numeroCartao", titulo: "Nº Cartão", obrigatorio: true, ajuda: "Único por militante. Letras, números, / - .", largura: 16 },
  { chave: "telefone", titulo: "Telefone", obrigatorio: true, ajuda: "9 a 20 dígitos; pode começar por +244.", largura: 16 },
  { chave: "dataAdmissao", titulo: "Data de Admissão", obrigatorio: true, ajuda: "Data (dd/mm/aaaa).", largura: 16, data: true },
  { chave: "consentimento", titulo: "Consentimento", obrigatorio: true, ajuda: "«Sim» se o militante autorizou o tratamento dos dados (Lei n.º 22/11). Linhas com «Não» são recusadas.", lista: ["Sim", "Não"], listaFechada: true, largura: 15 },
  { chave: "estado", titulo: "Estado", obrigatorio: false, ajuda: "Activo (por omissão), Inactivo ou Suspenso.", lista: ["Activo", "Inactivo", "Suspenso"], listaFechada: true, largura: 12 },
  { chave: "genero", titulo: "Género", obrigatorio: false, ajuda: "Masculino ou Feminino.", lista: ["Masculino", "Feminino"], listaFechada: true, largura: 12 },
  { chave: "email", titulo: "Email", obrigatorio: false, ajuda: "Opcional.", largura: 26 },
  { chave: "dataNascimento", titulo: "Data de Nascimento", obrigatorio: false, ajuda: "Data (dd/mm/aaaa).", largura: 16, data: true },
  { chave: "cargo", titulo: "Cargo", obrigatorio: false, ajuda: "Escolha da lista ou escreva outro.", lista: CARGOS, largura: 28 },
  { chave: "profissao", titulo: "Profissão", obrigatorio: false, ajuda: "Opcional.", largura: 18 },
  { chave: "anoInclusao", titulo: "Ano de Inclusão no Partido", obrigatorio: false, ajuda: "Ano com 4 dígitos (1956 em diante).", largura: 14 },
  { chave: "bairro", titulo: "Bairro", obrigatorio: false, ajuda: "Opcional.", largura: 18 },
  { chave: "morada", titulo: "Morada", obrigatorio: false, ajuda: "Opcional.", largura: 28 },
  { chave: "setor", titulo: "Sector", obrigatorio: false, ajuda: "Opcional.", largura: 14 },
  { chave: "zona", titulo: "Zona", obrigatorio: false, ajuda: "Opcional.", largura: 12 },
  { chave: "registoEleitoral", titulo: "Registo Eleitoral", obrigatorio: false, ajuda: "Registado, Pendente (por omissão) ou Não Registado.", lista: ["Registado", "Pendente", "Não Registado"], listaFechada: true, largura: 16 },
  { chave: "numeroEleitor", titulo: "Nº de Eleitor", obrigatorio: false, ajuda: "Opcional.", largura: 16 },
  { chave: "localVotacao", titulo: "Local de Votação", obrigatorio: false, ajuda: "Opcional.", largura: 22 },
  { chave: "mesaVoto", titulo: "Mesa de Voto", obrigatorio: false, ajuda: "Opcional.", largura: 12 },
];

export const COLUNAS_QUOTAS: Coluna[] = [
  { chave: "numeroCartao", titulo: "Nº Cartão", obrigatorio: true, ajuda: "Nº de cartão de um militante já registado no sistema.", largura: 16 },
  { chave: "nome", titulo: "Nome (referência)", obrigatorio: false, ajuda: "Só para conferência; não é gravado.", largura: 30 },
  { chave: "mes", titulo: "Mês", obrigatorio: true, ajuda: "Número (1 a 12) ou nome do mês.", lista: [...MONTHS_FULL], largura: 12 },
  { chave: "ano", titulo: "Ano", obrigatorio: true, ajuda: "Ano com 4 dígitos.", largura: 8 },
  { chave: "valor", titulo: "Valor (AKZ)", obrigatorio: true, ajuda: `Valor pago, maior que zero (referência: ${VALOR_QUOTA_PADRAO}).`, largura: 14 },
  { chave: "dataPagamento", titulo: "Data de Pagamento", obrigatorio: true, ajuda: "Data (dd/mm/aaaa); não pode ser futura.", largura: 16, data: true },
];

export const MAX_LINHAS = 5000;
/** Nome da linha de exemplo do modelo (é recusada se não for apagada). */
export const EXEMPLO = "EXEMPLO — apague esta linha";

export interface LinhaPreparada<T> {
  /** Número da linha no Excel (1 = cabeçalho). */
  linha: number;
  dados?: T;
  erros: string[];
  /** Texto curto para a pré-visualização. */
  resumo: string;
}

// ---------------------------------------------------------------------------
// Leitura de células

const semAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const normalizarCabecalho = (s: unknown) =>
  semAcentos(String(s ?? "")).toLowerCase().replace(/\*/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function texto(v: Celula): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return dataISO(v) ?? "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === "object" && v !== null && "text" in (v as object)) return String((v as { text: unknown }).text ?? "").trim();
  return String(v).trim();
}

const pad = (n: number) => String(n).padStart(2, "0");
function dataISO(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  // Células de data do Excel chegam em UTC à meia-noite.
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Aceita data do Excel, nº de série, «dd/mm/aaaa», «dd-mm-aaaa» ou «aaaa-mm-dd». */
export function lerData(v: Celula): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return dataISO(v);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    return dataISO(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000));
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dataISO(dt);
}

export function lerMes(v: Celula): number | null {
  const s = texto(v);
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    return n >= 1 && n <= 12 ? n : null;
  }
  const alvo = normalizarCabecalho(s);
  const i = MONTHS_FULL.findIndex(m => normalizarCabecalho(m) === alvo || normalizarCabecalho(m).slice(0, 3) === alvo);
  return i >= 0 ? i + 1 : null;
}

export function lerNumero(v: Celula): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = texto(v).replace(/\s|AKZ|Kz/gi, "");
  if (!s) return null;
  // Aceita «10.000», «10 000», «10000,50» e «10000.50»
  const limpo = /,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/[.,](?=\d{3}(\D|$))/g, "");
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

const igualA = (valor: string, lista: string[]) =>
  lista.find(op => normalizarCabecalho(op) === normalizarCabecalho(valor));

/** Localiza o cabeçalho e devolve o índice de coluna de cada campo. */
export function mapearColunas(cabecalho: Celula[], colunas: Coluna[]): { indices: Record<string, number>; faltam: string[] } {
  const norm = cabecalho.map(c => normalizarCabecalho(texto(c)));
  const indices: Record<string, number> = {};
  for (const col of colunas) {
    const i = norm.indexOf(normalizarCabecalho(col.titulo));
    if (i >= 0) indices[col.chave] = i;
  }
  const faltam = colunas.filter(c => c.obrigatorio && indices[c.chave] === undefined).map(c => c.titulo);
  return { indices, faltam };
}

const linhaVazia = (l: Celula[]) => l.every(c => texto(c) === "");

// ---------------------------------------------------------------------------
// Militantes

export function prepararMilitantes(
  linhas: Celula[][],
  existentes: Pick<Militante, "id" | "numeroCartao">[],
  agoraISO: string = new Date().toISOString(),
): { faltam: string[]; resultados: LinhaPreparada<Omit<Militante, "id">>[] } {
  const [cab = [], ...corpo] = linhas;
  const { indices, faltam } = mapearColunas(cab, COLUNAS_MILITANTES);
  if (faltam.length) return { faltam, resultados: [] };

  const vistos = new Map<string, number>();
  const resultados: LinhaPreparada<Omit<Militante, "id">>[] = [];

  corpo.forEach((celulas, idx) => {
    const linha = idx + 2;
    if (linhaVazia(celulas)) return;
    const v = (k: string) => (indices[k] === undefined ? undefined : celulas[indices[k]]);
    const t = (k: string) => texto(v(k));
    const erros: string[] = [];
    if (t("nome") === EXEMPLO) erros.push("Linha de exemplo do modelo: apague-a antes de importar.");

    const dataAdmissao = lerData(v("dataAdmissao"));
    if (!dataAdmissao) erros.push("Data de admissão inválida ou em falta.");
    const dataNascimentoTxt = t("dataNascimento");
    const dataNascimento = dataNascimentoTxt ? lerData(v("dataNascimento")) : null;
    if (dataNascimentoTxt && !dataNascimento) erros.push("Data de nascimento inválida.");

    const consentimento = igualA(t("consentimento"), ["Sim", "Não"]);
    if (consentimento !== "Sim") erros.push("Sem consentimento («Sim») do militante para o tratamento dos dados.");

    const estadoTxt = t("estado");
    const estado = (estadoTxt ? igualA(estadoTxt, ["Activo", "Inactivo", "Suspenso"]) : "Activo") as Militante["estado"] | undefined;
    if (!estado) erros.push(`Estado «${estadoTxt}» inválido.`);
    const generoTxt = t("genero");
    const genero = generoTxt ? igualA(generoTxt, ["Masculino", "Feminino"]) : undefined;
    if (generoTxt && !genero) erros.push(`Género «${generoTxt}» inválido.`);
    const regTxt = t("registoEleitoral");
    const registoEleitoral = (regTxt ? igualA(regTxt, ["Registado", "Pendente", "Não Registado"]) : "Pendente") as Militante["registoEleitoral"];
    if (!registoEleitoral) erros.push(`Registo eleitoral «${regTxt}» inválido.`);
    const anoTxt = t("anoInclusao");
    const anoInclusao = anoTxt ? Number(anoTxt) : undefined;
    if (anoTxt && (!Number.isInteger(anoInclusao) || anoInclusao! < 1956 || anoInclusao! > 2100)) erros.push("Ano de inclusão inválido.");

    const cargoTxt = t("cargo");
    const dados: Omit<Militante, "id"> = {
      nome: t("nome"),
      numeroCartao: t("numeroCartao"),
      telefone: t("telefone"),
      dataAdmissao: dataAdmissao ?? "",
      estado: estado ?? "Activo",
      bairro: t("bairro"),
      email: t("email") || undefined,
      cargo: cargoTxt ? igualA(cargoTxt, CARGOS) ?? cargoTxt : "Militantes",
      profissao: t("profissao") || undefined,
      anoInclusao,
      dataNascimento: dataNascimento ?? undefined,
      morada: t("morada") || undefined,
      setor: t("setor") || undefined,
      zona: t("zona") || undefined,
      genero,
      registoEleitoral: registoEleitoral ?? "Pendente",
      numeroEleitor: t("numeroEleitor") || undefined,
      localVotacao: t("localVotacao") || undefined,
      mesaVoto: t("mesaVoto") || undefined,
      consentimentoEm: agoraISO,
    };

    erros.push(...validarMilitante(dados, existentes).filter(e => !erros.includes(e) && !/data de admissão/i.test(e)));

    const cartao = dados.numeroCartao.toLowerCase();
    if (cartao) {
      if (vistos.has(cartao)) erros.push(`Nº de cartão repetido no ficheiro (igual à linha ${vistos.get(cartao)}).`);
      else vistos.set(cartao, linha);
    }

    resultados.push({
      linha,
      dados: erros.length ? undefined : dados,
      erros,
      resumo: [dados.nome || "(sem nome)", dados.numeroCartao].filter(Boolean).join(" · "),
    });
  });

  return { faltam: [], resultados };
}

// ---------------------------------------------------------------------------
// Quotas

export function prepararQuotas(
  linhas: Celula[][],
  militantes: Pick<Militante, "id" | "numeroCartao" | "nome" | "estado" | "dataAdmissao">[],
  pagamentos: QuotaPayment[],
  hojeISO: string,
): { faltam: string[]; resultados: LinhaPreparada<NovaQuota & { nome: string }>[] } {
  const [cab = [], ...corpo] = linhas;
  const { indices, faltam } = mapearColunas(cab, COLUNAS_QUOTAS);
  if (faltam.length) return { faltam, resultados: [] };

  const porCartao = new Map(militantes.map(m => [m.numeroCartao.trim().toLowerCase(), m]));
  const vistos = new Map<string, number>();
  const resultados: LinhaPreparada<NovaQuota & { nome: string }>[] = [];

  corpo.forEach((celulas, idx) => {
    const linha = idx + 2;
    if (linhaVazia(celulas)) return;
    const v = (k: string) => (indices[k] === undefined ? undefined : celulas[indices[k]]);
    const erros: string[] = [];

    const cartao = texto(v("numeroCartao"));
    const militante = porCartao.get(cartao.toLowerCase());
    if (!cartao) erros.push("Nº de cartão em falta.");
    else if (!militante) erros.push(`Não existe militante com o cartão «${cartao}». Importe primeiro os militantes.`);

    const mes = lerMes(v("mes"));
    if (!mes) erros.push(`Mês «${texto(v("mes"))}» inválido.`);
    const ano = lerNumero(v("ano"));
    if (!ano || !Number.isInteger(ano) || ano < 2000 || ano > 2100) erros.push("Ano inválido.");
    const valor = lerNumero(v("valor"));
    if (valor === null) erros.push("Valor em falta ou inválido.");
    const dataPagamento = lerData(v("dataPagamento"));
    if (!dataPagamento) erros.push("Data de pagamento inválida ou em falta.");

    const quota: NovaQuota = {
      militanteId: militante?.id ?? "",
      mes: mes ?? 0,
      ano: ano ?? 0,
      valor: valor ?? 0,
      dataPagamento: dataPagamento ?? "",
    };
    if (erros.length === 0) erros.push(...validarQuotas([quota], pagamentos, hojeISO));

    const chave = `${quota.militanteId}-${quota.ano}-${quota.mes}`;
    if (militante && mes && ano) {
      if (vistos.has(chave)) erros.push(`Quota repetida no ficheiro (igual à linha ${vistos.get(chave)}).`);
      else vistos.set(chave, linha);
    }

    resultados.push({
      linha,
      dados: erros.length ? undefined : { ...quota, nome: militante?.nome ?? "" },
      erros: Array.from(new Set(erros)),
      resumo: [militante?.nome ?? cartao, mes ? `${MONTHS_FULL[mes - 1]}/${ano ?? "?"}` : null, valor !== null ? `${valor.toLocaleString("pt-AO")} AKZ` : null]
        .filter(Boolean).join(" · "),
    });
  });

  return { faltam: [], resultados };
}
