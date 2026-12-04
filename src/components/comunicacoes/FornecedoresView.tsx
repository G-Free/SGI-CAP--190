import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, ExternalLink, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { GUIAS, diasAteFim, guia } from "../../lib/fornecedoresCatalogo";
import { EMAIL_RE } from "../../lib/validation";
import type { CanalComunicacao, CanalConfig, FornecedorComunicacao } from "../../types";
import type { Notify } from "./ComunicacoesView";

const NOME_CANAL: Record<CanalComunicacao, string> = { SMS: "SMS", EMAIL: "Email", WHATSAPP: "WhatsApp" };
const COR_ESTADO: Record<string, string> = {
  "Em avaliação": "bg-blue-100 text-blue-800", Activo: "bg-green-100 text-green-800",
  Suspenso: "bg-amber-100 text-amber-800", Encerrado: "bg-zinc-200 text-zinc-600",
};

type Rascunho = Omit<FornecedorComunicacao, "id"> & { id?: string };

const vazio = (): Rascunho => ({
  nome: "", tipo_api: "africastalking", canais: ["SMS"], estado: "Em avaliação",
  razao_social: "", nif: "", pais: "", morada: "", site: "",
  contacto_nome: "", contacto_email: "", contacto_telefone: "", suporte_email: "", suporte_telefone: "",
  numero_contrato: "", plano: "", modalidade: "Pré-pago", data_inicio: null, data_fim: null, moeda: "AOA",
  custo_sms: null, custo_email: null, custo_whatsapp: null, orcamento_mensal: null,
  conta_identificador: "", remetentes_aprovados: "", url_painel: "", url_documentacao: "", observacoes: "",
});

/** Validação antes de gravar (a base de dados volta a verificar). */
export function validarFornecedor(f: Rascunho): string[] {
  const e: string[] = [];
  if (f.nome.trim().length < 2) e.push("Indique o nome do fornecedor.");
  const g = guia(f.tipo_api);
  if (!g) e.push("Escolha o tipo de API.");
  if (f.canais.length === 0) e.push("Escolha pelo menos um canal.");
  if (g && f.canais.some(c => !g.canais.includes(c))) e.push(`${g.nome} não suporta: ${f.canais.filter(c => !g.canais.includes(c)).join(", ")}.`);
  for (const [k, rot] of [["contacto_email", "Email do contacto"], ["suporte_email", "Email de suporte"]] as const) {
    if (f[k] && !EMAIL_RE.test(f[k].trim())) e.push(`${rot} inválido.`);
  }
  if (f.data_inicio && f.data_fim && f.data_fim < f.data_inicio) e.push("O fim do contrato tem de ser depois do início.");
  for (const k of ["custo_sms", "custo_email", "custo_whatsapp", "orcamento_mensal"] as const) {
    if (f[k] !== null && (!Number.isFinite(f[k]) || (f[k] as number) < 0)) e.push("Custos e orçamento têm de ser números positivos.");
  }
  for (const k of ["site", "url_painel", "url_documentacao"] as const) {
    if (f[k] && !/^https:\/\//i.test(f[k].trim())) e.push("Os endereços web devem começar por https://.");
  }
  return Array.from(new Set(e));
}

// Fora do formulário: um componente definido dentro dele seria recriado a cada
// tecla e os campos perderiam o foco.
function Seccao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="border border-zinc-200 rounded-lg p-4">
      <legend className="px-1 text-[11px] font-black uppercase tracking-wider text-red-700">{titulo}</legend>
      <div className="grid sm:grid-cols-2 gap-3">{children}</div>
    </fieldset>
  );
}

