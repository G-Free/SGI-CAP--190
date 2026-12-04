# Configuração e entrada em produção

Guia passo a passo para pôr o SGI CAP-190 a funcionar com Supabase. Tempo estimado: 30 a 45 minutos.

## 1. Criar o projecto Supabase

1. Crie uma conta em <https://supabase.com> e um projecto novo.
   - Escolha a região mais próxima de Angola com garantias contratuais adequadas (ex.: `eu-west` ou `af-south` se disponível).
   - Guarde a password da base de dados num gestor de passwords.
2. Em **SQL Editor**, cole e execute o conteúdo de `supabase/migrations/20261204000000_esquema_inicial.sql`.
   - Em alternativa, com a CLI: `supabase link --project-ref <ref>` e `supabase db push`.

## 2. Configurar a autenticação (obrigatório)

Em **Authentication → Providers / Settings**:

| Definição | Valor |
| --- | --- |
| Allow new users to sign up | **Desligado** (só o Administrador cria contas) |
| Email provider | Ligado; *Confirm email* ligado |
| Minimum password length | 12 |
| Password requirements | Letras, números e símbolos |
| Leaked password protection | Ligado (requer plano Pro) |
| Multi-Factor Authentication → TOTP | Ligado |
| Rate limits | Manter os valores por omissão ou mais restritivos |

Em **Authentication → URL Configuration**:

- *Site URL*: o endereço público da aplicação (ex.: `https://sgi.cap190.ao`).
- *Redirect URLs*: o mesmo endereço (usado na recuperação de password).

## 3. Utilizadores

### Edge Function

A criação de contas e a reposição de password/2.º factor usam a Edge Function `gerir-utilizadores`
(precisa da chave `service_role`, que nunca chega ao navegador):

```bash
supabase functions deploy gerir-utilizadores --project-ref <ref>
```

### Primeiro Administrador

1. **Authentication → Users → Add user → Create new user** (email + password temporária).
   Em *User Metadata* pode indicar `{"nome": "Nome Completo"}`.
2. O perfil é criado **sem acesso**. No **SQL Editor**:

   ```sql
   update public.profiles
      set role = 'Administrador', deve_alterar_password = true
    where email = 'admin@exemplo.ao';
   ```

3. No primeiro acesso, a aplicação pede o registo do 2.º factor e uma password pessoal.

### Restantes utilizadores

No módulo **Utilizadores e Permissões** (menu do Administrador):

- **Novo Utilizador**: cria a conta e mostra uma password temporária **uma única vez**. A pessoa define a sua
  password no primeiro acesso; Administrador e Tesoureiro activam também o 2.º factor.
- **Perfil / Estado**: muda o perfil ou desactiva a conta (corta o acesso de imediato).
- **Password / 2.º factor**: repõe a password (nova temporária) ou o 2.º factor (ex.: telemóvel perdido).
- **Matriz de permissões**: o que cada perfil pode fazer.

Todas estas acções ficam no módulo **Auditoria**.

### Email

O servidor de email incluído no Supabase só entrega mensagens a membros da equipa da organização e tem limites
horários baixos. Enquanto não configurar um SMTP próprio (Authentication → Emails → SMTP Settings), a
recuperação de password por email pode não chegar: use **Repor password** no módulo de utilizadores.

## 4. Variáveis de ambiente

| Variável | Onde encontrar |
| --- | --- |
| `VITE_SUPABASE_URL` | Project Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Project Settings → API → `anon` `public` |

A chave `anon` é pública por natureza; a segurança vem das regras RLS. **Nunca** use a chave `service_role` no frontend nem a coloque no repositório.

## 5. Alojamento

Qualquer alojamento de sites estáticos com HTTPS serve. O repositório já inclui os cabeçalhos de segurança (CSP, HSTS, X-Frame-Options, etc.):

- **Vercel**: `vercel.json` (importar o repositório, definir as duas variáveis, *Build command* `npm run build`, *Output* `dist`).
- **Netlify / Cloudflare Pages**: `public/_headers` é copiado para `dist/`. Configure ainda o *fallback* SPA para `index.html`.

