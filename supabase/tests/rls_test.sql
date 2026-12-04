-- =============================================================================
-- Testes de segurança (RLS, privilégios e regras de negócio)
-- Correr com:  npm run test:db   (ou no CI)
-- Cada verificação imprime "OK: ..." ou aborta com "FALHOU: ...".
-- =============================================================================
\set ON_ERROR_STOP on
\set QUIET on

create schema if not exists testes;
grant usage on schema testes to anon, authenticated, service_role;

create or replace function testes.esperar_erro(p_sql text, p_desc text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'OK: % (%)', p_desc, sqlerrm;
    return;
  end;
  raise exception 'FALHOU: % — a operação devia ter sido recusada', p_desc;
end $$;

create or replace function testes.afirmar(p_cond boolean, p_desc text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FALHOU: %', p_desc;
  end if;
  raise notice 'OK: %', p_desc;
end $$;

create or replace function testes.como(p_sub text, p_aal text default 'aal1') returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_sub, 'aal', p_aal)::text, false);
$$;

grant execute on all functions in schema testes to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Preparação (superutilizador)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@teste.ao', '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-00000000000b', 'tesouraria@teste.ao', '{"nome":"Tesoureira Teste"}'),
  ('00000000-0000-0000-0000-00000000000c', 'secretaria@teste.ao', '{"nome":"Secretária Teste"}'),
  ('00000000-0000-0000-0000-00000000000d', 'novo@teste.ao', '{}');

select testes.afirmar((select count(*) from public.profiles) = 4, 'trigger cria um perfil por utilizador');
select testes.afirmar((select perfil_id from public.profiles where email = 'novo@teste.ao') is null,
                      'novo utilizador fica sem perfil de acesso');

update public.profiles set perfil_id = (select id from public.perfis where nome = 'Administrador') where email = 'admin@teste.ao';
update public.profiles set perfil_id = (select id from public.perfis where nome = 'Tesoureiro')    where email = 'tesouraria@teste.ao';
update public.profiles set perfil_id = (select id from public.perfis where nome = 'Secretário')    where email = 'secretaria@teste.ao';
select id as perfil_admin from public.perfis where nome = 'Administrador' \gset
select id as perfil_tes from public.perfis where nome = 'Tesoureiro' \gset
select id as perfil_sec from public.perfis where nome = 'Secretário' \gset

\set admin   '00000000-0000-0000-0000-00000000000a'
\set tes     '00000000-0000-0000-0000-00000000000b'
\set sec     '00000000-0000-0000-0000-00000000000c'
\set novo    '00000000-0000-0000-0000-00000000000d'

-- ---------------------------------------------------------------------------
-- 1. Anónimo não vê nada
-- ---------------------------------------------------------------------------
set role anon;
select testes.esperar_erro('select * from public.militantes', 'anónimo não lê militantes');
select testes.esperar_erro('select * from public.quotas', 'anónimo não lê quotas');
select testes.esperar_erro($q$select public.estornar_quota(gen_random_uuid(), 'x')$q$, 'anónimo não executa funções de negócio');
select testes.esperar_erro($q$select public.tg_auditar()$q$, 'funções internas não são executáveis');
reset role;

-- ---------------------------------------------------------------------------
-- 2. Utilizador sem perfil
-- ---------------------------------------------------------------------------
set role authenticated;
select testes.como(:'novo');
select testes.afirmar((select count(*) from public.profiles) = 1, 'sem perfil: só vê o próprio perfil');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Intruso', 'X-001', '923000000', current_date, now())$q$, 'sem perfil: não cria militantes');

-- ---------------------------------------------------------------------------
-- 3. MFA obrigatório para Administrador / Tesoureiro
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal1');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Sem MFA', 'MFA-001', '923000000', current_date, now())$q$, 'admin sem 2.º factor não escreve');
select testes.afirmar((select perfil from public.minha_sessao()) = 'Administrador', 'admin sem MFA ainda conhece o seu perfil');
select testes.afirmar((select count(*) from public.perfis) = 0, 'admin sem MFA não lê a tabela de perfis');

-- ---------------------------------------------------------------------------
-- 4. Militantes
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal2');
insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em, bairro)
  values ('João Teste', 'CAP-0001', '923 111 222', '2025-01-10', now(), 'Ingombota');
select testes.afirmar((select count(*) from public.militantes) = 1, 'admin com MFA cria militante');

select testes.como(:'sec');
insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Maria Teste', 'CAP-0002', '912000111', '2025-02-01', now());
select testes.afirmar((select count(*) from public.militantes) = 2, 'secretário cria militante');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao)
  values ('Sem Consent', 'CAP-0003', '912000111', current_date)$q$, 'consentimento é obrigatório');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Duplicado', 'cap-0001', '912000111', current_date, now())$q$, 'n.º de cartão único (sem distinguir maiúsculas)');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Tel Mau', 'CAP-0009', 'abc', current_date, now())$q$, 'telefone inválido recusado');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em, foto)
  values ('Foto Má', 'CAP-0010', '912000111', current_date, now(), 'javascript:alert(1)')$q$, 'foto que não é imagem recusada');