function Formulario({ inicial, onFechar, onGuardado, onAddNotification }: {
  inicial: Rascunho; onFechar: () => void; onGuardado: () => void; onAddNotification: Notify;
}) {
  const [f, setF] = useState<Rascunho>(inicial);
  const [erros, setErros] = useState<string[]>([]);
  const [aGuardar, setAGuardar] = useState(false);
  const g = guia(f.tipo_api);
  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setF(x => ({ ...x, [k]: v }));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

  const mudarTipo = (tipo: string) => {
    const ng = guia(tipo)!;
    setF(x => {
      const ant = guia(x.tipo_api);
      // Substitui só os valores vazios ou os que vieram do tipo anterior.
      const auto = (actual: string, antigo: string | undefined, novo: string) => (!actual || actual === antigo ? novo : actual);
      return {
        ...x, tipo_api: tipo,
        canais: x.canais.filter(c => ng.canais.includes(c)).length ? x.canais.filter(c => ng.canais.includes(c)) : [ng.canais[0]],
        site: auto(x.site, ant?.site, ng.site),
        url_painel: auto(x.url_painel, ant?.painel, ng.painel),
        url_documentacao: auto(x.url_documentacao, ant?.documentacao, ng.documentacao),
        nome: auto(x.nome, ant && `${ant.nome} — CAP-190`, `${ng.nome} — CAP-190`),
      };
    });
  };
  useEffect(() => {
    if (inicial.id || inicial.site) return;
    const g0 = guia(inicial.tipo_api)!;
    setF(x => ({ ...x, site: g0.site, url_painel: g0.painel, url_documentacao: g0.documentacao, nome: x.nome || `${g0.nome} — CAP-190` }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = async () => {
    const e = validarFornecedor(f);
    setErros(e);
    if (e.length) return;
    setAGuardar(true);
    const { id, ...dados } = f;
    const limpo = Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
    const { error } = await supabase.rpc("guardar_fornecedor", { p_id: id ?? null, p_dados: limpo });
    setAGuardar(false);
    if (error) { setErros([mensagemErro(error)]); return; }
    onAddNotification({ type: "success", title: "Fornecedor guardado", message: f.nome });
    onGuardado();
    onFechar();
  };

  const inp = "w-full text-xs font-semibold border border-zinc-300 rounded-lg px-3 py-2 bg-white";
  const lbl = "block text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-1";
  const Campo = ({ k, rot, tipo = "text", ph }: { k: keyof Rascunho; rot: string; tipo?: string; ph?: string }) => (
    <div>
      <label className={lbl} htmlFor={`forn-${String(k)}`}>{rot}</label>
      <input id={`forn-${String(k)}`} type={tipo} className={inp} placeholder={ph} value={(f[k] as string | number | null) ?? ""}
        onChange={e => set(k, (tipo === "number" ? num(e.target.value) : tipo === "date" ? (e.target.value || null) : e.target.value) as never)} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" id="modal-fornecedor">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100">
          <h3 className="text-sm font-black uppercase tracking-wider">{f.id ? "Editar fornecedor" : "Registar fornecedor"}</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="text-zinc-400 hover:text-zinc-900 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <Seccao titulo="Identificação">
            <div>
              <label className={lbl} htmlFor="forn-tipo">Tipo de API *</label>
              <select id="forn-tipo" className={inp} value={f.tipo_api} onChange={e => mudarTipo(e.target.value)}>
                {GUIAS.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </div>
            {Campo({ k: "nome", rot: "Nome (como aparece no SGI) *", ph: "ex.: Africa's Talking — CAP-190" })}
            <div>
              <span className={lbl}>Canais *</span>
              <div className="flex gap-3 pt-1">
                {g?.canais.map(c => (
                  <label key={c} className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input type="checkbox" checked={f.canais.includes(c)} id={`forn-canal-${c.toLowerCase()}`}
                      onChange={() => set("canais", f.canais.includes(c) ? f.canais.filter(x => x !== c) : [...f.canais, c])} />
                    {NOME_CANAL[c]}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className={lbl} htmlFor="forn-estado">Estado</label>
              <select id="forn-estado" className={inp} value={f.estado} onChange={e => set("estado", e.target.value as Rascunho["estado"])}>
                {["Em avaliação", "Activo", "Suspenso", "Encerrado"].map(x => <option key={x}>{x}</option>)}
              </select>
            </div>
            {g && <p className="sm:col-span-2 text-[11px] text-zinc-500">{g.resumo}</p>}
          </Seccao>

          <Seccao titulo="Empresa">
            {Campo({ k: "razao_social", rot: "Razão social" })}
            {Campo({ k: "nif", rot: "NIF / n.º fiscal" })}
            {Campo({ k: "pais", rot: "País" })}
            {Campo({ k: "site", rot: "Site", ph: "https://" })}
            <div className="sm:col-span-2">{Campo({ k: "morada", rot: "Morada" })}</div>
          </Seccao>

          <Seccao titulo="Contactos">
            {Campo({ k: "contacto_nome", rot: "Gestor de conta / comercial" })}
            {Campo({ k: "contacto_email", rot: "Email do contacto", tipo: "email" })}
            {Campo({ k: "contacto_telefone", rot: "Telefone do contacto" })}
            {Campo({ k: "suporte_email", rot: "Email de suporte técnico", tipo: "email" })}
            {Campo({ k: "suporte_telefone", rot: "Telefone de suporte" })}
          </Seccao>

          <Seccao titulo="Contrato e custos">
            {Campo({ k: "numero_contrato", rot: "N.º do contrato / cliente" })}
            {Campo({ k: "plano", rot: "Plano contratado" })}
            <div>
              <label className={lbl} htmlFor="forn-modalidade">Modalidade</label>
              <select id="forn-modalidade" className={inp} value={f.modalidade} onChange={e => set("modalidade", e.target.value as Rascunho["modalidade"])}>
                {["Pré-pago", "Pós-pago", "Gratuito/teste"].map(x => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl} htmlFor="forn-moeda">Moeda</label>
              <select id="forn-moeda" className={inp} value={f.moeda} onChange={e => set("moeda", e.target.value as Rascunho["moeda"])}>
                {["AOA", "USD", "EUR"].map(x => <option key={x}>{x}</option>)}
              </select>
            </div>
            {Campo({ k: "data_inicio", rot: "Início do contrato", tipo: "date" })}
            {Campo({ k: "data_fim", rot: "Fim / renovação", tipo: "date" })}
            {f.canais.includes("SMS") && Campo({ k: "custo_sms", rot: `Custo por SMS (${f.moeda})`, tipo: "number" })}
            {f.canais.includes("EMAIL") && Campo({ k: "custo_email", rot: `Custo por email (${f.moeda})`, tipo: "number" })}
            {f.canais.includes("WHATSAPP") && Campo({ k: "custo_whatsapp", rot: `Custo por mensagem WhatsApp (${f.moeda})`, tipo: "number" })}
            {Campo({ k: "orcamento_mensal", rot: `Orçamento mensal (${f.moeda})`, tipo: "number" })}
          </Seccao>

          <Seccao titulo="Dados técnicos">
            <div className="sm:col-span-2">{Campo({ k: "conta_identificador", rot: g?.conta.rotulo ?? "Identificador da conta" })}</div>
            <div className="sm:col-span-2">{Campo({ k: "remetentes_aprovados", rot: `Remetentes aprovados — ${g?.remetente ?? ""}`, ph: "separe por vírgulas" })}</div>
            {Campo({ k: "url_painel", rot: "Painel do fornecedor", ph: "https://" })}
            {Campo({ k: "url_documentacao", rot: "Documentação da API", ph: "https://" })}
            <p className="sm:col-span-2 text-[11px] text-zinc-500">
              A chave secreta ({g?.chave ?? "API key"}) não se guarda aqui: cola-se em «Canais e APIs», onde fica guardada só no servidor (nunca é mostrada de novo).
            </p>
          </Seccao>

          <div>
            <label className={lbl} htmlFor="forn-observacoes">Observações</label>
            <textarea id="forn-observacoes" className={`${inp} h-20`} maxLength={2000} value={f.observacoes} onChange={e => set("observacoes", e.target.value)} />
          </div>
          {erros.length > 0 && (
            <ul className="text-xs font-bold text-red-700 space-y-0.5" role="alert" id="forn-erros">{erros.map(e => <li key={e}>{e}</li>)}</ul>
          )}
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-zinc-100">
          <button type="button" onClick={onFechar} className="px-4 py-2 text-xs font-black bg-zinc-100 rounded-lg cursor-pointer">Cancelar</button>
          <button type="button" onClick={() => void guardar()} disabled={aGuardar} id="forn-guardar"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer">
            {aGuardar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

export function FornecedoresView({ fornecedores, canais, editavel, onGuardado, onAddNotification }: {
  fornecedores: FornecedorComunicacao[]; canais: CanalConfig[]; editavel: boolean; onGuardado: () => void; onAddNotification: Notify;
}) {
  const [aEditar, setAEditar] = useState<Rascunho | null>(null);
  const [custos, setCustos] = useState<Record<string, { enviadas: number; custo: number; moeda: string }>>({});
  const agora = new Date();

  useEffect(() => {
    void supabase.rpc("custos_fornecedores", { p_ano: agora.getFullYear(), p_mes: agora.getMonth() + 1 }).then(({ data }) => {
      const r: Record<string, { enviadas: number; custo: number; moeda: string }> = {};
      ((data ?? []) as { fornecedor_id: string; enviadas: number; custo: number; moeda: string }[]).forEach(x => {
        const a = r[x.fornecedor_id] ?? { enviadas: 0, custo: 0, moeda: x.moeda };
        r[x.fornecedor_id] = { enviadas: a.enviadas + Number(x.enviadas), custo: a.custo + Number(x.custo), moeda: x.moeda };
      });
      setCustos(r);
    });
  }, [fornecedores]); // eslint-disable-line react-hooks/exhaustive-deps

  const usoPorFornecedor = useMemo(() => {
    const m: Record<string, CanalComunicacao[]> = {};
    canais.forEach(c => { if (c.fornecedor_id) (m[c.fornecedor_id] ??= []).push(c.canal); });
    return m;
  }, [canais]);

  const eliminar = async (f: FornecedorComunicacao) => {
    const { error } = await supabase.rpc("eliminar_fornecedor", { p_id: f.id });
    if (error) onAddNotification({ type: "error", title: "Não eliminado", message: mensagemErro(error) });
    else { onAddNotification({ type: "success", title: "Fornecedor eliminado", message: f.nome }); onGuardado(); }
  };

  const fmt = (v: number, moeda: string) => `${v.toLocaleString("pt-AO", { maximumFractionDigits: 2 })} ${moeda}`;

  return (
    <div className="space-y-4" id="fornecedores-view">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-600 max-w-3xl">
          Registe aqui cada fornecedor (empresa, contactos, contrato, custos e dados técnicos). Depois, em «Canais e APIs», escolha que
          fornecedor serve cada canal e cole a chave. O separador «Configuração» tem o guia passo a passo de cada fornecedor.
        </p>
        {editavel && (
          <button type="button" onClick={() => setAEditar(vazio())} id="novo-fornecedor-btn"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer">
            <Plus className="w-4 h-4 text-yellow-400" /> Registar fornecedor
          </button>
        )}
      </div>

      {fornecedores.length === 0 && (
        <div className="bg-white border border-dashed border-zinc-300 rounded-lg p-8 text-center text-xs font-bold text-zinc-500" id="sem-fornecedores">
          Ainda não há fornecedores registados. Enquanto não houver, os canais funcionam só em modo de teste.
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {fornecedores.map(f => {
          const dias = diasAteFim(f.data_fim);
          const c = custos[f.id];
          const acimaOrcamento = c && f.orcamento_mensal !== null && c.custo > f.orcamento_mensal;
          return (
            <div key={f.id} className="bg-white rounded-lg border border-zinc-200 shadow-sm p-5 space-y-3" id={`fornecedor-${f.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2"><Building2 className="w-4 h-4 text-red-700" /> {f.nome}</h3>
                  <p className="text-[11px] text-zinc-500 font-semibold">{guia(f.tipo_api)?.nome} · {f.canais.map(x => NOME_CANAL[x]).join(", ")}
                    {f.razao_social && ` · ${f.razao_social}`}</p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase whitespace-nowrap ${COR_ESTADO[f.estado]}`}>{f.estado}</span>
              </div>
              {dias !== null && dias <= 30 && f.estado !== "Encerrado" && (
                <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> {dias < 0 ? `Contrato terminou há ${-dias} dia(s).` : `Contrato termina em ${dias} dia(s).`}
                </p>
              )}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                <dt className="text-zinc-500">Contacto</dt><dd className="font-bold truncate">{f.contacto_nome || "—"} {f.contacto_email && `· ${f.contacto_email}`}</dd>
                <dt className="text-zinc-500">Suporte</dt><dd className="font-bold truncate">{[f.suporte_email, f.suporte_telefone].filter(Boolean).join(" · ") || "—"}</dd>
                <dt className="text-zinc-500">Contrato</dt><dd className="font-bold">{f.numero_contrato || "—"} · {f.modalidade}{f.plano && ` · ${f.plano}`}</dd>
                <dt className="text-zinc-500">Vigência</dt><dd className="font-bold">{f.data_inicio ?? "—"} → {f.data_fim ?? "—"}</dd>
                <dt className="text-zinc-500">Custos</dt>
                <dd className="font-bold">{[
                  f.custo_sms !== null && `SMS ${fmt(f.custo_sms, f.moeda)}`,
                  f.custo_email !== null && `Email ${fmt(f.custo_email, f.moeda)}`,
                  f.custo_whatsapp !== null && `WhatsApp ${fmt(f.custo_whatsapp, f.moeda)}`,
                ].filter(Boolean).join(" · ") || "—"}</dd>
                <dt className="text-zinc-500">Este mês</dt>
                <dd className={`font-bold ${acimaOrcamento ? "text-red-700" : ""}`}>
                  {c ? `${c.enviadas} enviada(s) · ${fmt(c.custo, c.moeda)}` : "0 enviadas"}
                  {f.orcamento_mensal !== null && ` / orçamento ${fmt(f.orcamento_mensal, f.moeda)}`}
                </dd>
                <dt className="text-zinc-500">Usado em</dt><dd className="font-bold">{usoPorFornecedor[f.id]?.map(x => NOME_CANAL[x]).join(", ") || "nenhum canal"}</dd>
                <dt className="text-zinc-500">Conta</dt><dd className="font-mono truncate">{f.conta_identificador || "—"}</dd>
              </dl>
              <div className="flex items-center justify-between pt-1">
                <div className="flex gap-3 text-[11px] font-bold">
                  {f.url_painel && <a href={f.url_painel} target="_blank" rel="noopener noreferrer" className="text-zinc-600 hover:text-red-700 flex items-center gap-1">Painel <ExternalLink className="w-3 h-3" /></a>}
                  {f.url_documentacao && <a href={f.url_documentacao} target="_blank" rel="noopener noreferrer" className="text-zinc-600 hover:text-red-700 flex items-center gap-1">Documentação <ExternalLink className="w-3 h-3" /></a>}
                </div>
                {editavel && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setAEditar({ ...f })} aria-label={`Editar ${f.nome}`} id={`editar-fornecedor-${f.id}`}
                      className="text-zinc-500 hover:text-zinc-900 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                    <button type="button" onClick={() => void eliminar(f)} aria-label={`Eliminar ${f.nome}`}
                      className="text-zinc-500 hover:text-red-700 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {aEditar && <Formulario inicial={aEditar} onFechar={() => setAEditar(null)} onGuardado={onGuardado} onAddNotification={onAddNotification} />}
    </div>
  );
}
