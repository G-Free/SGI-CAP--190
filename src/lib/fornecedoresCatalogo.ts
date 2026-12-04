/**
 * Catálogo das APIs de comunicação suportadas: o que cada uma faz, onde se
 * obtêm os dados e como se preenche a configuração no SGI.
 * (Os ecrãs dos fornecedores mudam com o tempo: confirme sempre na
 * documentação oficial indicada.)
 */
import type { CanalComunicacao } from "../types";

export type TipoApi = "africastalking" | "twilio" | "brevo" | "resend" | "meta";

export interface GuiaFornecedor {
  id: TipoApi;
  nome: string;
  canais: CanalComunicacao[];
  resumo: string;
  site: string;
  painel: string;
  documentacao: string;
  /** O que guardar em «Identificador da conta» e para que parâmetro do canal vai. */
  conta: { rotulo: string; parametro?: string };
  /** Nome do campo da chave secreta no painel do fornecedor. */
  chave: string;
  remetente: string;
  passos: string[];
  notas: string[];
}

export const GUIAS: GuiaFornecedor[] = [
  {
    id: "africastalking",
    nome: "Africa's Talking",
    canais: ["SMS"],
    resumo: "Agregador de SMS com cobertura em vários países africanos. Tem ambiente de testes (sandbox) gratuito.",
    site: "https://africastalking.com",
    painel: "https://account.africastalking.com",
    documentacao: "https://developers.africastalking.com/docs/sms/overview",
    conta: { rotulo: "Nome de utilizador (username) da aplicação", parametro: "utilizador" },
    chave: "API Key",
    remetente: "Sender ID alfanumérico aprovado (opcional; sem ele usa o remetente por omissão)",
    passos: [
      "Crie uma conta em africastalking.com e entre no painel.",
      "Para testar sem custos, use a aplicação «sandbox»: o nome de utilizador é «sandbox» e as mensagens só aparecem no simulador do painel.",
      "Para envio real, crie uma aplicação (Team → Apps). O nome de utilizador da aplicação vai em «Identificador da conta».",
      "Na aplicação, abra Settings → API Key e gere uma chave. Copie-a de imediato: só é mostrada uma vez.",
      "Confirme a cobertura e o preço por SMS para Angola (+244) e carregue saldo (pré-pago).",
      "Se quiser que as mensagens apareçam como «CAP190», peça um Sender ID alfanumérico ao suporte; a aprovação pode demorar.",
      "No SGI: registe aqui o fornecedor; em «Canais e APIs» → SMS escolha-o, cole a API Key e use «Testar».",
    ],
    notas: [
      "As respostas 100/101/102 significam aceite; o SGI regista o identificador da mensagem.",
      "Se o IP do servidor tiver de estar autorizado, inclua os endereços das Edge Functions do Supabase.",
    ],
  },
  {
    id: "twilio",
    nome: "Twilio",
    canais: ["SMS", "WHATSAPP"],
    resumo: "Plataforma global para SMS e WhatsApp. Conta de teste com crédito inicial; o WhatsApp tem uma sandbox para testes.",
    site: "https://www.twilio.com",
    painel: "https://console.twilio.com",
    documentacao: "https://www.twilio.com/docs/messaging",
    conta: { rotulo: "Account SID (começa por AC…)", parametro: "account_sid" },
    chave: "Auth Token",
    remetente: "Número Twilio com capacidade de SMS (formato +1…) ou o número de WhatsApp aprovado",
    passos: [
      "Crie uma conta em twilio.com e verifique o seu email e telefone.",
      "Na página inicial da Console copie o «Account SID» (vai em «Identificador da conta») e o «Auth Token» (é a chave).",
      "SMS: compre um número com capacidade de SMS (Phone Numbers → Buy a number) ou registe um Sender ID alfanumérico, se disponível para Angola.",
      "Contas de teste só enviam para números verificados em «Verified Caller IDs».",
      "WhatsApp: para testes use Messaging → Try it out → WhatsApp sandbox; para produção registe um remetente WhatsApp (exige conta WhatsApp Business aprovada pela Meta).",
      "Confirme os preços para Angola em twilio.com/pricing.",
      "No SGI: registe o fornecedor; em «Canais e APIs» escolha-o no canal SMS e/ou WhatsApp, indique o número remetente, cole o Auth Token e teste.",
    ],
    notas: [
      "Fora da janela de 24 horas, o WhatsApp só aceita modelos aprovados (no Twilio chamam-se Content Templates).",
    ],
  },
  {
    id: "brevo",
    nome: "Brevo (ex-Sendinblue)",
    canais: ["EMAIL", "SMS"],
    resumo: "Email transaccional e SMS numa só conta. Plano gratuito com limite diário de emails; SMS com créditos pré-pagos.",
    site: "https://www.brevo.com",
    painel: "https://app.brevo.com",
    documentacao: "https://developers.brevo.com",
    conta: { rotulo: "Email de login da conta Brevo (informativo)" },
    chave: "API key (v3)",
    remetente: "Email remetente verificado (Email) ou nome até 11 caracteres (SMS)",
    passos: [
      "Crie uma conta em brevo.com.",
      "Em Senders, Domains & Dedicated IPs → Senders, adicione e verifique o email remetente (ex.: avisos@dominio.ao).",
      "Recomendado: autentique o domínio (registos DKIM e SPF no DNS) para os emails não irem para o spam.",
      "Em SMTP & API → API Keys gere uma chave v3 e copie-a.",
      "Para SMS compre créditos (Plano → SMS) e confirme a cobertura para Angola.",
      "No SGI: registe o fornecedor com os canais Email e/ou SMS; em «Canais e APIs» escolha-o, indique o remetente, cole a API key em cada canal e teste.",
    ],
    notas: [
      "A mesma chave serve para Email e SMS, mas é guardada por canal: cole-a nos dois.",
    ],
  },
  {
    id: "resend",
    nome: "Resend",
    canais: ["EMAIL"],
    resumo: "API de email transaccional simples. Plano gratuito com limite mensal; exige domínio verificado.",
    site: "https://resend.com",
    painel: "https://resend.com/overview",
    documentacao: "https://resend.com/docs",
    conta: { rotulo: "Domínio verificado (ex.: dominio.ao)" },
    chave: "API Key (começa por re_…)",
    remetente: "Nome e endereço no domínio verificado, ex.: CAP-190 <avisos@dominio.ao>",
    passos: [
      "Crie uma conta em resend.com.",
      "Em Domains adicione o domínio da organização e crie no DNS os registos indicados (SPF, DKIM). Aguarde o estado «Verified».",
      "Em API Keys crie uma chave com permissão «Sending access» e copie-a.",
      "No SGI: registe o fornecedor; em «Canais e APIs» → Email escolha-o, indique o remetente no formato Nome <email@dominio>, cole a chave e teste.",
    ],
    notas: [
      "Sem domínio verificado só é possível enviar para o email da própria conta.",
    ],
  },
  {
    id: "meta",
    nome: "WhatsApp Business (Meta Cloud API)",
    canais: ["WHATSAPP"],
    resumo: "API oficial do WhatsApp. Exige conta Meta Business verificada, número dedicado e modelos de mensagem aprovados.",
    site: "https://business.whatsapp.com",
    painel: "https://business.facebook.com",
    documentacao: "https://developers.facebook.com/docs/whatsapp/cloud-api",
    conta: { rotulo: "Phone Number ID (número de WhatsApp na API)", parametro: "phone_number_id" },
    chave: "Access Token permanente (System User)",
    remetente: "Número de telefone registado no WhatsApp Business (informativo)",
    passos: [
      "Crie (ou use) uma conta Meta Business em business.facebook.com e conclua a verificação da empresa.",
      "Em developers.facebook.com crie uma app do tipo «Business» e adicione o produto WhatsApp.",
      "Em WhatsApp → API Setup adicione o número da organização (não pode estar em uso no WhatsApp normal) e copie o «Phone Number ID».",
      "Crie um utilizador de sistema (Business Settings → Users → System users), atribua-lhe a app e a conta WhatsApp e gere um token permanente com as permissões whatsapp_business_messaging e whatsapp_business_management. Esse token é a chave.",
      "No WhatsApp Manager crie um modelo de mensagem (categoria «Utility») com uma variável no corpo, ex.: «{{1}}», e aguarde a aprovação.",
      "No SGI: registe o fornecedor; em «Canais e APIs» → WhatsApp escolha-o, preencha o Phone Number ID, o nome do modelo aprovado e o idioma (ex.: pt_PT), cole o token e teste.",
    ],
    notas: [
      "Mensagens iniciadas pelo CAP-190 só podem ser enviadas com modelo aprovado; o texto do SGI vai como variável {{1}}.",
      "A Meta cobra por conversa, com preços por país e categoria.",
    ],
  },
];

export const guia = (id: string) => GUIAS.find(g => g.id === id);

/** Dias até ao fim do contrato (negativo se já terminou). */
export function diasAteFim(dataFim: string | null, hoje = new Date()): number | null {
  if (!dataFim) return null;
  const [y, m, d] = dataFim.split("-").map(Number);
  const fim = Date.UTC(y, m - 1, d);
  const h = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((fim - h) / 86400000);
}