select testes.esperar_erro($q$update public.militantes set deleted_at = now()$q$, 'secretário não altera deleted_at directamente');
select testes.esperar_erro($q$delete from public.militantes$q$, 'ninguém apaga militantes fisicamente');
select testes.esperar_erro($q$select public.eliminar_militante((select id from public.militantes where numero_cartao='CAP-0002'), 'teste')$q$,
  'secretário não elimina militantes');

select testes.como(:'tes', 'aal2');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('Pelo Tesoureiro', 'CAP-0004', '923000000', current_date, now())$q$, 'tesoureiro não cria militantes');
update public.militantes set nome = 'Alterado' where numero_cartao = 'CAP-0001';
select testes.afirmar((select nome from public.militantes where numero_cartao = 'CAP-0001') = 'João Teste',
  'tesoureiro não altera militantes (0 linhas)');

-- ---------------------------------------------------------------------------
-- 5. Quotas
-- ---------------------------------------------------------------------------
insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 3, 2026, 10000, '2026-03-05' from public.militantes where numero_cartao = 'CAP-0001';
select testes.afirmar((select count(*) from public.quotas) = 1, 'tesoureiro regista quota');
select testes.afirmar((select created_by from public.quotas limit 1) = :'tes'::uuid, 'autor da quota vem da sessão');
select testes.esperar_erro($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 3, 2026, 10000, '2026-03-06' from public.militantes where numero_cartao = 'CAP-0001'$q$, 'quota duplicada no mesmo mês recusada');
select testes.esperar_erro($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 4, 2026, -500, '2026-04-01' from public.militantes where numero_cartao = 'CAP-0001'$q$, 'valor negativo recusado');
select testes.esperar_erro($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 5, 2026, 10000, current_date + 30 from public.militantes where numero_cartao = 'CAP-0001'$q$, 'data de pagamento futura recusada');
select testes.esperar_erro($q$update public.quotas set valor = 1$q$, 'quotas não são editáveis');
select testes.esperar_erro($q$delete from public.quotas$q$, 'quotas não são apagáveis');
select testes.esperar_erro($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento, estado)
  select id, 6, 2026, 10000, '2026-06-01', 'ESTORNADO' from public.militantes where numero_cartao = 'CAP-0001'$q$, 'não se insere estado arbitrário');

select testes.como(:'sec');
select testes.esperar_erro($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 7, 2026, 10000, '2026-07-01' from public.militantes where numero_cartao = 'CAP-0002'$q$, 'secretário não regista quotas');
select testes.esperar_erro($q$select public.estornar_quota((select id from public.quotas limit 1), 'teste')$q$, 'secretário não estorna');

select testes.como(:'tes', 'aal2');
select testes.esperar_erro($q$select public.estornar_quota((select id from public.quotas limit 1), '')$q$, 'estorno exige motivo');
select public.estornar_quota((select id from public.quotas limit 1), 'Pagamento lançado em duplicado');
select testes.afirmar((select estado from public.quotas limit 1) = 'ESTORNADO', 'estorno mantém o registo como ESTORNADO');
insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  select id, 3, 2026, 10000, '2026-03-07' from public.militantes where numero_cartao = 'CAP-0001';
select testes.afirmar((select count(*) from public.quotas) = 2, 'após estorno, pode registar-se de novo o mês');

-- ---------------------------------------------------------------------------
-- 6. Eliminação lógica
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal2');
select testes.esperar_erro($q$select public.eliminar_militante((select id from public.militantes where numero_cartao='CAP-0002'), '')$q$,
  'eliminação exige motivo');
select public.eliminar_militante((select id from public.militantes where numero_cartao = 'CAP-0002'), 'Pedido do próprio');
select testes.afirmar((select count(*) from public.militantes) = 2, 'admin continua a ver o militante eliminado');
select id as mil_eliminado from public.militantes where numero_cartao = 'CAP-0002' \gset
select testes.como(:'sec');
select testes.afirmar((select count(*) from public.militantes) = 1, 'secretário deixa de ver o eliminado');
select testes.como(:'tes', 'aal2');
select testes.esperar_erro(format($q$insert into public.quotas (militante_id, mes, ano, valor, data_pagamento)
  values (%L, 1, 2026, 10000, '2026-01-05')$q$, :'mil_eliminado'), 'sem quotas para militante eliminado');

-- ---------------------------------------------------------------------------
-- 7. Aprovação da partilha mensal
-- ---------------------------------------------------------------------------
select testes.esperar_erro($q$select public.assinar_distribuicao(3, 2026, 'verificado')$q$, 'tesoureiro não verifica');
select public.assinar_distribuicao(3, 2026, 'elaborado');
select testes.afirmar((select nome from public.aprovacoes_distribuicao where etapa = 'elaborado') = 'Tesoureira Teste',
  'assinatura usa o nome do perfil autenticado');
