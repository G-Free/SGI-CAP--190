/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Header } from "./components/Header";
import { Sidebar } from "./components/Sidebar";
import { AuthGate, AlterarPasswordModal } from "./auth/AuthGate";
import { DataProvider, useData, type NovaQuotaInput } from "./data/DataProvider";
import { supabaseConfigured } from "./lib/supabase";
import { MONTHS_FULL } from "./lib/dates";
import { tabsPermitidas } from "./lib/permissoes";
import { SessaoProvider } from "./auth/sessao";
import { ConfigProvider, ConfigSessaoProvider, useConfigContexto, useConfiguracoes } from "./config/ConfigProvider";
import { config } from "./lib/configRuntime";
import type { ActiveTab, AppNotification, Militante, UserSession } from "./types";

// Divisão de código: cada módulo é carregado só quando é aberto.
const DashboardView = lazy(() => import("./components/DashboardView").then(m => ({ default: m.DashboardView })));
const MilitantesView = lazy(() => import("./components/MilitantesView").then(m => ({ default: m.MilitantesView })));
const QuotasView = lazy(() => import("./components/QuotasView").then(m => ({ default: m.QuotasView })));
const IndicadoresView = lazy(() => import("./components/IndicadoresView").then(m => ({ default: m.IndicadoresView })));
const CrescimentoView = lazy(() => import("./components/CrescimentoView").then(m => ({ default: m.CrescimentoView })));
const RelatoriosView = lazy(() => import("./components/RelatoriosView").then(m => ({ default: m.RelatoriosView })));
const InstrucoesView = lazy(() => import("./components/InstrucoesView").then(m => ({ default: m.InstrucoesView })));
const PlaneamentoView = lazy(() => import("./components/PlaneamentoView").then(m => ({ default: m.PlaneamentoView })));
const UtilizadoresView = lazy(() => import("./components/utilizadores/UtilizadoresView").then(m => ({ default: m.UtilizadoresView })));
const ImportacaoView = lazy(() => import("./components/importacao/ImportacaoView").then(m => ({ default: m.ImportacaoView })));
const ComunicacoesView = lazy(() => import("./components/comunicacoes/ComunicacoesView").then(m => ({ default: m.ComunicacoesView })));
const ConfiguracoesView = lazy(() => import("./components/configuracoes/ConfiguracoesView").then(m => ({ default: m.ConfiguracoesView })));
const AuditoriaView = lazy(() => import("./components/auditoria/AuditoriaView").then(m => ({ default: m.AuditoriaView })));

type NotifType = AppNotification["type"];


const formatAKZ = (val: number) =>
  new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", maximumFractionDigits: 0 })
    .format(val).replace("Kz", "AKZ").trim();

export default function App() {
  return (
    <ConfigProvider>
      <Aplicacao />
    </ConfigProvider>
  );
}

/** Tema escolhido pelo utilizador ou, se nunca escolheu, o predefinido na Central de Configurações. */
function temaInicial(): "light" | "dark" {
  try {
    const guardado = localStorage.getItem("mpla_theme");
    if (guardado === "dark" || guardado === "light") return guardado;
  } catch { /* ignorar */ }
  const p = config("tema_predefinido");
  if (p === "escuro") return "dark";
  if (p === "automatico" && typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) return "dark";
  return "light";
}