Nunca sirva a aplicação com `npm run dev` em produção.

## 6. Cópias de segurança

- Active backups diários no Supabase (planos pagos incluem *Point-in-Time Recovery*).
- Faça um teste de reposição pelo menos uma vez por trimestre.
- Exporte periodicamente (`pg_dump`) para armazenamento cifrado sob controlo do CAP-190.

## 7. Conformidade (Lei n.º 22/11)

Antes de carregar dados reais:

- [ ] Confirmar com um jurista a base legal do tratamento e a necessidade de notificação/autorização da Agência de Protecção de Dados (APD).
- [ ] Recolher o consentimento de cada militante. A aplicação exige essa confirmação ao registar um militante e guarda a data (`consentimento_em`).
- [ ] Avaliar se o número de eleitor, o local e a mesa de voto são mesmo necessários (minimização).
- [ ] Definir prazo de conservação dos dados e de `audit_log`.
- [ ] Definir procedimento para pedidos de acesso, rectificação e eliminação.
- [ ] Rever periodicamente a auditoria de exportações: `select * from audit_log where tabela = 'exportacao' order by ocorrido_em desc;`

## 8. Dados da versão anterior

A versão protótipo guardava dados fictícios no navegador (`localStorage`). Esses dados não são migrados e a nova versão apaga-os do navegador ao abrir.

### Carga inicial por Excel (módulo «Importar»)

1. Entre como Administrador e abra **Importar** no menu.
2. Separador **Militantes**: descarregue o modelo, preencha uma linha por militante (colunas a vermelho obrigatórias; só militantes com consentimento «Sim») e carregue o ficheiro.
3. Reveja a pré-visualização: as linhas com erro mostram o motivo e podem ser exportadas em CSV. Clique em **Importar N linhas válidas**.
4. Separador **Quotas (registo financeiro)**: descarregue o modelo **depois** de importar os militantes (traz a lista de cartões registados), preencha uma linha por mês pago e importe da mesma forma.
5. Cada importação fica na Auditoria (área «Importações (Excel)») e cada registo gravado também, um a um.

O módulo é temporário: quando a carga terminar, retire a permissão **dados.importar** do perfil Administrador em **Utilizadores → Perfis e permissões** e o menu desaparece. As regras da base de dados (cartão único, uma quota paga por mês, datas não futuras, permissões) aplicam-se igualmente aos dados importados.

## 9. Parâmetros de negócio

| Parâmetro | Ficheiro | Valor actual |
| --- | --- | --- |
| Início da cobrança de quotas no sistema | `src/lib/quotas.ts` (`INICIO_COBRANCA`) | Janeiro 2026 |
| Valor de referência da quota | `src/lib/quotas.ts` (`VALOR_QUOTA_PADRAO`) | 10 000 AKZ |
| Fim de sessão por inactividade | `src/auth/AuthGate.tsx` (`INACTIVIDADE_MS`) | 30 minutos |
| MFA obrigatório (Admin/Tesoureiro) | tabela `configuracoes`, chave `exigir_mfa` | `true` |

## 10. Comunicações (SMS, Email, WhatsApp)

Menu **Comunicações** (permissões `notificacoes.ver`, `notificacoes.enviar`, `notificacoes.configurar`).

0. **Fornecedores** — registe cada fornecedor/conta com empresa, contactos, contrato (n.º, plano, modalidade, vigência), custos por mensagem, orçamento mensal e dados técnicos (identificador da conta, remetentes aprovados, painel, documentação). O SGI avisa 30 dias antes do fim do contrato e mostra as mensagens entregues e o custo estimado do mês. Um fornecedor suspenso ou encerrado põe os seus canais em modo de teste.
   **Configuração** — estado da configuração por canal (o que falta), parâmetros gerais (hora do envio diário, horário permitido, tentativas por mensagem, indicativo do país) e guias passo a passo para cada fornecedor (onde criar a conta, onde obter cada dado e onde o colar no SGI).