select testes.esperar_erro($q$insert into public.aprovacoes_distribuicao (mes, ano, etapa, nome, assinado_por)
  values (3, 2026, 'autorizado', 'Falso', '00000000-0000-0000-0000-00000000000a')$q$, 'não se forjam assinaturas por inserção directa');
select testes.como(:'admin', 'aal2');
select testes.esperar_erro($q$select public.assinar_distribuicao(4, 2026, 'autorizado')$q$, 'não se autoriza sem elaborar');
select testes.esperar_erro($q$select public.submeter_distribuicao(3, 2026)$q$, 'submissão exige elaborado + autorizado');
select public.assinar_distribuicao(3, 2026, 'autorizado');
select testes.esperar_erro($q$select public.anular_assinatura(3, 2026, 'elaborado')$q$, 'só se anula a última etapa');
select public.submeter_distribuicao(3, 2026);
-- Quatro olhos: quem elabora não autoriza
select public.assinar_distribuicao(5, 2026, 'elaborado');
select testes.esperar_erro($q$select public.assinar_distribuicao(5, 2026, 'autorizado')$q$, 'quem elabora não autoriza');
select testes.esperar_erro($q$select public.anular_assinatura(3, 2026, 'autorizado')$q$, 'após submissão não se anula');
select testes.esperar_erro($q$select public.estornar_quota((select id from public.quotas where estado='PAGO' and mes=3 limit 1), 'teste')$q$,
  'não se estornam quotas de mês submetido');

-- ---------------------------------------------------------------------------
-- 8. Perfis, configurações e auditoria
-- ---------------------------------------------------------------------------
select testes.como(:'sec');
select testes.esperar_erro($q$update public.profiles set perfil_id = (select id from public.perfis where nome='Administrador') where id = auth.uid()$q$, 'ninguém se promove a si próprio');
select testes.esperar_erro(format($q$select public.definir_perfil(auth.uid(), %L, true)$q$, :'perfil_admin'), 'secretário não gere perfis');
update public.configuracoes set valor = 'false' where chave = 'exigir_mfa';
select testes.afirmar((select valor from public.configuracoes where chave = 'exigir_mfa') = 'true'::jsonb,
  'secretário não desliga o MFA');
select testes.afirmar((select count(*) from public.audit_log) = 0, 'secretário não lê a auditoria');
select testes.esperar_erro($q$insert into public.audit_log (tabela, operacao) values ('x','y')$q$, 'ninguém escreve na auditoria directamente');
select public.registar_exportacao('militantes_csv', 1);

select testes.como(:'admin', 'aal2');
select testes.afirmar((select count(*) from public.audit_log) > 10, 'admin lê a auditoria');
select testes.afirmar((select count(*) from public.audit_log where tabela = 'exportacao') = 1, 'exportações ficam registadas');
select testes.afirmar((select count(*) from public.audit_log where tabela = 'militantes' and dados_depois ? 'foto') = 0,
  'auditoria não copia fotografias');
select testes.esperar_erro(format($q$select public.definir_perfil(auth.uid(), %L, true)$q$, :'perfil_sec'), 'admin não se despromove a si próprio');
select public.definir_perfil(:'novo', :'perfil_sec', true);
select testes.afirmar((select perfil_id from public.profiles where id = :'novo') = :'perfil_sec'::uuid, 'admin atribui perfis');

-- ---------------------------------------------------------------------------
-- 9. Gestão de utilizadores
-- ---------------------------------------------------------------------------
reset role;
insert into auth.mfa_factors (user_id, status) values (:'admin', 'verified');
update public.profiles set deve_alterar_password = true where id = :'sec';
set role authenticated;

select testes.como(:'admin', 'aal2');
select testes.afirmar(public.e_administrador(), 'e_administrador() verdadeiro para admin com MFA');
select testes.afirmar((select count(*) from public.listar_utilizadores()) = 4, 'admin lista todos os utilizadores');
select testes.afirmar((select mfa_activo from public.listar_utilizadores() where email = 'admin@teste.ao'), 'listagem indica MFA activo');
select public.definir_nome_utilizador(:'tes', 'Tesoureira Renomeada');
select testes.afirmar((select nome from public.profiles where id = :'tes') = 'Tesoureira Renomeada', 'admin corrige nomes');

select testes.como(:'admin', 'aal1');
select testes.afirmar(not public.e_administrador(), 'e_administrador() falso sem 2.º factor');

select testes.como(:'sec');
select testes.esperar_erro($q$select * from public.listar_utilizadores()$q$, 'secretário não lista utilizadores');
select testes.esperar_erro($q$select public.definir_nome_utilizador(auth.uid(), 'Outro')$q$, 'secretário não altera nomes');
select testes.afirmar((select deve_alterar_password from public.profiles where id = auth.uid()), 'conta nova obrigada a trocar password');
select public.password_alterada();
select testes.afirmar(not (select deve_alterar_password from public.profiles where id = auth.uid()), 'utilizador confirma troca de password');
select testes.esperar_erro($q$update public.profiles set deve_alterar_password = false$q$, 'flag não é editável directamente');

