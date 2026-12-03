# SGI CAP-190

Sistema de Gestão Integrada do Comité de Acção do Partido CAP-190 (Ingombota, Luanda): cadastro de militantes, arrecadação e partilha de quotas, actividades, indicadores e relatórios.

## Arquitectura

```
Navegador (React 19 + Vite)  ──HTTPS──▶  Supabase
  ecrãs e validação de formulários          ├─ Auth (email + password, MFA TOTP)
  sem dados pessoais guardados localmente   ├─ PostgreSQL + Row Level Security
                                            ├─ Funções (estornos, assinaturas, eliminação)
                                            └─ Registo de auditoria
```

- **A base de dados é a única fonte de verdade.** As permissões de cada perfil são aplicadas no PostgreSQL (RLS, privilégios por coluna e funções `SECURITY DEFINER`). A interface só esconde o que o perfil não pode usar.
- **Nada de natureza financeira é apagado.** As quotas são estornadas (com motivo) e os militantes são eliminados logicamente. O histórico mantém-se.
- **Tudo fica auditado.** Inserções, alterações, estornos, assinaturas e exportações CSV/PDF ficam em `audit_log`, que só o Administrador lê.

### Perfis

| Operação | Administrador | Tesoureiro | Secretário |
| --- | --- | --- | --- |
| Ver militantes | ✓ | leitura | ✓ |
| Criar / editar militantes | ✓ | — | ✓ |
| Eliminar militantes (lógico, com motivo) | ✓ | — | — |
| Registar quotas | ✓ | ✓ | — |
| Estornar quotas (com motivo) | ✓ | ✓ | — |
| Elaborar partilha mensal | ✓ | ✓ | — |
| Autorizar partilha (quem elabora não autoriza) | ✓ | — | — |
| Actividades | ✓ | — | leitura |
| Configurações e utilizadores (módulo «Utilizadores e Permissões») | ✓ | — | — |
| Consultar a auditoria (módulo «Auditoria») | ✓ | — | — |
| 2.º factor (TOTP) obrigatório | ✓ | ✓ | — |

## Desenvolvimento

Requisitos: Node.js ≥ 20 e um projecto Supabase (ver [docs/CONFIGURACAO.md](docs/CONFIGURACAO.md)).

```bash
npm install
cp .env.example .env.local   # preencher VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
```

| Comando | O que faz |
| --- | --- |
| `npm run lint` | Verificação de tipos (TypeScript) |
| `npm test` | Testes unitários das regras de negócio (Vitest) |
| `npm run test:db` | Aplica as migrações num PostgreSQL temporário e corre os testes de segurança (RLS) |
| `npm run build` | Gera a versão de produção em `dist/` |

`npm run test:db` precisa de um PostgreSQL ≥ 15 acessível pelas variáveis `PGHOST`, `PGUSER`, `PGPASSWORD`. O CI (GitHub Actions) corre os três conjuntos de verificações em cada pull request.

## Estrutura

```
src/
  auth/AuthGate.tsx        sessão, perfil, MFA, troca obrigatória/recuperação de password, inactividade
  data/DataProvider.tsx    leitura e escrita no Supabase
  lib/                     regras de negócio (quotas, validação, CSV, datas, imagens, auditoria) + testes
  components/
    QuotasView.tsx         composição das secções de Quotas
    quotas/                useQuotasView (estado e acções) + histórico, matriz, distribuição, modais
    MilitantesView.tsx     composição das secções de Militantes
    militantes/            useMilitantesView + filtros, tabela, ficha, formulário, modais
    utilizadores/          módulo «Utilizadores e Permissões»
    auditoria/             módulo «Auditoria»
supabase/
  migrations/              esquema, RLS, funções, auditoria e gestão de utilizadores
  functions/               Edge Function gerir-utilizadores (criar contas, repor password/MFA)
  tests/                   testes de segurança da base de dados
docs/CONFIGURACAO.md       instalação, primeiro administrador, alojamento, cópias de segurança
```

## Protecção de dados

O sistema trata dados pessoais sensíveis (filiação partidária e dados eleitorais), abrangidos pela Lei n.º 22/11 (Protecção de Dados Pessoais). Antes de carregar dados reais, siga a secção «Conformidade» em [docs/CONFIGURACAO.md](docs/CONFIGURACAO.md).