1. **Canais e APIs** — para cada canal escolha o fornecedor registado, preencha os parâmetros e cole a chave API (fica só no servidor, em `privado.segredos_canais`, e nunca é devolvida à interface). Fornecedores suportados:
   - SMS: Africa's Talking, Twilio, Brevo
   - Email: Resend, Brevo (o domínio/remetente tem de estar verificado no fornecedor)
   - WhatsApp: Meta Cloud API (WhatsApp Business; exige um modelo de mensagem aprovado com um parâmetro `{{1}}`), Twilio
   Enquanto não houver contrato, deixe o canal em **modo de teste**: as mensagens ficam registadas como «simuladas». Use **Testar** para enviar uma mensagem a si próprio.
2. **Mensagens automáticas** — cobrança (dia do mês e mínimo de meses em atraso), aniversário e convite (dias antes da actividade). Saem automaticamente, sem aprovação, pelo primeiro canal activo para o qual o militante tem contacto.
3. **Envio manual** — mensagem a todos os activos, devedores, um bairro ou militantes escolhidos.

Só recebem mensagens militantes activos, não eliminados e com consentimento registado.

**Agendamento** (`pg_cron` + `pg_net`): todos os dias às 07:00 UTC (08:00 em Luanda) são geradas as mensagens do dia; a cada 10 minutos a fila pendente é enviada (até 3 tentativas). O agendamento chama a Edge Function `notificacoes` com um segredo próprio. Em cada ambiente novo, defina o URL do projecto:

```sql
insert into privado.parametros_sistema values ('url_projecto', 'https://<ref>.supabase.co')
on conflict (chave) do update set valor = excluded.valor;
```

Deploy da função: `supabase functions deploy notificacoes --no-verify-jwt` (a função valida o utilizador ou o segredo do agendamento).


## 11. Central de Configurações

Menu **Configurações**, com as permissões `configuracoes.ver`, `configuracoes.gerir` e `configuracoes.aprovar`. Um único sítio para todos os parâmetros do SGI:

| Categoria | Conteúdo | Origem |
|---|---|---|
| Geral e institucional | Nome da aplicação e da estrutura, sigla, localidade, lema, slogan, contactos, website, mensagem institucional, copyright | Novo (antes fixo no código) |
| Utilizadores e acessos | Resumo e atalho para Utilizadores (contas, perfis, matriz de permissões, 2FA) | Reutilizado |
| Quotas e campanha | Valor da quota, início da cobrança (ambos críticos), campanha activa e concluída; resumo e atalho para a regra de partilha | Integrado |
| Notificações e comunicações | Resumo e atalho para Comunicações | Reutilizado |
| Idioma e regionalização | País, idioma, fuso horário, moeda, formatos (fixos nesta versão) | Só consulta |
| Aparência | Tema predefinido, tamanho do texto | Novo |
| Segurança e privacidade | Exigir 2FA, tamanho mínimo da palavra-passe, fim de sessão por inactividade, aprovação de alterações críticas | Integrado/novo |
| Relatórios | Cabeçalho e assinaturas dos PDF, separador do CSV | Novo (antes fixo) |
| Funcionalidades | Activar ou desactivar módulos, por perfil, com activação agendada e modo experimental; os dados nunca são apagados | Novo |
| Tabelas de referência | Cargos, bairros, sectores e zonas (usados na ficha do militante e nos modelos Excel) | Novo |
| Integrações | Estado das APIs e das tarefas agendadas (`pg_cron`) | Novo |
| Manutenção | Modo de manutenção (aplicado no servidor), versão, verificação de integridade, cópias de segurança | Novo |
| Histórico e aprovações | Versões com valor anterior e novo, filtros, exportação CSV, restauro, aprovação a quatro olhos, exportação e importação em JSON | Novo |

**Alterações críticas.** Quando há outro utilizador com `configuracoes.aprovar`, ficam pendentes até ele as aprovar; quem propõe não pode aprovar. Se não houver segundo aprovador, a alteração é aplicada e fica assinalada no histórico, para o sistema nunca ficar bloqueado.

**Modo de manutenção.** Só quem gere ou aprova configurações mantém acesso aos dados, e a regra é aplicada nas próprias funções de autorização da base de dados.
