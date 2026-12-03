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
| Leaked password protection | Ligado (se o plano permitir) |
| Multi-Factor Authentication → TOTP | Ligado |
| Rate limits | Manter os valores por omissão ou mais restritivos |

Em **Authentication → URL Configuration**:

- *Site URL*: o endereço público da aplicação (ex.: `https://sgi.cap190.ao`).
- *Redirect URLs*: o mesmo endereço (usado na recuperação de password).

## 3. Criar o primeiro Administrador

1. **Authentication → Users → Add user → Create new user** (email + password temporária) ou *Send invitation*.
   - Em *User Metadata* pode indicar `{"nome": "Nome Completo"}`.
2. O perfil é criado automaticamente **sem acesso**. No **SQL Editor**, atribua o perfil:

   ```sql
   update public.profiles set role = 'Administrador' where email = 'admin@exemplo.ao';
   ```

3. Ao entrar pela primeira vez, a aplicação pede o registo do 2.º factor (aplicação autenticadora).

Os restantes utilizadores são criados da mesma forma. O Administrador atribui-lhes o perfil com:

```sql
select public.definir_perfil('<uuid do utilizador>', 'Tesoureiro', true);   -- ou 'Secretário'
```

Para desactivar alguém, use `false` no último argumento. Isto corta o acesso de imediato.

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

A versão protótipo guardava dados fictícios no navegador (`localStorage`). Esses dados não são migrados e a nova versão apaga-os do navegador ao abrir. Para importar dados reais, prepare uma folha com as colunas de `public.militantes` e use **Table Editor → Import data from CSV** com uma conta de Administrador, incluindo a data de consentimento.

## 9. Parâmetros de negócio

| Parâmetro | Ficheiro | Valor actual |
| --- | --- | --- |
| Início da cobrança de quotas no sistema | `src/lib/quotas.ts` (`INICIO_COBRANCA`) | Janeiro 2026 |
| Valor de referência da quota | `src/lib/quotas.ts` (`VALOR_QUOTA_PADRAO`) | 10 000 AKZ |
| Fim de sessão por inactividade | `src/auth/AuthGate.tsx` (`INACTIVIDADE_MS`) | 30 minutos |
| MFA obrigatório (Admin/Tesoureiro) | tabela `configuracoes`, chave `exigir_mfa` | `true` |