function Aplicacao() {
  const { carregado: configCarregada } = useConfigContexto();
  const [theme, setTheme] = useState<"light" | "dark">(temaInicial);
  useEffect(() => { if (configCarregada) setTheme(temaInicial()); }, [configCarregada]);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === "light" ? "dark" : "light";
      try { localStorage.setItem("mpla_theme", next); } catch { /* ignorar */ }
      return next;
    });
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Limpeza de dados antigos da versão protótipo (dados pessoais no navegador).
  useEffect(() => {
    try {
      ["mpla_militantes", "mpla_payments", "mpla_cap190_session", "mpla_notifications", "mpla_actividades",
        "mpla_campanha_activa", "mpla_campanha_concluida", "cap190_quota_beneficiaries",
        "cap190_quota_distribution_approvals"].forEach(k => localStorage.removeItem(k));
    } catch { /* ignorar */ }
  }, []);

  // Notificações: só em memória (contêm nomes de militantes).
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<AppNotification[]>([]);

  const addNotification = useCallback((type: NotifType, title: string, message: string) => {
    const now = new Date();
    const n: AppNotification = {
      id: `notif-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      title,
      message,
      timestamp: `${now.toLocaleTimeString("pt-AO", { hour: "2-digit", minute: "2-digit" })} - ${now.toLocaleDateString("pt-AO")}`,
      read: false,
    };
    setNotifications(prev => [n, ...prev].slice(0, 100));
    setToasts(prev => [n, ...prev]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== n.id)), 4500);
  }, []);

  if (!supabaseConfigured) {
    return <ConfiguracaoEmFalta />;
  }

  return (
    <>
      <AuthGate theme={theme} onToggleTheme={toggleTheme}>
        {(user, logout) => (
          <SessaoProvider user={user}>
          <ConfigSessaoProvider>
          <DataProvider session={user} notify={addNotification}>
            <Workspace
              user={user}
              logout={async () => { await logout(); setNotifications([]); }}
              theme={theme}
              toggleTheme={toggleTheme}
              notifications={notifications}
              setNotifications={setNotifications}
              addNotification={addNotification}
            />
          </DataProvider>
          </ConfigSessaoProvider>
          </SessaoProvider>
        )}
      </AuthGate>
      <Toasts toasts={toasts} />
    </>
  );
}

interface WorkspaceProps {
  user: UserSession;
  logout: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
  notifications: AppNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  addNotification: (type: NotifType, title: string, message: string) => void;
}

function Workspace({ user, logout, theme, toggleTheme, notifications, setNotifications, addNotification }: WorkspaceProps) {
  const data = useData();
  const [activeTab, setActiveTab] = useState<ActiveTab>("DASHBOARD");
  const [alterarPassword, setAlterarPassword] = useState(false);
  const { funcionalidades } = useConfigContexto();
  const cfg = useConfiguracoes();
  const permitidas = tabsPermitidas(user.permissoes, funcionalidades);
  const gereConfiguracoes = user.permissoes.includes("configuracoes.gerir") || user.permissoes.includes("configuracoes.aprovar");
  useInactividade(cfg.sessao_inactividade_min, () => {
    addNotification("info", "Sessão terminada", `Sem actividade durante ${cfg.sessao_inactividade_min} minutos.`);
    void logout();
  });
  const tab = permitidas.includes(activeTab) ? activeTab : "DASHBOARD";
  const notif = (n: { type: NotifType; title: string; message: string }) => addNotification(n.type, n.title, n.message);

  const handleAddMilitante = async (m: Omit<Militante, "id">) => {
    if (await data.addMilitante(m)) {
      addNotification("success", "Militante Registado", `${m.nome} (${m.numeroCartao}) foi adicionado ao CAP-190.`);
      return true;
    }
    return false;
  };

  const handleUpdateMilitante = async (m: Militante) => {
    if (await data.updateMilitante(m)) {
      addNotification("info", "Militante Actualizado", `Os dados cadastrais de ${m.nome} foram actualizados.`);
      return true;
    }
    return false;
  };

  const handleDeleteMilitante = async (id: string, motivo: string) => {
    const alvo = data.militants.find(m => m.id === id);
    if (await data.deleteMilitante(id, motivo)) {
      addNotification("warning", "Militante Eliminado",
        `${alvo?.nome ?? "O militante"} foi eliminado. O histórico de quotas foi preservado.`);
      return true;
    }
    return false;
  };

  const handleAddPayment = async (entrada: NovaQuotaInput | NovaQuotaInput[]) => {
    const lote = Array.isArray(entrada) ? entrada : [entrada];
    if (lote.length === 0) return false;
    if (!(await data.addPayments(lote))) return false;
    const nome = data.militants.find(m => m.id === lote[0].militanteId)?.nome ?? "";
    if (lote.length === 1) {
      const p = lote[0];
      addNotification("success", "Quota Registada",
        `Quota de ${MONTHS_FULL[p.mes - 1]}/${p.ano} de ${nome} no valor de ${formatAKZ(p.valor)}.`);
    } else {
      const total = lote.reduce((s, q) => s + q.valor, 0);
      const meses = lote.map(q => MONTHS_FULL[q.mes - 1].slice(0, 3)).join(", ");
      addNotification("success", "Pagamento Adiantado", `${lote.length} meses pagos para ${nome} (${meses}) • Total: ${formatAKZ(total)}.`);
    }
    return true;
  };

  const handleEstornar = async (id: string, motivo: string) => {
    const p = data.payments.find(x => x.id === id);
    if (await data.estornarPayment(id, motivo)) {
      if (p) addNotification("warning", "Quota Estornada",
        `Quota de ${MONTHS_FULL[p.mes - 1]}/${p.ano} de ${p.militanteNome} foi estornada. Motivo: ${motivo}`);
      return true;
    }
    return false;
  };

  if (cfg.modo_manutencao && !gereConfiguracoes) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 p-6 text-center bg-zinc-50" id="ecra-manutencao">
        <h1 className="text-lg font-black uppercase text-zinc-900">{cfg.app_nome} em manutenção</h1>
        <p className="text-sm text-zinc-600 max-w-md whitespace-pre-wrap">{cfg.mensagem_manutencao}</p>
        <button type="button" onClick={() => void logout()} className="px-4 py-2 text-xs font-black text-white bg-red-700 rounded-lg cursor-pointer">Sair</button>
      </div>
    );
  }

  if (data.loading) {
    return <div className="h-screen flex items-center justify-center text-xs font-bold text-zinc-500">A carregar dados…</div>;
  }

  return (
    <div className={`h-screen flex flex-col overflow-hidden transition-colors duration-300 ${
      theme === "dark" ? "bg-zinc-950 text-white" : "bg-zinc-50 text-zinc-900"
    }`} id="app-workspace">
      <Header
        userSession={user}
        onLogout={() => void logout()}
        onChangePassword={() => setAlterarPassword(true)}
        notifications={notifications}
        onMarkAllAsRead={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
        onClearNotifications={() => setNotifications([])}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="flex-1 flex flex-col md:flex-row min-h-0 relative" id="app-body">
        <Sidebar activeTab={tab} setActiveTab={setActiveTab} permitidas={permitidas} />

        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto select-text bg-zinc-50/50" id="main-content">
          {cfg.modo_manutencao && gereConfiguracoes && (
            <div className="mb-4 p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold" id="aviso-manutencao">
              Modo de manutenção activo: só quem gere ou aprova configurações está a usar o sistema.
            </div>
          )}
          {cfg.mensagem_institucional && (
            <div className="mb-4 p-3 rounded-lg border border-red-200 bg-white text-zinc-800 text-xs font-semibold whitespace-pre-wrap" id="mensagem-institucional">
              {cfg.mensagem_institucional}
            </div>
          )}
          {data.loadError && (
            <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-900 text-xs font-bold flex items-center justify-between gap-4">
              <span>Não foi possível carregar os dados: {data.loadError}</span>
              <button type="button" onClick={() => void data.reload()} className="underline cursor-pointer">Tentar novamente</button>
            </div>
          )}
          <Suspense fallback={<div className="text-xs font-bold text-zinc-400">A abrir módulo…</div>}>
            {tab === "DASHBOARD" && (
              <DashboardView
                militants={data.militants}
                payments={data.payments}
                notifications={notifications}
                onNavigate={target => setActiveTab(target)}
                onAddPayment={handleAddPayment}
                onAddNotification={notif}
                userRole={user.role}
              />
            )}
            {tab === "MILITANTES" && (
              <MilitantesView
                militants={data.militants}
                payments={data.payments}
                onAddMilitante={handleAddMilitante}
                onUpdateMilitante={handleUpdateMilitante}
                onDeleteMilitante={handleDeleteMilitante}
                onAddNotification={notif}
                userRole={user.role}
              />
            )}
            {tab === "QUOTAS" && (
              <QuotasView
                militants={data.militants}
                payments={data.payments}
                onAddPayment={handleAddPayment}
                onEstornarPayment={handleEstornar}
                userRole={user.role}
                userSession={user}
              />
            )}
            {tab === "INDICADORES" && <IndicadoresView militants={data.militants} payments={data.payments} />}
            {tab === "CRESCIMENTO" && <CrescimentoView militants={data.militants} />}
            {tab === "RELATORIOS" && <RelatoriosView militants={data.militants} payments={data.payments} userRole={user.role} />}
            {tab === "PLANEAMENTO" && (
              <PlaneamentoView userSession={user} militants={data.militants} onAddNotification={notif} />
            )}
            {tab === "UTILIZADORES" && <UtilizadoresView userSession={user} onAddNotification={notif} />}
            {tab === "AUDITORIA" && <AuditoriaView />}
            {tab === "CONFIGURACOES" && <ConfiguracoesView userSession={user} onAddNotification={notif} onNavigate={t => setActiveTab(t)} />}
            {tab === "COMUNICACOES" && <ComunicacoesView onAddNotification={notif} />}
            {tab === "IMPORTAR" && <ImportacaoView userSession={user} onAddNotification={notif} />}
            {tab === "INSTRUCOES" && <InstrucoesView />}
          </Suspense>
        </main>
      </div>

      {alterarPassword && (
        <AlterarPasswordModal
          onFechar={() => setAlterarPassword(false)}
          onAlterada={() => {
            setAlterarPassword(false);
            addNotification("success", "Password alterada", "A sua nova password já está em uso.");
          }}
        />
      )}
    </div>
  );
}

function Toasts({ toasts }: { toasts: AppNotification[] }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none" id="toast-container" aria-live="polite">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className={`pointer-events-auto p-4 rounded-xl border shadow-2xl flex gap-3 animate-in slide-in-from-bottom-5 duration-300 ${
            toast.type === "success" ? "bg-zinc-950/95 border-emerald-500/30 text-emerald-100" :
            toast.type === "warning" ? "bg-zinc-950/95 border-amber-500/30 text-amber-100" :
            toast.type === "error" ? "bg-zinc-950/95 border-red-500/30 text-red-100" :
            "bg-zinc-950/95 border-zinc-800 text-zinc-100"
          }`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          <div className="shrink-0 mt-0.5 flex items-center justify-center">
            {toast.type === "success" && <span className="text-emerald-400 font-extrabold text-base">✓</span>}
            {toast.type === "warning" && <span className="text-amber-400 font-extrabold text-base">⚠</span>}
            {toast.type === "error" && <span className="text-red-400 font-extrabold text-base">✗</span>}
            {toast.type === "info" && <span className="text-blue-400 font-extrabold text-base">ℹ</span>}
          </div>
          <div className="space-y-1">
            <h5 className="font-extrabold text-xs uppercase tracking-wider text-white">{toast.title}</h5>
            <p className="text-[11px] leading-normal font-medium text-zinc-300">{toast.message}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ConfiguracaoEmFalta() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-200 flex items-center justify-center p-6">
      <div className="max-w-lg space-y-3 text-sm">
        <h1 className="text-xl font-black text-white">SGI CAP-190 — configuração em falta</h1>
        <p>
          Defina <code className="text-[#F9D71C]">VITE_SUPABASE_URL</code> e{" "}
          <code className="text-[#F9D71C]">VITE_SUPABASE_ANON_KEY</code> no ficheiro <code>.env.local</code> (desenvolvimento)
          ou nas variáveis de ambiente do alojamento, e volte a gerar a aplicação.
        </p>
        <p className="text-zinc-400">Consulte <code>docs/CONFIGURACAO.md</code> no repositório.</p>
      </div>
    </div>
  );
}

/** Termina a sessão após N minutos sem rato, teclado ou toque. */
function useInactividade(minutos: number, aoExpirar: () => void) {
  const ref = React.useRef(aoExpirar);
  ref.current = aoExpirar;
  useEffect(() => {
    if (!minutos || minutos <= 0) return;
    let t: ReturnType<typeof setTimeout>;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(() => ref.current(), minutos * 60_000);
    };
    const eventos = ["mousemove", "keydown", "click", "touchstart", "scroll"] as const;
    eventos.forEach(e => window.addEventListener(e, reiniciar, { passive: true }));
    reiniciar();
    return () => {
      clearTimeout(t);
      eventos.forEach(e => window.removeEventListener(e, reiniciar));
    };
  }, [minutos]);
}