-- ---------------------------------------------------------------------------
-- 10. Perfis configuráveis
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal2');
select testes.afirmar((select count(*) from public.permissoes) = 24, 'catálogo de permissões visível');
select testes.afirmar(exists (select 1 from public.perfil_permissoes pp join public.perfis p on p.id = pp.perfil_id
                                where p.sistema and pp.permissao = 'dados.importar'), 'Administrador pode importar');
select public.registar_importacao('militantes', 3, 1);
select testes.afirmar(exists (select 1 from public.audit_log where tabela = 'importacao' and operacao = 'IMPORT'
                                and (dados_depois->>'registos')::int = 3), 'importação fica na auditoria');
select testes.esperar_erro($q$select public.registar_importacao('outra', 1, 0)$q$, 'tipo de importação inválido recusado');
select testes.como(:'tes', 'aal2');
select testes.esperar_erro($q$select public.registar_importacao('quotas', 1, 0)$q$, 'tesoureiro sem dados.importar não importa');
select testes.como(:'admin', 'aal2');
select testes.esperar_erro(format($q$select public.guardar_perfil(%L, 'Administrador', '', true, '{}')$q$, :'perfil_admin'),
  'perfil Administrador não é editável');
select testes.esperar_erro(format($q$select public.eliminar_perfil(%L)$q$, :'perfil_admin'), 'perfil Administrador não é eliminável');
select testes.esperar_erro($q$select public.guardar_perfil(null, 'Inválido', '', false, array['nao.existe'])$q$, 'permissões desconhecidas recusadas');
select public.guardar_perfil(null, 'Auditor', 'Só leitura da auditoria e militantes', false, array['auditoria.ver', 'militantes.ver']) as perfil_auditor \gset
select testes.esperar_erro($q$select public.guardar_perfil(null, 'auditor', '', false, '{}')$q$, 'nomes de perfil únicos');
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e0', 'auditor@teste.ao', '{"nome":"Auditor"}');
set role authenticated;
select testes.como(:'admin', 'aal2');
select public.definir_perfil('00000000-0000-0000-0000-0000000000e0', :'perfil_auditor', true);
select testes.esperar_erro(format($q$select public.eliminar_perfil(%L)$q$, :'perfil_auditor'), 'não se elimina perfil com utilizadores');

select testes.como('00000000-0000-0000-0000-0000000000e0');
select testes.afirmar((select count(*) from public.audit_log) > 0, 'perfil novo com auditoria.ver lê a auditoria');
select testes.afirmar((select count(*) from public.militantes) = 1, 'perfil novo com militantes.ver lê militantes');
select testes.afirmar((select count(*) from public.quotas) = 0, 'perfil novo sem quotas.ver não lê quotas');
select testes.esperar_erro($q$insert into public.militantes (nome, numero_cartao, telefone, data_admissao, consentimento_em)
  values ('X Y', 'AUD-1', '923000000', current_date, now())$q$, 'perfil novo sem militantes.editar não cria');
select testes.afirmar((select array_length(permissoes, 1) from public.minha_sessao()) = 2, 'minha_sessao() devolve as permissões');

-- Editar o Tesoureiro: retirar estornos
select testes.como(:'admin', 'aal2');
select public.guardar_perfil(:'perfil_tes', 'Tesoureiro', 'sem estornos', true,
  array['militantes.ver', 'quotas.ver', 'quotas.registar', 'partilha.elaborar', 'relatorios.financeiros']);
select testes.como(:'tes', 'aal2');
select testes.esperar_erro($q$select public.estornar_quota(gen_random_uuid(), 'teste')$q$, 'permissão retirada é aplicada de imediato');

-- Percentagens de partilha
select testes.como(:'tes', 'aal2');
update public.configuracoes set valor = '[{"id":"a","nome":"Só A","percentagem":100}]' where chave = 'beneficiarios_partilha';
select testes.afirmar((select jsonb_array_length(valor) from public.configuracoes where chave = 'beneficiarios_partilha') = 5,
  'tesoureiro sem partilha.configurar não altera percentagens');
select testes.como(:'admin', 'aal2');
select testes.afirmar((select sum((b->>'percentagem')::int) from public.configuracoes, jsonb_array_elements(valor) b where chave = 'beneficiarios_partilha') = 100,
  'modelo inicial corrigido para 100%');
select testes.esperar_erro($q$update public.configuracoes set valor = '[{"id":"a","nome":"CAP","percentagem":90}]' where chave = 'beneficiarios_partilha'$q$,
  'percentagens têm de somar 100%');
select testes.esperar_erro($q$update public.configuracoes set valor = '[{"id":"a","nome":"CAP","percentagem":50.5},{"id":"b","nome":"Distrito","percentagem":49.5}]' where chave = 'beneficiarios_partilha'$q$,
  'percentagens inteiras');
