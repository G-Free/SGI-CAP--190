/**
 * Modelos Excel (.xlsx) de importação e leitura dos ficheiros preenchidos.
 * O exceljs só é carregado quando é preciso (import dinâmico).
 */
import type { Militante } from "../types";
import { COLUNAS_MILITANTES, COLUNAS_QUOTAS, EXEMPLO, MAX_LINHAS, type Celula, type Coluna } from "./importacao";
import { MONTHS_FULL } from "./dates";

export type TipoImportacao = "militantes" | "quotas";
export const TAMANHO_MAX = 5 * 1024 * 1024;

const COR = "FFB91C1C"; // vermelho institucional
const LINHAS_VALIDACAO = 2000;

async function carregarExcel() {
  const mod = await import("exceljs");
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

function letra(n: number): string {
  let s = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

type Livro = import("exceljs").Workbook;
type Folha = import("exceljs").Worksheet;

function cabecalho(ws: Folha, colunas: Coluna[]) {
  ws.columns = colunas.map(c => ({ header: c.obrigatorio ? `${c.titulo} *` : c.titulo, key: c.chave, width: c.largura }));
  const linha = ws.getRow(1);
  linha.height = 30;
  linha.eachCell((cell, i) => {
    const col = colunas[i - 1];
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col.obrigatorio ? COR : "FF374151" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.note = col.ajuda;
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colunas.length } };
}

/** Listas pendentes e formatos de data, através de uma folha «Listas» oculta. */
function validacoes(wb: Livro, ws: Folha, colunas: Coluna[]) {
  const listas = wb.getWorksheet("Listas") ?? wb.addWorksheet("Listas", { state: "veryHidden" });
  colunas.forEach((col, i) => {
    const l = letra(i + 1);
    const intervalo = `${l}2:${l}${LINHAS_VALIDACAO}`;
    if (col.lista) {
      const colLista = listas.columnCount + 1;
      col.lista.forEach((v, j) => (listas.getCell(j + 1, colLista).value = v));
      const ref = `Listas!$${letra(colLista)}$1:$${letra(colLista)}$${col.lista.length}`;
      (ws as unknown as { dataValidations: { add: (r: string, v: unknown) => void } }).dataValidations.add(intervalo, {
        type: "list",
        allowBlank: !col.obrigatorio,
        formulae: [ref],
        showErrorMessage: !!col.listaFechada,
        errorStyle: col.listaFechada ? "stop" : "information",
        errorTitle: col.titulo,
        error: `Escolha um valor da lista (${col.titulo}).`,
      });
    }
    if (col.data) {
      for (let r = 2; r <= 200; r++) ws.getCell(`${l}${r}`).numFmt = "dd/mm/yyyy";
    }
  });
}

function instrucoes(wb: Livro, titulo: string, passos: string[], colunas: Coluna[]) {
  const ws = wb.addWorksheet("Instruções");
  ws.columns = [{ width: 30 }, { width: 14 }, { width: 80 }];
  ws.addRow([titulo]).font = { bold: true, size: 14, color: { argb: COR } };
  ws.addRow([]);
  passos.forEach((p, i) => {
    const r = ws.addRow([`${i + 1}. ${p}`]);
    ws.mergeCells(`A${r.number}:C${r.number}`);
    r.alignment = { wrapText: true };
  });
  ws.addRow([]);
  const h = ws.addRow(["Coluna", "Obrigatória", "Como preencher"]);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.eachCell(c => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COR } }));
  colunas.forEach(c => {
    const r = ws.addRow([c.titulo, c.obrigatorio ? "Sim" : "Não", c.ajuda + (c.lista ? ` Valores: ${c.lista.join(", ")}.` : "")]);
    r.alignment = { wrapText: true, vertical: "top" };
  });
}

async function descarregar(wb: Livro, nome: string) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** @param cargos lista de cargos da Central de Configurações (tabelas de referência). */
export async function gerarModeloMilitantes(cargos?: string[]): Promise<void> {
  const Excel = await carregarExcel();
  const wb = new Excel.Workbook();
  wb.creator = "SGI CAP-190";
  const ws = wb.addWorksheet("Militantes");
  const colunas = COLUNAS_MILITANTES.map(c => (c.chave === "cargo" && cargos?.length ? { ...c, lista: cargos } : c));
  cabecalho(ws, colunas);
  validacoes(wb, ws, colunas);
  // Linha de exemplo (apagar antes de importar).
  const ex = ws.insertRow(2, {
    nome: EXEMPLO, numeroCartao: "CAP190/0001", telefone: "+244 923 000 000",
    dataAdmissao: new Date(Date.UTC(2015, 4, 20)), consentimento: "Sim", estado: "Activo", genero: "Masculino",
    cargo: "Militantes", registoEleitoral: "Registado",
  });
  ex.font = { italic: true, color: { argb: "FF9CA3AF" } };
  ex.getCell("dataAdmissao").numFmt = "dd/mm/yyyy";
  instrucoes(wb, "Importação de militantes — instruções", [
    "Preencha uma linha por militante na folha «Militantes». Não altere nem apague a linha de títulos.",
    "As colunas a vermelho (com *) são obrigatórias. Apague a linha de exemplo antes de importar.",
    "O Nº de Cartão tem de ser único: linhas com um cartão já registado no sistema são recusadas.",
    "Só importe militantes que deram consentimento para o tratamento dos dados (Lei n.º 22/11 — Protecção de Dados Pessoais). Coluna «Consentimento» = Sim.",
    "As datas devem estar no formato dd/mm/aaaa. Os campos com lista têm uma seta para escolher o valor.",
    `Máximo de ${MAX_LINHAS} linhas por ficheiro. As fotografias não são importadas (podem ser adicionadas depois na ficha).`,
    "No ecrã «Importar» verá, antes de gravar, as linhas válidas e os erros de cada linha. Só as linhas válidas são gravadas.",
  ], colunas);
  await descarregar(wb, "modelo_importacao_militantes.xlsx");
}

