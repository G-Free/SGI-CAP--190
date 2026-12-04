/** Secções de resumo (reutilizam os módulos existentes) e de administração técnica. */
import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, ExternalLink } from "lucide-react";
import { supabase, mensagemErro } from "../../lib/supabase";
import { useData } from "../../data/DataProvider";
import { dataHora, type Contexto } from "./tipos";

const ICONE = {
  ok: <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />,
  aviso: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />,
  erro: <XCircle className="w-4 h-4 text-red-600 shrink-0" />,
};

function Cartao({ titulo, children, accao }: { titulo: string; children: React.ReactNode; accao?: React.ReactNode }) {
  return (
    <section className="bg-white rounded-lg border border-zinc-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black text-zinc-900">{titulo}</h3>{accao}</div>
      {children}
    </section>
  );
}

const Linha = ({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) => (
  <div className="flex justify-between gap-4 text-xs py-1 border-b border-zinc-50"><span className="text-zinc-500">{rotulo}</span><span className="font-bold text-right">{valor}</span></div>
);

const Botao = ({ onClick, children, id }: { onClick: () => void; children: React.ReactNode; id?: string }) => (
  <button type="button" onClick={onClick} id={id} className="text-[11px] font-black text-red-700 hover:text-red-900 cursor-pointer">{children}</button>
);

export function ResumoAcessos({ ctx }: { ctx: Contexto }) {
  const [n, setN] = useState<{ contas: number; activas: number; semMfa: number } | null>(null);
  useEffect(() => {
    if (!ctx.user.permissoes.includes("utilizadores.gerir")) return;
    void supabase.rpc("listar_utilizadores").then(({ data }) => {
      const l = (data ?? []) as { activo: boolean; mfa_activo: boolean; exige_mfa: boolean }[];
      setN({ contas: l.length, activas: l.filter(x => x.activo).length, semMfa: l.filter(x => x.exige_mfa && !x.mfa_activo).length });
    });
  }, [ctx.user.permissoes]);
  return (
    <Cartao titulo="Utilizadores, perfis e permissões" accao={<Botao onClick={() => ctx.irPara("UTILIZADORES")} id="ir-utilizadores">Abrir gestão de utilizadores →</Botao>}>
      <p className="text-xs text-zinc-600">
        Contas, activação/desactivação, recuperação de acesso (repor palavra-passe e 2.º factor), perfis, funções e a matriz de
        permissões (RBAC) já existem no módulo Utilizadores e são reutilizados aqui. Cada perfil define se exige verificação em dois passos.
      </p>
      <Linha rotulo="Perfis de acesso" valor={ctx.perfis.length} />
      {n && <><Linha rotulo="Contas (activas)" valor={`${n.contas} (${n.activas})`} /><Linha rotulo="Contas sem 2.º factor que o exigem" valor={n.semMfa} /></>}
      <Linha rotulo="Política de palavras-passe e sessões" valor={<Botao onClick={() => ctx.abrirCategoria("seguranca")}>Segurança →</Botao>} />
      <Linha rotulo="Histórico de acessos e operações" valor={<Botao onClick={() => ctx.irPara("AUDITORIA")}>Auditoria →</Botao>} />
    </Cartao>
  );
}

export function ResumoNegocio({ ctx }: { ctx: Contexto }) {
  const { beneficiarios } = useData();
  return (
    <Cartao titulo="Regra de partilha das quotas" accao={<Botao onClick={() => ctx.irPara("QUOTAS")}>Editar em Quotas →</Botao>}>
      <p className="text-xs text-zinc-600">Editada no ecrã de Quotas (Distribuição de Receitas), com validação dos 100 % e com as percentagens guardadas em cada partilha mensal.</p>
      {beneficiarios.map(b => <React.Fragment key={b.id}><Linha rotulo={b.nome} valor={`${b.percentagem}%`} /></React.Fragment>)}
    </Cartao>
  );
}

export function ResumoComunicacoes({ ctx }: { ctx: Contexto }) {
  const [r, setR] = useState<{ canais: { canal: string; activo: boolean; modo_teste: boolean }[]; fornecedores: number; par: { hora_envio: number; janela_inicio: number; janela_fim: number; indicativo: string } | null; auto: number } | null>(null);
  useEffect(() => {
    void Promise.all([
      supabase.from("canais_comunicacao").select("canal,activo,modo_teste"),
      supabase.from("fornecedores_comunicacao").select("id"),
      supabase.from("parametros_notificacoes").select("hora_envio,janela_inicio,janela_fim,indicativo").maybeSingle(),
      supabase.from("modelos_notificacao").select("activo"),
    ]).then(([c, f, p, m]) => setR({
      canais: (c.data ?? []) as never, fornecedores: (f.data ?? []).length, par: p.data as never,
      auto: ((m.data ?? []) as { activo: boolean }[]).filter(x => x.activo).length,
    }));
  }, []);
  return (
    <Cartao titulo="Notificações e comunicações" accao={<Botao onClick={() => ctx.irPara("COMUNICACOES")} id="ir-comunicacoes">Abrir Comunicações →</Botao>}>
      <p className="text-xs text-zinc-600">SMS, Email e WhatsApp: canais e chaves API, fornecedores, mensagens automáticas (cobrança, aniversário, convites), horários, tentativas, histórico e estado de entrega são geridos no módulo Comunicações.</p>
      {r ? (
        <>
          {r.canais.map(c => <React.Fragment key={c.canal}><Linha rotulo={`Canal ${c.canal}`} valor={!c.activo ? "Desligado" : c.modo_teste ? "Activo (modo de teste)" : "Activo (envio real)"} /></React.Fragment>)}
          <Linha rotulo="Fornecedores registados" valor={r.fornecedores} />
          <Linha rotulo="Mensagens automáticas activas" valor={`${r.auto}/3`} />
          {r.par && <Linha rotulo="Envio diário / horário permitido" valor={`${String(r.par.hora_envio).padStart(2, "0")}:00 · ${r.par.janela_inicio}h–${r.par.janela_fim}h`} />}
        </>
      ) : <p className="text-xs text-zinc-400">Sem acesso ao resumo de comunicações (requer permissão de Comunicações).</p>}
    </Cartao>
  );
}

export function Regional({ ctx }: { ctx: Contexto }) {
  const [ind, setInd] = useState<string | null>(null);
  useEffect(() => { void supabase.from("parametros_notificacoes").select("indicativo").maybeSingle().then(({ data }) => setInd((data as { indicativo?: string } | null)?.indicativo ?? null)); }, []);
  return (
    <Cartao titulo="Idioma e regionalização">
      <p className="text-xs text-zinc-600">Nesta versão a aplicação funciona para Angola. Os valores abaixo estão fixos no código e são mostrados para referência; a tradução para outros idiomas fica para uma fase seguinte.</p>
      <Linha rotulo="País de operação" valor="Angola" />
      <Linha rotulo="Província / localidade" valor={`${ctx.metas.find(m => m.chave === "instituicao_provincia")?.valor ?? "—"} · ${ctx.metas.find(m => m.chave === "instituicao_local")?.valor ?? "—"}`} />
      <Linha rotulo="Idioma" valor="Português (pt-AO) — fixo" />
      <Linha rotulo="Fuso horário" valor="Africa/Luanda (UTC+1) — fixo" />
      <Linha rotulo="Moeda" valor="Kwanza (AOA, mostrado como AKZ) — fixo" />
      <Linha rotulo="Formato de data / hora" valor="dd/mm/aaaa · 24 h — fixo" />
      <Linha rotulo="Separador decimal" valor="vírgula — fixo" />
      <Linha rotulo="Indicativo telefónico" valor={ind ? <Botao onClick={() => ctx.irPara("COMUNICACOES")}>+{ind} (em Comunicações) →</Botao> : "—"} />
    </Cartao>
  );
}

interface Tarefa { nome: string; agenda: string; activa: boolean; ultima_execucao: string | null; ultimo_estado: string | null; ultima_mensagem: string | null }
interface Verificacao { verificacao: string; estado: "ok" | "aviso" | "erro"; detalhe: string }

export function useIntegridade() {
  const [itens, setItens] = useState<Verificacao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const verificar = useCallback(async () => {
    const { data, error } = await supabase.rpc("verificar_integridade");
    if (error) setErro(mensagemErro(error)); else { setErro(null); setItens((data ?? []) as Verificacao[]); }
  }, []);
  useEffect(() => { void verificar(); }, [verificar]);
  return { itens, erro, verificar };
}

export function Integracoes({ ctx }: { ctx: Contexto }) {
  const [tarefas, setTarefas] = useState<Tarefa[] | null>(null);
  const [canais, setCanais] = useState<{ canal: string; activo: boolean; modo_teste: boolean; segredo_definido: boolean; fornecedor: string }[]>([]);
  const [falhas, setFalhas] = useState<number | null>(null);
  const carregar = useCallback(async () => {
    const [t, c, f] = await Promise.all([
      supabase.rpc("tarefas_agendadas"),
      supabase.from("canais_comunicacao").select("canal,activo,modo_teste,segredo_definido,fornecedor"),
      supabase.from("mensagens").select("id", { count: "exact", head: true }).eq("estado", "FALHADA").gte("criado_em", new Date(Date.now() - 86400000).toISOString()),
    ]);
    setTarefas((t.data ?? []) as Tarefa[]);
    setCanais((c.data ?? []) as never);
    setFalhas(f.count ?? null);
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const ref = url?.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];

  return (
    <div className="space-y-4" id="integracoes">
      <Cartao titulo="Estado das ligações" accao={<button type="button" onClick={() => void carregar()} className="text-zinc-500 hover:text-zinc-900 cursor-pointer" aria-label="Actualizar"><RefreshCw className="w-4 h-4" /></button>}>
        <Linha rotulo="Base de dados e autenticação (Supabase)" valor={<span className="flex items-center gap-1">{ICONE.ok} Ligado{ref && ` · ${ref}`}</span>} />
        <Linha rotulo="Função de gestão de utilizadores" valor="gerir-utilizadores (Edge Function)" />
        <Linha rotulo="Função de envio de mensagens" valor="notificacoes (Edge Function)" />
        {canais.map(c => (
          <React.Fragment key={c.canal}>
            <Linha rotulo={`API ${c.canal}`} valor={<span className="flex items-center gap-1">{!c.activo ? ICONE.aviso : c.modo_teste ? ICONE.aviso : c.segredo_definido ? ICONE.ok : ICONE.erro}
              {!c.activo ? "desligado" : c.modo_teste ? `modo de teste (${c.fornecedor})` : c.segredo_definido ? `${c.fornecedor} · chave guardada` : `${c.fornecedor} · falta a chave`}</span>} />
          </React.Fragment>
        ))}
        {falhas !== null && <Linha rotulo="Mensagens falhadas nas últimas 24 h" valor={falhas} />}
        <p className="text-[11px] text-zinc-500">As chaves e tokens das APIs ficam só no servidor (nunca no código nem no navegador). Teste de conectividade de cada canal: Comunicações → Canais e APIs → «Testar».</p>
      </Cartao>
      <Cartao titulo="Tarefas agendadas">
        {tarefas && tarefas.length === 0 && <p className="text-xs text-zinc-500">Sem tarefas agendadas visíveis.</p>}
        {tarefas && tarefas.length > 0 && (
          <table className="w-full text-xs" id="tabela-tarefas">
            <thead><tr className="text-left text-[10px] uppercase text-zinc-500"><th className="py-1">Tarefa</th><th>Agenda (UTC)</th><th>Última execução</th><th>Estado</th></tr></thead>
            <tbody className="divide-y divide-zinc-100">
              {tarefas.map(t => (
                <tr key={t.nome}>
                  <td className="py-1.5 font-mono">{t.nome}</td><td className="font-mono">{t.agenda}</td><td>{dataHora(t.ultima_execucao)}</td>
                  <td className={t.ultimo_estado === "failed" ? "text-red-700 font-bold" : ""} title={t.ultima_mensagem ?? ""}>{!t.activa ? "inactiva" : t.ultimo_estado ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {ref && (
          <a href={`https://supabase.com/dashboard/project/${ref}/integrations/cron/jobs`} target="_blank" rel="noopener noreferrer" className="text-[11px] font-black text-zinc-600 hover:text-red-700 inline-flex items-center gap-1">
            Histórico completo no Supabase <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </Cartao>
    </div>
  );
}

export function ManutencaoTecnica({ ctx }: { ctx: Contexto }) {
  const { itens, erro, verificar } = useIntegridade();
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const ref = url?.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  return (
    <div className="space-y-4">
      <Cartao titulo="Versão">
        <Linha rotulo="Aplicação" valor={`${ctx.metas.find(m => m.chave === "app_nome")?.valor ?? "SGI"} v${__APP_VERSION__}`} />
        <Linha rotulo="Compilada em" valor={dataHora(__APP_BUILD__)} />
      </Cartao>
      <Cartao titulo="Verificação de integridade" accao={<button type="button" onClick={() => void verificar()} id="verificar-integridade" className="flex items-center gap-1 text-[11px] font-black text-zinc-600 hover:text-zinc-900 cursor-pointer"><RefreshCw className="w-3.5 h-3.5" /> Verificar</button>}>
        {erro && <p className="text-xs text-red-700 font-bold">{erro}</p>}
        <ul className="space-y-1.5" id="lista-integridade">
          {(itens ?? []).map(i => <li key={i.verificacao} className="flex items-start gap-2 text-xs">{ICONE[i.estado]}<span><strong>{i.verificacao}</strong> · <span className="text-zinc-600">{i.detalhe}</span></span></li>)}
        </ul>
      </Cartao>
      <Cartao titulo="Cópias de segurança">
        <p className="text-xs text-zinc-600">
          As cópias da base de dados são feitas automaticamente pelo Supabase (diárias, conforme o plano contratado) e restauradas no painel
          do Supabase. Por segurança, nenhuma operação destrutiva sobre a base de dados (apagar, restaurar, limpar) pode ser feita a partir
          da aplicação. Para uma cópia das configurações use «Histórico e aprovações → Exportar JSON».
        </p>
        {ref && (
          <a href={`https://supabase.com/dashboard/project/${ref}/database/backups/scheduled`} target="_blank" rel="noopener noreferrer" className="text-[11px] font-black text-zinc-600 hover:text-red-700 inline-flex items-center gap-1">
            Ver cópias no Supabase <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </Cartao>
    </div>
  );
}