update public.configuracoes set valor = '[{"id":"a","nome":"CAP-190","percentagem":85},{"id":"b","nome":"Comité Central","percentagem":15}]' where chave = 'beneficiarios_partilha';
select testes.afirmar((select valor->0->>'percentagem' from public.configuracoes where chave = 'beneficiarios_partilha') = '85',
  'admin altera percentagens válidas');
select testes.como(:'tes', 'aal2');
select public.assinar_distribuicao(6, 2026, 'elaborado');
select testes.afirmar((select regras->0->>'percentagem' from public.aprovacoes_distribuicao where mes = 6 and ano = 2026 and etapa = 'elaborado') = '85',
  'elaboração guarda as percentagens em vigor');

-- ---------------------------------------------------------------------------
-- 12. Comunicações (notificações)
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal2');
select testes.afirmar((select count(*) from public.canais_comunicacao) = 3, 'admin vê os 3 canais');
select testes.afirmar((select count(*) from public.modelos_notificacao) = 3, 'admin vê as 3 mensagens automáticas');
select testes.esperar_erro($q$select * from privado.segredos_canais$q$, 'chaves API não são legíveis pela interface');
select testes.esperar_erro($q$select * from public.notif_config_envio()$q$, 'configuração de envio só para a Edge Function');
select testes.esperar_erro($q$update public.canais_comunicacao set activo = true$q$, 'canais só se alteram pela função');
select public.guardar_fornecedor(null, '{"nome":"Africa''s Talking — CAP-190","tipo_api":"africastalking","canais":["SMS"],"estado":"Activo","custo_sms":25,"moeda":"AOA","contacto_email":"vendas@at.example","data_inicio":"2026-12-01","data_fim":"2027-11-30"}') as forn_at \gset
select testes.afirmar((select razao_social = '' and custo_sms = 25 from public.fornecedores_comunicacao where id = :'forn_at'), 'fornecedor registado com valores por omissão');
select testes.esperar_erro($q$select public.guardar_fornecedor(null, '{"nome":"Resend SMS","tipo_api":"resend","canais":["SMS"]}')$q$, 'fornecedor não pode declarar canal que não suporta');
select testes.esperar_erro($q$select public.guardar_fornecedor(null, '{"nome":"africa''s talking — cap-190","tipo_api":"africastalking","canais":["SMS"]}')$q$, 'nomes de fornecedor únicos');
select testes.esperar_erro($q$select public.guardar_fornecedor(null, '{"nome":"Datas","tipo_api":"resend","canais":["EMAIL"],"data_inicio":"2027-01-01","data_fim":"2026-01-01"}')$q$, 'fim do contrato depois do início');
select public.guardar_canal('SMS', :'forn_at', true, false, 'CAP190', '{"utilizador":"sandbox"}', 100);
select testes.afirmar((select fornecedor = 'africastalking' and fornecedor_id = :'forn_at' from public.canais_comunicacao where canal = 'SMS'), 'canal ligado ao fornecedor registado');
select public.guardar_canal('EMAIL', null, true, false, 'cap190@exemplo.ao', '{}', 100);
select testes.afirmar((select modo_teste from public.canais_comunicacao where canal = 'EMAIL'), 'fornecedor «teste» fica sempre em modo de teste');
select testes.esperar_erro(format($q$select public.guardar_canal('EMAIL', %L, true, false, '', '{}', 100)$q$, :'forn_at'), 'fornecedor de SMS não serve para Email');
select testes.esperar_erro(format($q$select public.eliminar_fornecedor(%L)$q$, :'forn_at'), 'fornecedor em uso não é eliminado');
select testes.esperar_erro($q$select public.guardar_parametros_notificacoes(7, 8, 21, 3, '244')$q$, 'hora do envio dentro do horário permitido');
select public.guardar_parametros_notificacoes(9, 0, 24, 4, '244');  -- janela 0–24: testes independentes da hora
select testes.afirmar((select hora_envio = 9 and max_tentativas = 4 from public.parametros_notificacoes), 'parâmetros gerais guardados');
select public.definir_chave_canal('SMS', 'chave-secreta-123');
select testes.afirmar((select segredo_definido from public.canais_comunicacao where canal = 'SMS'), 'chave registada sem ser exposta');
select testes.afirmar(not exists (select 1 from public.audit_log where dados_depois::text like '%chave-secreta-123%'), 'chave não fica na auditoria');
update public.militantes set data_nascimento = (current_date - interval '30 years')::date, email = 'joao@exemplo.ao' where numero_cartao = 'CAP-0001';
select public.guardar_modelo_notificacao('ANIVERSARIO', true, '{SMS,EMAIL,SMS}', 'Parabéns {nome}', 'Feliz aniversário, {nome}!', '{}');
select testes.afirmar((select canais from public.modelos_notificacao where tipo = 'ANIVERSARIO') = '{SMS,EMAIL}', 'canais sem repetições e pela ordem');
select testes.esperar_erro($q$select public.guardar_modelo_notificacao('COBRANCA', true, '{SMS}', '', 'Pague {nome}', '{"dia_do_mes": 31}')$q$, 'dia de cobrança limitado a 1–28');
select testes.afirmar(public.gerar_notificacoes(current_date) >= 1, 'aniversário gera mensagem');
select testes.afirmar(public.gerar_notificacoes(current_date) = 0, 'sem duplicados ao gerar de novo');
select testes.afirmar((select destino from public.mensagens where tipo = 'ANIVERSARIO' and destinatario = 'João Teste') = '+244923111222'
                      and (select corpo from public.mensagens where tipo = 'ANIVERSARIO' and destinatario = 'João Teste') = 'Feliz aniversário, João Teste!',
                      'mensagem com telefone internacional e nome preenchido');