export async function gerarModeloQuotas(militantes: Pick<Militante, "nome" | "numeroCartao" | "estado">[]): Promise<void> {
  const Excel = await carregarExcel();
  const wb = new Excel.Workbook();
  wb.creator = "SGI CAP-190";
  const ws = wb.addWorksheet("Quotas");
  cabecalho(ws, COLUNAS_QUOTAS);
  validacoes(wb, ws, COLUNAS_QUOTAS);

  // Referência: militantes já registados (com fórmula de procura do nome).
  const ref = wb.addWorksheet("Militantes registados");
  ref.columns = [{ header: "Nº Cartão", width: 18 }, { header: "Nome", width: 36 }, { header: "Estado", width: 12 }];
  ref.getRow(1).font = { bold: true };
  [...militantes].sort((a, b) => a.nome.localeCompare(b.nome, "pt")).forEach(m => ref.addRow([m.numeroCartao, m.nome, m.estado]));
  ref.views = [{ state: "frozen", ySplit: 1 }];
  if (militantes.length) {
    (ws as unknown as { dataValidations: { add: (r: string, v: unknown) => void } }).dataValidations.add(`A2:A${LINHAS_VALIDACAO}`, {
      type: "list", allowBlank: false, formulae: [`'Militantes registados'!$A$2:$A$${militantes.length + 1}`],
      showErrorMessage: true, errorStyle: "warning", errorTitle: "Nº Cartão", error: "Este cartão não consta da lista de militantes registados.",
    });
    for (let r = 2; r <= 500; r++) {
      ws.getCell(`B${r}`).value = {
        formula: `IF(A${r}="","",IFERROR(VLOOKUP(A${r},'Militantes registados'!$A:$B,2,FALSE),"(cartão desconhecido)"))`,
      } as never;
    }
  }
  instrucoes(wb, "Importação de quotas (registo financeiro) — instruções", [
    "Preencha uma linha por quota paga (um mês de um militante) na folha «Quotas». Não altere a linha de títulos.",
    "Os militantes têm de estar registados no sistema (importe primeiro os militantes). A folha «Militantes registados» lista os cartões existentes à data do download deste modelo.",
    "A coluna «Nome (referência)» é preenchida automaticamente a partir do cartão, só para conferência; não é gravada.",
    `Mês: escolha da lista (${MONTHS_FULL[0]} a ${MONTHS_FULL[11]}) ou escreva o número (1 a 12). Valor em kwanzas, maior que zero.`,
    "A data de pagamento não pode ser futura. Quotas já pagas no sistema para o mesmo militante e mês são recusadas.",
    "Um pagamento adiantado de vários meses ocupa uma linha por mês.",
    `Máximo de ${MAX_LINHAS} linhas por ficheiro. Só as linhas válidas são gravadas; os erros podem ser descarregados em CSV.`,
  ], COLUNAS_QUOTAS);
  await descarregar(wb, "modelo_importacao_quotas.xlsx");
}

/** Lê a primeira folha com dados (ignora «Instruções» e folhas de referência). */
export async function lerFicheiro(ficheiro: File, tipo: TipoImportacao): Promise<Celula[][]> {
  if (ficheiro.size > TAMANHO_MAX) throw new Error("O ficheiro excede 5 MB.");
  if (!/\.xlsx$/i.test(ficheiro.name)) throw new Error("Use um ficheiro Excel .xlsx (o modelo descarregado nesta página).");
  const Excel = await carregarExcel();
  const wb = new Excel.Workbook();
  try {
    await wb.xlsx.load(await ficheiro.arrayBuffer());
  } catch {
    throw new Error("Não foi possível ler o ficheiro. Confirme que é um .xlsx válido.");
  }
  const preferida = tipo === "militantes" ? "Militantes" : "Quotas";
  const ws = wb.getWorksheet(preferida)
    ?? wb.worksheets.find(w => !["Instruções", "Listas", "Militantes registados"].includes(w.name) && w.state === "visible");
  if (!ws) throw new Error(`O ficheiro não tem a folha «${preferida}».`);
  if (ws.actualRowCount > MAX_LINHAS + 1) throw new Error(`O ficheiro tem mais de ${MAX_LINHAS} linhas. Divida-o em vários ficheiros.`);

  const linhas: Celula[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const valores: Celula[] = [];
    for (let c = 1; c <= ws.columnCount; c++) valores.push(valorCelula(row.getCell(c).value));
    linhas[n - 1] = valores;
  });
  for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
  return linhas;
}

function valorCelula(v: unknown): Celula {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== "object") return v as Celula;
  const o = v as Record<string, unknown>;
  if ("formula" in o || "sharedFormula" in o || "result" in o) return valorCelula(o.result); // fórmula (resultado guardado)
  if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map(t => t.text).join("");
  if ("text" in o) return String(o.text); // hiperligação (ex.: email)
  if ("error" in o) return null;
  return String(v);
}
