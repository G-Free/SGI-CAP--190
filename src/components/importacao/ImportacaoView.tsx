/**
 * Módulo «Importar» (temporário, para a carga inicial da base de dados).
 *  1. Descarregar o modelo Excel (militantes ou quotas)
 *  2. Carregar o ficheiro preenchido → validação linha a linha
 *  3. Rever a pré-visualização e importar as linhas válidas
 * A gravação passa pelas mesmas regras (RLS e restrições) do registo manual.
 */
import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X, XCircle } from "lucide-react";
import { useData, type ResultadoImportacao } from "../../data/DataProvider";
import { usePode } from "../../auth/sessao";
import { useListaReferencia } from "../../config/ConfigProvider";
import { CARGOS } from "../../lib/importacao";
import { prepararMilitantes, prepararQuotas, type LinhaPreparada } from "../../lib/importacao";
import { gerarModeloMilitantes, gerarModeloQuotas, lerFicheiro, type TipoImportacao } from "../../lib/modelosExcel";
import { buildCsv, downloadCsv } from "../../lib/csv";
import { todayISO } from "../../lib/dates";
import type { UserSession } from "../../types";

type Notify = (n: { type: "success" | "info" | "warning" | "error"; title: string; message: string }) => void;

interface Props {
  userSession: UserSession;
  onAddNotification: Notify;
}

interface Analise {
  ficheiro: string;
  tipo: TipoImportacao;
  resultados: LinhaPreparada<unknown>[];
}

const POR_PAGINA = 100;