select public.guardar_modelo_notificacao('COBRANCA', true, '{EMAIL}', 'Quotas', '{nome}: {meses} quota(s), {valor}', '{"dia_do_mes": 5, "meses_minimos": 1}');
select public.gerar_notificacoes('2026-12-05');
select testes.afirmar((select destino from public.mensagens where chave like 'COBRANCA:%:2026-12' and destinatario = 'João Teste') = 'joao@exemplo.ao',
                      'cobrança mensal por email para devedor');
select testes.afirmar((select corpo from public.mensagens where chave like 'COBRANCA:%:2026-12' and destinatario = 'João Teste') like 'João Teste: % quota(s), % AKZ',
                      'cobrança com meses e valor');
select public.gerar_notificacoes('2026-12-06');
select testes.afirmar((select count(*) from public.mensagens where tipo = 'COBRANCA' and destinatario = 'João Teste') = 1, 'cobrança só no dia configurado');

select testes.como(:'tes', 'aal2');
select testes.esperar_erro($q$select public.gerar_notificacoes()$q$, 'tesoureiro não processa notificações');
select testes.esperar_erro($q$select public.guardar_canal('SMS', null, false, true, '', '{}', 10)$q$, 'tesoureiro não configura canais');
select testes.esperar_erro($q$select public.guardar_fornecedor(null, '{"nome":"X","tipo_api":"resend","canais":["EMAIL"]}')$q$, 'tesoureiro não regista fornecedores');

select testes.como(:'sec');
select testes.afirmar((select count(*) from public.mensagens) > 0, 'secretário consulta o histórico');
select testes.esperar_erro(format($q$select public.enfileirar_mensagens(array[%L]::uuid[], 'WHATSAPP', '', 'Olá {nome}')$q$,
  (select id from public.militantes where numero_cartao = 'CAP-0001')), 'canal inactivo recusado');
select testes.afirmar(public.enfileirar_mensagens(array[(select id from public.militantes where numero_cartao = 'CAP-0001')], 'SMS', '', 'Reunião amanhã, {nome}.') = 1,
  'secretário envia mensagem manual');
select testes.esperar_erro($q$select public.guardar_modelo_notificacao('CONVITE', true, '{SMS}', '', 'Convite {nome}', '{}')$q$, 'secretário não altera mensagens automáticas');
select public.cancelar_mensagem((select id from public.mensagens where tipo = 'MANUAL' limit 1));
select testes.afirmar((select estado from public.mensagens where tipo = 'MANUAL' limit 1) = 'CANCELADA', 'mensagem pendente cancelada');

reset role;
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select testes.afirmar((select count(*) from public.notif_reservar(50)) >= 2, 'Edge Function reserva as pendentes');
select testes.afirmar((select chave from public.notif_config_envio() where canal = 'SMS') = 'chave-secreta-123', 'Edge Function obtém a chave');
select public.notif_concluir(id, 'ENVIADA', null, 'AT-1', 'africastalking') from public.mensagens where estado = 'A_ENVIAR' and canal = 'SMS';
select public.notif_concluir(id, 'FALHADA', 'timeout', null, 'teste') from public.mensagens where estado = 'A_ENVIAR' and canal = 'EMAIL';
select testes.afirmar((select count(*) from public.mensagens where estado = 'ENVIADA' and id_fornecedor = 'AT-1') >= 1, 'envio registado');
select testes.afirmar((select count(*) from public.mensagens where canal = 'EMAIL' and estado = 'PENDENTE' and erro = 'timeout') >= 1, 'falha volta à fila para nova tentativa');
select testes.afirmar((select count(*) from public.mensagens where estado = 'ENVIADA' and fornecedor_id = :'forn_at') >= 1, 'mensagem entregue fica associada ao fornecedor');
reset role;
set role authenticated;
select testes.como(:'admin', 'aal2');
select testes.afirmar((select custo from public.custos_fornecedores(extract(year from now())::int, extract(month from now())::int) where fornecedor_id = :'forn_at') >= 25,
  'custo mensal estimado por fornecedor');
select public.guardar_fornecedor(:'forn_at', '{"nome":"Africa''s Talking — CAP-190","tipo_api":"africastalking","canais":["SMS"],"estado":"Suspenso"}');
select testes.afirmar((select modo_teste from public.canais_comunicacao where canal = 'SMS'), 'fornecedor suspenso põe o canal em modo de teste');
select testes.esperar_erro(format($q$select public.guardar_canal('SMS', %L, true, false, '', '{}', 100)$q$, :'forn_at'), 'fornecedor suspenso não envia a sério');

-- ---------------------------------------------------------------------------
-- 13. Central de Configurações
-- ---------------------------------------------------------------------------
select testes.como(:'admin', 'aal2');
select testes.afirmar(public.definir_configuracao('instituicao_local', '"Maianga"') = 'APLICADA', 'parâmetro simples aplicado');
select testes.afirmar((select origem = 'central' and valor_anterior = '"Ingombota"' from public.configuracoes_versoes where chave = 'instituicao_local' order by id desc limit 1),
  'versão registada com valor anterior');
select testes.afirmar(public.definir_configuracao('instituicao_local', '"Maianga"') = 'SEM_ALTERACAO', 'sem alteração não cria versão');
select testes.esperar_erro($q$select public.definir_configuracao('contacto_email', '"nao-e-email"')$q$, 'email validado');
select testes.esperar_erro($q$select public.definir_configuracao('valor_quota_padrao', '0')$q$, 'mínimo validado');
select testes.esperar_erro($q$select public.definir_configuracao('tema_predefinido', '"roxo"')$q$, 'valor fora da lista recusado');
select testes.esperar_erro($q$select public.definir_configuracao('inicio_cobranca', '"2026-13"')$q$, 'mês validado');
select testes.esperar_erro($q$select public.definir_configuracao('beneficiarios_partilha', '[]')$q$, 'parâmetro gerido noutro ecrã');
select testes.esperar_erro($q$select public.definir_configuracao('nao_existe', '1')$q$, 'parâmetro desconhecido');
update public.configuracoes set valor = '"Pirata"' where chave = 'app_nome';
select testes.afirmar((select valor from public.configuracoes where chave = 'app_nome') = '"SGI CAP-190"', 'parâmetros novos não se alteram directamente');
select testes.afirmar(public.definir_configuracao('valor_quota_padrao', '11000') = 'APLICADA', 'crítico sem segundo aprovador é aplicado');
select testes.afirmar((select origem from public.configuracoes_versoes where chave = 'valor_quota_padrao' order by id desc limit 1) = 'central_sem_aprovador',
  'e fica assinalado no histórico');
select testes.afirmar(public.configuracoes_publicas() ? 'instituicao_nome' and not (public.configuracoes_publicas() ? 'valor_quota_padrao'),
  'configurações públicas não incluem parâmetros de negócio');

-- Segundo aprovador
select public.guardar_perfil(null, 'Aprovador', 'Aprova alterações críticas', false, array['configuracoes.ver', 'configuracoes.aprovar']) as perfil_aprov \gset
select public.definir_perfil(:'novo', :'perfil_aprov', true);
select testes.afirmar(public.definir_configuracao('valor_quota_padrao', '12000', 'Novo valor aprovado em assembleia') = 'PENDENTE', 'crítico fica pendente');
select testes.afirmar((select valor from public.configuracoes where chave = 'valor_quota_padrao') = '11000', 'valor só muda depois de aprovado');
select testes.esperar_erro($q$select public.definir_configuracao('valor_quota_padrao', '13000')$q$, 'uma alteração pendente por parâmetro');
select testes.esperar_erro(format($q$select public.decidir_alteracao_configuracao(%L, true)$q$,
  (select id from public.alteracoes_configuracao where chave = 'valor_quota_padrao' and estado = 'PENDENTE')), 'quem propõe não aprova');
select testes.como(:'novo');
select public.decidir_alteracao_configuracao((select id from public.alteracoes_configuracao where chave = 'valor_quota_padrao' and estado = 'PENDENTE'), true, 'Conforme acta');
select testes.afirmar((select valor from public.configuracoes where chave = 'valor_quota_padrao') = '12000', 'aprovação aplica o valor');
select testes.afirmar((select aprovado_por = :'novo' and origem = 'aprovacao' from public.configuracoes_versoes where chave = 'valor_quota_padrao' order by id desc limit 1),
  'versão indica quem aprovou');
select testes.esperar_erro($q$select public.definir_configuracao('app_nome', '"X"')$q$, 'aprovador sem gerir não altera');
select testes.como(:'admin', 'aal2');
select public.definir_configuracao('inicio_cobranca', '"2026-03"');
select testes.como(:'novo');
select public.decidir_alteracao_configuracao((select id from public.alteracoes_configuracao where chave = 'inicio_cobranca' and estado = 'PENDENTE'), false, 'Sem fundamento');
select testes.afirmar((select valor from public.configuracoes where chave = 'inicio_cobranca') = '"2026-01"', 'rejeição mantém o valor');
select testes.como(:'admin', 'aal2');
select testes.afirmar(public.restaurar_predefinido('valor_quota_padrao') = 'PENDENTE', 'restaurar predefinido de crítico também exige aprovação');
select public.cancelar_alteracao_configuracao((select id from public.alteracoes_configuracao where chave = 'valor_quota_padrao' and estado = 'PENDENTE'));
select testes.afirmar(public.restaurar_versao_configuracao((select min(id) from public.configuracoes_versoes where chave = 'instituicao_local')) = 'APLICADA', 'restaurar versão anterior');
select testes.afirmar((select valor from public.configuracoes where chave = 'instituicao_local') = '"Ingombota"', 'valor anterior reposto');