export function ImportacaoView({ onAddNotification }: Props) {
  const data = useData();
  const pode = usePode();
  const cargos = useListaReferencia("cargos", CARGOS);
  const tipos = useMemo(
    () => (["militantes", "quotas"] as TipoImportacao[]).filter(t => pode(t === "militantes" ? "militantes.editar" : "quotas.registar")),
    [pode],
  );
  const [tipo, setTipo] = useState<TipoImportacao>(tipos[0] ?? "militantes");
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [erroFicheiro, setErroFicheiro] = useState<string | null>(null);
  const [aLer, setALer] = useState(false);
  const [aGravar, setAGravar] = useState(false);
  const [aGerar, setAGerar] = useState(false);
  const [resultado, setResultado] = useState<(ResultadoImportacao & { tipo: TipoImportacao }) | null>(null);
  const [filtro, setFiltro] = useState<"TODAS" | "VALIDAS" | "ERROS">("TODAS");
  const [pagina, setPagina] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const validas = analise?.resultados.filter(r => r.dados) ?? [];
  const comErro = analise?.resultados.filter(r => !r.dados) ?? [];
  const visiveis = (analise?.resultados ?? []).filter(r => filtro === "TODAS" || (filtro === "VALIDAS" ? r.dados : !r.dados));
  const paginas = Math.max(1, Math.ceil(visiveis.length / POR_PAGINA));

  const limpar = () => {
    setAnalise(null);
    setErroFicheiro(null);
    setResultado(null);
    setPagina(0);
    setFiltro("TODAS");
    if (inputRef.current) inputRef.current.value = "";
  };

  const mudarTipo = (t: TipoImportacao) => {
    setTipo(t);
    limpar();
  };

  const descarregarModelo = async () => {
    setAGerar(true);
    try {
      if (tipo === "militantes") await gerarModeloMilitantes(cargos);
      else await gerarModeloQuotas(data.militants);
    } catch (e) {
      onAddNotification({ type: "error", title: "Erro ao gerar o modelo", message: (e as Error).message });
    } finally {
      setAGerar(false);
    }
  };

  const analisar = async (f: File | undefined) => {
    if (!f) return;
    setErroFicheiro(null);
    setResultado(null);
    setALer(true);
    try {
      const linhas = await lerFicheiro(f, tipo);
      const prep = tipo === "militantes"
        ? prepararMilitantes(linhas, data.militants.concat(data.militantesEliminados))
        : prepararQuotas(linhas, data.militants, data.payments, todayISO());
      if (prep.faltam.length) {
        setAnalise(null);
        setErroFicheiro(`Faltam colunas obrigatórias: ${prep.faltam.join(", ")}. Use o modelo descarregado nesta página.`);
      } else if (prep.resultados.length === 0) {
        setAnalise(null);
        setErroFicheiro("O ficheiro não tem linhas preenchidas.");
      } else {
        setAnalise({ ficheiro: f.name, tipo, resultados: prep.resultados as LinhaPreparada<unknown>[] });
        setPagina(0);
        setFiltro(prep.resultados.some(r => !r.dados) ? "ERROS" : "TODAS");
      }
    } catch (e) {
      setAnalise(null);
      setErroFicheiro((e as Error).message);
    } finally {
      setALer(false);
    }
  };

  const importar = async () => {
    if (!analise || validas.length === 0) return;
    setAGravar(true);
    try {
      const linhas = validas.map(r => ({ linha: r.linha, dados: r.dados as never }));
      const res = analise.tipo === "militantes" ? await data.importarMilitantes(linhas) : await data.importarQuotas(linhas);
      setResultado({ ...res, tipo: analise.tipo });
      setAnalise(null);
      if (inputRef.current) inputRef.current.value = "";
      onAddNotification({
        type: res.falhas.length ? "warning" : "success",
        title: "Importação concluída",
        message: `${res.gravados} ${analise.tipo} gravados${res.falhas.length ? `, ${res.falhas.length} recusados pela base de dados` : ""}.`,
      });
    } catch (e) {
      onAddNotification({ type: "error", title: "Erro na importação", message: (e as Error).message });
    } finally {
      setAGravar(false);
    }
  };

  const exportarErros = () => {
    const linhas: unknown[][] = [];
    comErro.forEach(r => linhas.push([r.linha, r.resumo, r.erros.join(" | ")]));
    resultado?.falhas.forEach(f => linhas.push([f.linha, "", f.erro]));
    downloadCsv(`erros_importacao_${tipo}.csv`, buildCsv(["Linha do Excel", "Registo", "Erros"], linhas));
  };

  if (tipos.length === 0) {
    return <p className="p-6 text-sm font-bold text-zinc-500">O seu perfil não pode gravar militantes nem quotas.</p>;
  }

  return (
    <div className="space-y-6" id="importacao-view">
      <div>
        <h2 className="text-xl font-black text-zinc-900 uppercase tracking-tight flex items-center gap-2">
          <FileSpreadsheet className="w-6 h-6 text-red-700" /> Importar dados (Excel)
        </h2>
        <p className="text-xs font-semibold text-zinc-500 mt-1">
          Carga inicial de militantes e do registo financeiro de quotas. Módulo temporário: o Administrador pode desligá-lo
          retirando a permissão «Importar» na matriz de permissões.
        </p>
      </div>

      <div className="flex gap-1 border-b border-zinc-200">
        {tipos.map(t => (
          <button key={t} type="button" onClick={() => mudarTipo(t)} id={`importar-tipo-${t}`}
            className={`px-4 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer ${
              tipo === t ? "border-red-700 text-red-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}>
            {t === "militantes" ? "Militantes" : "Quotas (registo financeiro)"}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-3">
          <p className="text-[10px] font-black text-red-700 uppercase tracking-widest">Passo 1</p>
          <h3 className="text-sm font-black text-zinc-900">Descarregar o modelo</h3>
          <p className="text-xs text-zinc-600">
            {tipo === "militantes"
              ? "Folha com as colunas do cadastro, listas pendentes (estado, género, cargo, registo eleitoral) e uma folha de instruções."
              : `Folha de quotas com mês em lista e a lista dos ${data.militants.length} militantes registados, para escolher o Nº de Cartão.`}
          </p>
          {tipo === "quotas" && data.militants.length === 0 && (
            <p className="text-xs font-bold text-amber-700">Ainda não há militantes registados: importe primeiro os militantes.</p>
          )}
          <button type="button" onClick={() => void descarregarModelo()} disabled={aGerar} id="descarregar-modelo-btn"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 disabled:opacity-50 cursor-pointer">
            {aGerar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Modelo de {tipo} (.xlsx)
          </button>
        </div>

        <div className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-3">
          <p className="text-[10px] font-black text-red-700 uppercase tracking-widest">Passo 2</p>
          <h3 className="text-sm font-black text-zinc-900">Carregar o ficheiro preenchido</h3>
          <p className="text-xs text-zinc-600">Ficheiro .xlsx até 5 MB e 5000 linhas. Nada é gravado antes de confirmar.</p>
          <label className={`flex items-center justify-center gap-2 px-4 py-6 border-2 border-dashed rounded-lg text-xs font-black cursor-pointer ${
            aLer ? "border-zinc-200 text-zinc-400" : "border-zinc-300 text-zinc-600 hover:border-red-700 hover:text-red-700"}`}>
            {aLer ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {aLer ? "A validar…" : "Escolher ficheiro Excel"}
            <input ref={inputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only" id="ficheiro-importacao" disabled={aLer || aGravar}
              onChange={e => void analisar(e.target.files?.[0])} />
          </label>
          {erroFicheiro && (
            <p className="text-xs font-bold text-red-700 flex items-start gap-1.5" role="alert" id="erro-ficheiro">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {erroFicheiro}
            </p>
          )}
        </div>
      </div>

      {resultado && (
        <div className={`rounded-lg border p-4 flex items-start justify-between gap-4 ${
          resultado.falhas.length ? "border-amber-300 bg-amber-50" : "border-green-300 bg-green-50"}`} id="resultado-importacao">
          <div className="text-xs">
            <p className="font-black text-zinc-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-green-700" /> {resultado.gravados} {resultado.tipo} gravados com sucesso.
            </p>
            {resultado.falhas.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-amber-800 font-semibold">
                {resultado.falhas.slice(0, 20).map(f => <li key={f.linha}>Linha {f.linha}: {f.erro}</li>)}
                {resultado.falhas.length > 20 && <li>… e mais {resultado.falhas.length - 20} (descarregue o CSV).</li>}
              </ul>
            )}
          </div>
          <div className="flex gap-2 shrink-0">
            {resultado.falhas.length > 0 && (
              <button type="button" onClick={exportarErros} className="px-3 py-1.5 text-[11px] font-black border border-amber-400 rounded-lg bg-white cursor-pointer">
                Erros (CSV)
              </button>
            )}
            <button type="button" onClick={limpar} aria-label="Fechar" className="text-zinc-500 hover:text-zinc-900 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {analise && (
        <div className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden" id="pre-visualizacao">
          <div className="p-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-black text-red-700 uppercase tracking-widest">Passo 3 — Rever e importar</p>
              <p className="text-xs font-bold text-zinc-700 mt-1">
                {analise.ficheiro}: <span className="text-green-700" id="contagem-validas">{validas.length} {validas.length === 1 ? "válida" : "válidas"}</span>
                {" · "}<span className={comErro.length ? "text-red-700" : "text-zinc-400"} id="contagem-erros">{comErro.length} com {comErro.length === 1 ? "erro" : "erros"}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {comErro.length > 0 && (
                <button type="button" onClick={exportarErros}
                  className="px-3 py-2 text-xs font-black text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
                  Erros (CSV)
                </button>
              )}
              <button type="button" onClick={limpar}
                className="px-3 py-2 text-xs font-black text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
                Cancelar
              </button>
              <button type="button" onClick={() => void importar()} disabled={aGravar || validas.length === 0} id="confirmar-importacao-btn"
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg shadow-sm disabled:opacity-50 cursor-pointer">
                {aGravar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-yellow-400" />}
                {aGravar ? "A gravar…" : `Importar ${validas.length} linha${validas.length === 1 ? "" : "s"} válida${validas.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
          {comErro.length > 0 && validas.length > 0 && (
            <p className="px-4 py-2 text-[11px] font-semibold text-amber-800 bg-amber-50 border-b border-amber-100">
              As linhas com erros não serão gravadas. Pode corrigi-las no Excel e importar o ficheiro de novo: as já gravadas serão recusadas como repetidas.
            </p>
          )}
          <div className="flex gap-1 px-4 pt-3">
            {(["TODAS", "VALIDAS", "ERROS"] as const).map(f => (
              <button key={f} type="button" onClick={() => { setFiltro(f); setPagina(0); }}
                className={`px-3 py-1 text-[10px] font-black uppercase rounded-full cursor-pointer ${
                  filtro === f ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"}`}>
                {f === "TODAS" ? "Todas" : f === "VALIDAS" ? "Válidas" : "Com erros"}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs mt-2" id="tabela-pre-visualizacao">
              <thead className="bg-zinc-950 text-white text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="text-left py-2.5 px-4 w-20">Linha</th>
                  <th className="text-left py-2.5 px-4 w-24">Estado</th>
                  <th className="text-left py-2.5 px-4">Registo</th>
                  <th className="text-left py-2.5 px-4">Problemas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visiveis.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map(r => (
                  <tr key={r.linha} className={r.dados ? "" : "bg-red-50/50"}>
                    <td className="py-2 px-4 font-mono text-zinc-500">{r.linha}</td>
                    <td className="py-2 px-4">
                      {r.dados
                        ? <span className="inline-flex items-center gap-1 text-green-700 font-black"><CheckCircle2 className="w-3.5 h-3.5" /> OK</span>
                        : <span className="inline-flex items-center gap-1 text-red-700 font-black"><XCircle className="w-3.5 h-3.5" /> Erro</span>}
                    </td>
                    <td className="py-2 px-4 font-bold text-zinc-800">{r.resumo}</td>
                    <td className="py-2 px-4 text-red-700 font-semibold">{r.erros.join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {paginas > 1 && (
            <div className="flex items-center justify-end gap-2 p-3 text-xs font-bold text-zinc-600">
              <button type="button" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)} className="px-2 py-1 border rounded disabled:opacity-40 cursor-pointer">‹</button>
              Página {pagina + 1} de {paginas}
              <button type="button" disabled={pagina >= paginas - 1} onClick={() => setPagina(p => p + 1)} className="px-2 py-1 border rounded disabled:opacity-40 cursor-pointer">›</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