-- Funcionalidades
select testes.afirmar('importar' = any (public.minhas_funcionalidades()), 'funcionalidade activa por omissão');
select public.guardar_funcionalidade('importar', false, false, '{}', null, null);
select public.guardar_funcionalidade('crescimento', true, true, '{}', null, null);
select public.guardar_funcionalidade('relatorios', true, false, '{}', now() + interval '1 day', null);
select testes.afirmar(not ('importar' = any (public.minhas_funcionalidades())), 'funcionalidade desligada');
select testes.afirmar(not ('relatorios' = any (public.minhas_funcionalidades())), 'activação agendada ainda não está em vigor');
select testes.afirmar('crescimento' = any (public.minhas_funcionalidades()), 'experimental visível para quem gere');
select testes.esperar_erro($q$select public.guardar_funcionalidade('relatorios', true, false, '{}', now(), now() - interval '1 day')$q$, 'período de activação coerente');
select testes.como(:'sec');
select testes.afirmar(not ('crescimento' = any (public.minhas_funcionalidades())), 'experimental escondida dos restantes');
select testes.esperar_erro($q$select public.guardar_funcionalidade('importar', true, false, '{}', null, null)$q$, 'secretário não gere funcionalidades');
select testes.esperar_erro($q$select public.definir_configuracao('app_nome', '"X"')$q$, 'secretário não altera configurações');
select testes.afirmar((select count(*) from public.configuracoes_versoes) = 0, 'secretário não vê o histórico de configurações');
select testes.afirmar((select count(*) from public.listas_referencia where lista = 'cargos') >= 14, 'listas de referência legíveis');
select testes.como(:'admin', 'aal2');
select public.guardar_funcionalidade('importar', true, false, '{}', null, null);
select public.guardar_funcionalidade('relatorios', true, false, '{}', null, null);

-- Tabelas de referência
select public.guardar_item_lista(null, 'bairros', 'Ingombota', 1, true);  -- (na migração entram os bairros já usados)
select public.guardar_item_lista(null, 'bairros', 'Maianga', 10, true);
select testes.esperar_erro($q$select public.guardar_item_lista(null, 'bairros', ' maianga ', 1, true)$q$, 'valores únicos por lista');
select testes.esperar_erro(format($q$select public.eliminar_item_lista(%L)$q$,
  (select id from public.listas_referencia where lista = 'bairros' and valor = 'Ingombota')), 'valor em uso não se elimina');
select public.eliminar_item_lista((select id from public.listas_referencia where lista = 'bairros' and valor = 'Maianga'));
select testes.afirmar(not exists (select 1 from public.listas_referencia where valor = 'Maianga'), 'valor sem uso eliminado');

-- Manutenção
select public.definir_configuracao('modo_manutencao', 'true', 'Actualização');
select testes.como(:'novo');
select public.decidir_alteracao_configuracao((select id from public.alteracoes_configuracao where chave = 'modo_manutencao' and estado = 'PENDENTE'), true);
select testes.como(:'sec');
select testes.afirmar((select count(*) from public.militantes) = 0, 'em manutenção os restantes perfis não acedem aos dados');
select testes.afirmar((select perfil from public.minha_sessao()) = 'Secretário', 'em manutenção a sessão continua identificada');
select testes.como(:'admin', 'aal2');
select testes.afirmar((select count(*) from public.militantes) > 0, 'em manutenção quem gere continua a trabalhar');
select testes.afirmar((select count(*) from public.verificar_integridade()) >= 8, 'verificação de integridade');
reset role;
select testes.afirmar(public.valor_quota_padrao() = 12000 and public.inicio_cobranca() = date '2026-01-01', 'servidor usa os parâmetros de quotas configurados');
set role authenticated;
select testes.afirmar((select count(*) from public.tarefas_agendadas()) = 0, 'tarefas agendadas (sem pg_cron localmente)');
select public.definir_configuracao('modo_manutencao', 'false');
select testes.como(:'novo');
select public.decidir_alteracao_configuracao((select id from public.alteracoes_configuracao where chave = 'modo_manutencao' and estado = 'PENDENTE'), true);
select testes.como(:'sec');
select testes.afirmar((select count(*) from public.militantes) > 0, 'fim da manutenção repõe o acesso');

reset role;
\echo 'Todos os testes de segurança da base de dados passaram.'
