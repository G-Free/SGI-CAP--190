-- =============================================================================
-- Módulo de Comunicações (notificações por SMS, Email e WhatsApp)
--
--  * canais_comunicacao   — um registo por canal: fornecedor da API, remetente,
--                           parâmetros públicos, modo de teste, limite diário.
--  * privado.segredos_canais — chaves das APIs (nunca legíveis pela interface;
--                           só a Edge Function «notificacoes», com service_role).
--  * modelos_notificacao  — regras automáticas (cobrança, aniversário, convite)
--                           com o texto, canais por ordem de preferência e
--                           parâmetros.
--  * mensagens            — fila e histórico de todas as mensagens.
--
-- Fluxo: gerar_notificacoes() cria as mensagens automáticas do dia (sem
-- duplicados, pela coluna «chave»); a Edge Function reserva as pendentes,
-- envia pelo fornecedor de cada canal (ou simula em modo de teste) e regista o
-- resultado. O agendamento diário fica na migração seguinte (pg_cron).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Permissões
-- -----------------------------------------------------------------------------
insert into public.permissoes (codigo, modulo, descricao, ordem) values
  ('notificacoes.ver',        'Comunicações', 'Consultar o histórico de mensagens enviadas',                 80),
  ('notificacoes.enviar',     'Comunicações', 'Enviar mensagens aos militantes e processar a fila',           81),
  ('notificacoes.configurar', 'Comunicações', 'Configurar canais (APIs), mensagens automáticas e modelos',    82)
on conflict (codigo) do nothing;

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x from public.perfis p,
  unnest(array['notificacoes.ver', 'notificacoes.enviar', 'notificacoes.configurar']) x
 where p.sistema
on conflict do nothing;

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x from public.perfis p, unnest(array['notificacoes.ver', 'notificacoes.enviar']) x
 where p.nome = 'Secretário'
on conflict do nothing;

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, 'notificacoes.ver' from public.perfis p where p.nome = 'Tesoureiro'
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Tipos e tabelas
-- -----------------------------------------------------------------------------
create type public.canal_comunicacao as enum ('SMS', 'EMAIL', 'WHATSAPP');
create type public.tipo_notificacao as enum ('COBRANCA', 'ANIVERSARIO', 'CONVITE', 'MANUAL', 'TESTE');
create type public.estado_mensagem as enum ('PENDENTE', 'A_ENVIAR', 'ENVIADA', 'SIMULADA', 'FALHADA', 'CANCELADA');

create table public.canais_comunicacao (
  canal            public.canal_comunicacao primary key,
  fornecedor       text not null default 'teste',
  activo           boolean not null default false,
  modo_teste       boolean not null default true,
  remetente        text not null default '' check (char_length(remetente) <= 120),
  parametros       jsonb not null default '{}'::jsonb check (jsonb_typeof(parametros) = 'object' and pg_column_size(parametros) <= 4000),
  limite_diario    int not null default 500 check (limite_diario between 1 and 100000),
  segredo_definido boolean not null default false,
  updated_at       timestamptz not null default now(),
  updated_by       uuid default auth.uid(),
  constraint canais_fornecedor_valido check (
    (canal = 'SMS'      and fornecedor in ('teste', 'africastalking', 'twilio', 'brevo')) or
    (canal = 'EMAIL'    and fornecedor in ('teste', 'resend', 'brevo')) or
    (canal = 'WHATSAPP' and fornecedor in ('teste', 'meta', 'twilio'))
  )
);
insert into public.canais_comunicacao (canal) values ('SMS'), ('EMAIL'), ('WHATSAPP');

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table privado.segredos_canais (
  canal       public.canal_comunicacao primary key,
  segredo     text not null,
  definido_em timestamptz not null default now()
);
-- Parâmetros internos (segredo do agendamento, URL das funções).
create table privado.parametros_sistema (
  chave text primary key,
  valor text not null
);
insert into privado.parametros_sistema (chave, valor)
values ('segredo_agendamento', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict do nothing;
revoke all on all tables in schema privado from public, anon, authenticated;

create table public.modelos_notificacao (
  tipo        public.tipo_notificacao primary key check (tipo in ('COBRANCA', 'ANIVERSARIO', 'CONVITE')),
  activo      boolean not null default false,
  canais      public.canal_comunicacao[] not null default '{SMS}' check (cardinality(canais) between 1 and 3),
  assunto     text not null default '' check (char_length(assunto) <= 160),
  corpo       text not null check (char_length(btrim(corpo)) between 5 and 1000),
  parametros  jsonb not null default '{}'::jsonb check (jsonb_typeof(parametros) = 'object'),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);
insert into public.modelos_notificacao (tipo, canais, assunto, corpo, parametros) values
  ('COBRANCA', '{SMS,EMAIL}', 'Quotas em atraso — CAP-190',
   'Caro(a) camarada {nome}, tem {meses} quota(s) em atraso ({valor}). Regularize junto da Tesouraria do CAP-190. Obrigado!',
   '{"meses_minimos": 2, "dia_do_mes": 5}'),
  ('ANIVERSARIO', '{SMS,EMAIL}', 'Feliz Aniversário, Camarada!',
   'Caro(a) camarada {nome}, o CAP-190 deseja-lhe um feliz aniversário, muita saúde e sucessos! Unidade, Trabalho e Disciplina.',
   '{}'),
  ('CONVITE', '{SMS,EMAIL}', 'Convite: {actividade}',
   'Caro(a) camarada {nome}, está convidado(a) para «{actividade}» no dia {data}, em {local}. Contamos com a sua presença! CAP-190',
   '{"dias_antes": 2}');

create table public.mensagens (
  id                uuid primary key default gen_random_uuid(),
  tipo              public.tipo_notificacao not null,
  canal             public.canal_comunicacao not null,
  militante_id      uuid references public.militantes (id) on delete set null,
  actividade_id     uuid references public.actividades (id) on delete set null,
  destinatario      text not null default '' check (char_length(destinatario) <= 160),
  destino           text not null check (char_length(destino) between 3 and 200),
  assunto           text not null default '' check (char_length(assunto) <= 200),
  corpo             text not null check (char_length(corpo) between 1 and 2000),
  estado            public.estado_mensagem not null default 'PENDENTE',
  tentativas        smallint not null default 0,
  erro              text check (char_length(erro) <= 500),
  id_fornecedor     text,
  fornecedor        text,
  chave             text unique,
  agendado_para     timestamptz not null default now(),
  criado_em         timestamptz not null default now(),
  criado_por        uuid default auth.uid(),
  enviado_em        timestamptz
);
create index mensagens_fila_idx on public.mensagens (agendado_para) where estado = 'PENDENTE';
create index mensagens_criado_idx on public.mensagens (criado_em desc);
create index mensagens_militante_idx on public.mensagens (militante_id);

alter table public.canais_comunicacao enable row level security;
alter table public.modelos_notificacao enable row level security;
alter table public.mensagens enable row level security;
revoke all on public.canais_comunicacao, public.modelos_notificacao, public.mensagens from anon, authenticated;
grant select on public.canais_comunicacao, public.modelos_notificacao, public.mensagens to authenticated;

create policy canais_ler on public.canais_comunicacao for select to authenticated
  using ((select public.tem_permissao('notificacoes.ver')) or (select public.tem_permissao('notificacoes.configurar')));
create policy modelos_ler on public.modelos_notificacao for select to authenticated
  using ((select public.tem_permissao('notificacoes.ver')) or (select public.tem_permissao('notificacoes.configurar')));
create policy mensagens_ler on public.mensagens for select to authenticated
  using ((select public.tem_permissao('notificacoes.ver')));

-- -----------------------------------------------------------------------------
-- 3. Funções auxiliares
-- -----------------------------------------------------------------------------
-- Telefone em formato internacional (+244 por omissão para números de 9 dígitos).
create or replace function public.telefone_internacional(p text)
returns text language sql immutable set search_path = public
as $$
  select case
    when d is null or length(d) < 9 then null
    when length(d) = 9 then '+244' || d
    else '+' || d
  end
  from (select nullif(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '') as d) x
$$;

create or replace function public.substituir_campos(p_texto text, p_campos jsonb)
returns text language plpgsql immutable set search_path = public
as $$
declare
  k text;
  r text := p_texto;
begin
  for k in select jsonb_object_keys(p_campos) loop
    r := replace(r, '{' || k || '}', coalesce(p_campos ->> k, ''));
  end loop;
  return r;
end;
$$;

-- Primeiro canal (pela ordem dada) que está activo e para o qual o militante tem contacto.
create or replace function public.destino_militante(p_canais public.canal_comunicacao[], p_telefone text, p_email text)
returns table (canal public.canal_comunicacao, destino text)
language sql stable set search_path = public
as $$
  select c.canal,
         case when c.canal = 'EMAIL' then nullif(btrim(p_email), '') else public.telefone_internacional(p_telefone) end
    from unnest(p_canais) with ordinality as u(canal, ordem)
    join public.canais_comunicacao c on c.canal = u.canal and c.activo
   where case when c.canal = 'EMAIL' then nullif(btrim(p_email), '') is not null
              else public.telefone_internacional(p_telefone) is not null end
   order by u.ordem
   limit 1
$$;

-- Meses de quota em falta até à data (mesma regra de src/lib/quotas.ts: cobrança desde Jan/2026).
create or replace function public.meses_em_atraso(p_militante uuid, p_data date)
returns int language sql stable set search_path = public
as $$
  with m as (
    select greatest(date '2026-01-01', date_trunc('month', data_admissao)::date) as inicio
      from public.militantes where id = p_militante and estado = 'Activo' and deleted_at is null
  ),
  exigidos as (
    select generate_series(m.inicio, date_trunc('month', p_data)::date, interval '1 month')::date as mes from m
  )
  select count(*)::int from exigidos e
   where not exists (select 1 from public.quotas q
                      where q.militante_id = p_militante and q.estado = 'PAGO'
                        and q.ano = extract(year from e.mes) and q.mes = extract(month from e.mes))
$$;

create or replace function public.formatar_akz(p numeric)
returns text language sql immutable
as $$ select replace(to_char(p, 'FM999G999G999G990'), ',', ' ') || ' AKZ' $$;

-- Pode correr: agendamento (postgres/service_role) ou utilizador com a permissão.
create or replace function public.pode_processar_notificacoes()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce(auth.role(), '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin')
      or public.tem_permissao('notificacoes.enviar')
$$;

-- -----------------------------------------------------------------------------
-- 4. Geração das mensagens automáticas
-- -----------------------------------------------------------------------------
create or replace function public.gerar_notificacoes(p_data date default null)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_data   date := coalesce(p_data, (now() at time zone 'Africa/Luanda')::date);
  v_mod    public.modelos_notificacao;
  v_total  int := 0;
  v_n      int;
  v_minimo int;
  v_dias   int;
begin
  if not public.pode_processar_notificacoes() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;

  -- Aniversários (29/02 festeja-se a 28/02 nos anos comuns)
  select * into v_mod from public.modelos_notificacao where tipo = 'ANIVERSARIO' and activo;
  if found then
    insert into public.mensagens (tipo, canal, militante_id, destinatario, destino, assunto, corpo, chave, criado_por)
    select 'ANIVERSARIO', d.canal, m.id, m.nome, d.destino,
           public.substituir_campos(v_mod.assunto, jsonb_build_object('nome', m.nome)),
           public.substituir_campos(v_mod.corpo, jsonb_build_object('nome', m.nome)),
           'ANIVERSARIO:' || m.id || ':' || extract(year from v_data), null
      from public.militantes m
      cross join lateral public.destino_militante(v_mod.canais, m.telefone, m.email) d
     where m.deleted_at is null and m.estado = 'Activo' and m.consentimento_em is not null
       and m.data_nascimento is not null
       and extract(month from m.data_nascimento) = extract(month from v_data)
       and (extract(day from m.data_nascimento) = extract(day from v_data)
            or (extract(month from v_data) = 2 and extract(day from v_data) = 28
                and extract(day from m.data_nascimento) = 29
                and extract(day from (v_data + 1)) = 1))
    on conflict (chave) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end if;

  -- Cobrança (no dia do mês configurado, uma vez por mês)
  select * into v_mod from public.modelos_notificacao where tipo = 'COBRANCA' and activo;
  if found and extract(day from v_data) = coalesce((v_mod.parametros ->> 'dia_do_mes')::int, 5) then
    v_minimo := greatest(1, coalesce((v_mod.parametros ->> 'meses_minimos')::int, 1));
    insert into public.mensagens (tipo, canal, militante_id, destinatario, destino, assunto, corpo, chave, criado_por)
    select 'COBRANCA', d.canal, x.id, x.nome, d.destino,
           public.substituir_campos(v_mod.assunto, x.campos),
           public.substituir_campos(v_mod.corpo, x.campos),
           'COBRANCA:' || x.id || ':' || to_char(v_data, 'YYYY-MM'), null
      from (select m.*, a.meses,
                   jsonb_build_object('nome', m.nome, 'meses', a.meses,
                                      'valor', public.formatar_akz(a.meses * 10000)) as campos
              from public.militantes m
              cross join lateral (select public.meses_em_atraso(m.id, v_data) as meses) a
             where m.deleted_at is null and m.estado = 'Activo' and m.consentimento_em is not null) x
      cross join lateral public.destino_militante(v_mod.canais, x.telefone, x.email) d
     where x.meses >= v_minimo
    on conflict (chave) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end if;

  -- Convites (X dias antes de cada actividade planeada ou em curso)
  select * into v_mod from public.modelos_notificacao where tipo = 'CONVITE' and activo;
  if found then
    v_dias := greatest(0, coalesce((v_mod.parametros ->> 'dias_antes')::int, 2));
    insert into public.mensagens (tipo, canal, militante_id, actividade_id, destinatario, destino, assunto, corpo, chave, criado_por)
    select 'CONVITE', d.canal, m.id, a.id, m.nome, d.destino,
           public.substituir_campos(v_mod.assunto, c.campos),
           public.substituir_campos(v_mod.corpo, c.campos),
           'CONVITE:' || a.id || ':' || m.id, null
      from public.actividades a
      cross join public.militantes m
      cross join lateral (select jsonb_build_object('nome', m.nome, 'actividade', a.titulo,
                                                    'data', to_char(a.data, 'DD/MM/YYYY'), 'local', a.local) as campos) c
      cross join lateral public.destino_militante(v_mod.canais, m.telefone, m.email) d
     where a.data = v_data + v_dias and a.estado in ('Planeada', 'Em Progresso')
       and m.deleted_at is null and m.estado = 'Activo' and m.consentimento_em is not null
    on conflict (chave) do nothing;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end if;

  return v_total;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Envio manual, teste, cancelar e repetir
-- -----------------------------------------------------------------------------
create or replace function public.enfileirar_mensagens(
  p_militantes uuid[], p_canal public.canal_comunicacao, p_assunto text, p_corpo text)
returns int
language plpgsql security definer set search_path = public
as $$
declare v_n int;
begin
  if not public.tem_permissao('notificacoes.enviar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.canais_comunicacao where canal = p_canal and activo) then
    raise exception 'O canal % não está activo. Active-o em Comunicações → Canais.', p_canal using errcode = 'P0001';
  end if;
  if cardinality(p_militantes) is null or cardinality(p_militantes) = 0 or cardinality(p_militantes) > 5000 then
    raise exception 'Seleccione entre 1 e 5000 destinatários.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_corpo, ''))) < 5 or char_length(p_corpo) > 1000 then
    raise exception 'A mensagem deve ter entre 5 e 1000 caracteres.' using errcode = '22023';
  end if;

  insert into public.mensagens (tipo, canal, militante_id, destinatario, destino, assunto, corpo)
  select 'MANUAL', p_canal, m.id, m.nome, d.destino,
         public.substituir_campos(left(coalesce(p_assunto, ''), 160), jsonb_build_object('nome', m.nome)),
         public.substituir_campos(p_corpo, jsonb_build_object('nome', m.nome))
    from public.militantes m
    cross join lateral public.destino_militante(array[p_canal], m.telefone, m.email) d
   where m.id = any (p_militantes) and m.deleted_at is null and m.consentimento_em is not null;
  get diagnostics v_n = row_count;

  insert into public.audit_log (tabela, operacao, registo_id, dados_depois)
  values ('mensagens', 'ENVIO_MANUAL', p_canal::text,
          jsonb_build_object('pedidos', cardinality(p_militantes), 'em_fila', v_n, 'assunto', left(p_assunto, 160)));
  return v_n;
end;
$$;

create or replace function public.enviar_mensagem_teste(p_canal public.canal_comunicacao, p_destino text, p_corpo text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
  v_destino text := case when p_canal = 'EMAIL' then btrim(p_destino) else public.telefone_internacional(p_destino) end;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if v_destino is null or (p_canal = 'EMAIL' and v_destino !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Destino inválido.' using errcode = '22023';
  end if;
  insert into public.mensagens (tipo, canal, destinatario, destino, assunto, corpo)
  values ('TESTE', p_canal, 'Teste', v_destino, 'Teste SGI CAP-190',
          coalesce(nullif(btrim(p_corpo), ''), 'Mensagem de teste do SGI CAP-190.'))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancelar_mensagem(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('notificacoes.enviar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.mensagens set estado = 'CANCELADA'
   where id = p_id and estado in ('PENDENTE', 'FALHADA');
  if not found then raise exception 'Só é possível cancelar mensagens pendentes ou falhadas.' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.repetir_mensagem(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('notificacoes.enviar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.mensagens set estado = 'PENDENTE', tentativas = 0, erro = null, agendado_para = now()
   where id = p_id and estado = 'FALHADA';
  if not found then raise exception 'Só é possível repetir mensagens falhadas.' using errcode = 'P0001'; end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Configuração (canais, chaves API e mensagens automáticas)
-- -----------------------------------------------------------------------------
create or replace function public.guardar_canal(
  p_canal public.canal_comunicacao, p_fornecedor text, p_activo boolean, p_modo_teste boolean,
  p_remetente text, p_parametros jsonb, p_limite_diario int)
returns void
language plpgsql security definer set search_path = public
as $$
declare antes jsonb;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_each(coalesce(p_parametros, '{}')) where jsonb_typeof(value) not in ('string', 'number', 'boolean')) then
    raise exception 'Parâmetros inválidos.' using errcode = '22023';
  end if;
  select to_jsonb(c) into antes from public.canais_comunicacao c where canal = p_canal;
  update public.canais_comunicacao
     set fornecedor = p_fornecedor, activo = p_activo, modo_teste = p_modo_teste or p_fornecedor = 'teste',
         remetente = btrim(coalesce(p_remetente, '')), parametros = coalesce(p_parametros, '{}'),
         limite_diario = p_limite_diario, updated_at = now(), updated_by = auth.uid()
   where canal = p_canal;
  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  select 'canais_comunicacao', 'UPDATE', p_canal::text, antes, to_jsonb(c) from public.canais_comunicacao c where canal = p_canal;
end;
$$;

-- A chave nunca é devolvida à interface; só fica registado que foi definida.
create or replace function public.definir_chave_canal(p_canal public.canal_comunicacao, p_chave text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_chave, '')), '') is null then
    delete from privado.segredos_canais where canal = p_canal;
  else
    if char_length(p_chave) > 2000 then raise exception 'Chave demasiado longa.' using errcode = '22023'; end if;
    insert into privado.segredos_canais (canal, segredo) values (p_canal, btrim(p_chave))
    on conflict (canal) do update set segredo = excluded.segredo, definido_em = now();
  end if;
  update public.canais_comunicacao set segredo_definido = (nullif(btrim(coalesce(p_chave, '')), '') is not null),
         updated_at = now(), updated_by = auth.uid()
   where canal = p_canal;
  insert into public.audit_log (tabela, operacao, registo_id, dados_depois)
  values ('canais_comunicacao', case when nullif(btrim(coalesce(p_chave, '')), '') is null then 'CHAVE_REMOVIDA' else 'CHAVE_DEFINIDA' end,
          p_canal::text, null);
end;
$$;

create or replace function public.guardar_modelo_notificacao(
  p_tipo public.tipo_notificacao, p_activo boolean, p_canais public.canal_comunicacao[],
  p_assunto text, p_corpo text, p_parametros jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare antes jsonb;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if (p_parametros ? 'dia_do_mes') and ((p_parametros ->> 'dia_do_mes')::int not between 1 and 28) then
    raise exception 'O dia do mês da cobrança deve estar entre 1 e 28.' using errcode = '22023';
  end if;
  if (p_parametros ? 'meses_minimos') and ((p_parametros ->> 'meses_minimos')::int not between 1 and 24) then
    raise exception 'Meses mínimos em atraso entre 1 e 24.' using errcode = '22023';
  end if;
  if (p_parametros ? 'dias_antes') and ((p_parametros ->> 'dias_antes')::int not between 0 and 30) then
    raise exception 'Dias de antecedência do convite entre 0 e 30.' using errcode = '22023';
  end if;
  select to_jsonb(m) into antes from public.modelos_notificacao m where tipo = p_tipo;
  update public.modelos_notificacao
     set activo = p_activo, canais = (select array_agg(distinct_c order by o) from (
                                        select c as distinct_c, min(o) as o from unnest(p_canais) with ordinality u(c, o) group by c) z),
         assunto = btrim(coalesce(p_assunto, '')), corpo = p_corpo, parametros = coalesce(p_parametros, '{}'),
         updated_at = now(), updated_by = auth.uid()
   where tipo = p_tipo;
  if not found then raise exception 'Tipo de mensagem automática inválido.' using errcode = '22023'; end if;
  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  select 'modelos_notificacao', 'UPDATE', p_tipo::text, antes, to_jsonb(m) from public.modelos_notificacao m where tipo = p_tipo;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Funções da Edge Function «notificacoes» (só service_role)
-- -----------------------------------------------------------------------------
create or replace function public.notif_config_envio()
returns table (canal public.canal_comunicacao, fornecedor text, activo boolean, modo_teste boolean,
               remetente text, parametros jsonb, limite_diario int, chave text)
language sql stable security definer set search_path = public
as $$
  select c.canal, c.fornecedor, c.activo, c.modo_teste, c.remetente, c.parametros, c.limite_diario, s.segredo
    from public.canais_comunicacao c left join privado.segredos_canais s on s.canal = c.canal
$$;

create or replace function public.notif_segredo_agendamento_valido(p_segredo text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from privado.parametros_sistema where chave = 'segredo_agendamento' and valor = p_segredo)
$$;

-- Reserva até p_limite mensagens pendentes, respeitando o limite diário de cada canal.
create or replace function public.notif_reservar(p_limite int default 100)
returns setof public.mensagens
language plpgsql security definer set search_path = public
as $$
begin
  -- Mensagens presas em «A_ENVIAR» há mais de 30 minutos voltam à fila.
  update public.mensagens set estado = 'PENDENTE'
   where estado = 'A_ENVIAR' and agendado_para < now() - interval '30 minutes';

  return query
  with enviados as (
    select m.canal, count(*) as n from public.mensagens m
     where m.estado in ('ENVIADA', 'A_ENVIAR') and m.agendado_para >= date_trunc('day', now())
     group by m.canal
  ),
  candidatos as (
    select m.id, row_number() over (partition by m.canal order by m.agendado_para, m.criado_em) as ordem,
           c.limite_diario - coalesce(e.n, 0) as restante
      from public.mensagens m
      join public.canais_comunicacao c on c.canal = m.canal
      left join enviados e on e.canal = m.canal
     where m.estado = 'PENDENTE' and m.agendado_para <= now()
  ),
  escolhidos as (
    select m.id from public.mensagens m join candidatos k on k.id = m.id
     where k.ordem <= k.restante
     order by m.agendado_para
     limit greatest(1, least(p_limite, 500))
     for update of m skip locked
  )
  update public.mensagens m
     set estado = 'A_ENVIAR', tentativas = m.tentativas + 1, agendado_para = now()
    from escolhidos e where m.id = e.id
  returning m.*;
end;
$$;

-- Regista o resultado: ENVIADA, SIMULADA ou FALHADA (com nova tentativa até 3 vezes).
create or replace function public.notif_concluir(
  p_id uuid, p_estado public.estado_mensagem, p_erro text default null,
  p_id_fornecedor text default null, p_fornecedor text default null, p_definitivo boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.mensagens m
     set estado = case
                    when p_estado = 'FALHADA' and not p_definitivo and m.tentativas < 3 then 'PENDENTE'
                    else p_estado end,
         agendado_para = case when p_estado = 'FALHADA' then now() + (m.tentativas * interval '20 minutes') else m.agendado_para end,
         erro = left(p_erro, 500),
         id_fornecedor = left(p_id_fornecedor, 200),
         fornecedor = p_fornecedor,
         enviado_em = case when p_estado in ('ENVIADA', 'SIMULADA') then now() else m.enviado_em end
   where m.id = p_id and m.estado = 'A_ENVIAR';
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Privilégios
-- -----------------------------------------------------------------------------
revoke all on function
  public.telefone_internacional(text),
  public.substituir_campos(text, jsonb),
  public.destino_militante(public.canal_comunicacao[], text, text),
  public.meses_em_atraso(uuid, date),
  public.formatar_akz(numeric),
  public.pode_processar_notificacoes(),
  public.gerar_notificacoes(date),
  public.enfileirar_mensagens(uuid[], public.canal_comunicacao, text, text),
  public.enviar_mensagem_teste(public.canal_comunicacao, text, text),
  public.cancelar_mensagem(uuid),
  public.repetir_mensagem(uuid),
  public.guardar_canal(public.canal_comunicacao, text, boolean, boolean, text, jsonb, int),
  public.definir_chave_canal(public.canal_comunicacao, text),
  public.guardar_modelo_notificacao(public.tipo_notificacao, boolean, public.canal_comunicacao[], text, text, jsonb),
  public.notif_config_envio(),
  public.notif_segredo_agendamento_valido(text),
  public.notif_reservar(int),
  public.notif_concluir(uuid, public.estado_mensagem, text, text, text, boolean)
from public, anon, authenticated;

grant execute on function
  public.gerar_notificacoes(date),
  public.enfileirar_mensagens(uuid[], public.canal_comunicacao, text, text),
  public.enviar_mensagem_teste(public.canal_comunicacao, text, text),
  public.cancelar_mensagem(uuid),
  public.repetir_mensagem(uuid),
  public.guardar_canal(public.canal_comunicacao, text, boolean, boolean, text, jsonb, int),
  public.definir_chave_canal(public.canal_comunicacao, text),
  public.guardar_modelo_notificacao(public.tipo_notificacao, boolean, public.canal_comunicacao[], text, text, jsonb)
to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema privado to service_role;
    grant select on public.mensagens, public.canais_comunicacao, public.modelos_notificacao to service_role;
    grant execute on function
      public.gerar_notificacoes(date),
      public.notif_config_envio(),
      public.notif_segredo_agendamento_valido(text),
      public.notif_reservar(int),
      public.notif_concluir(uuid, public.estado_mensagem, text, text, text, boolean)
    to service_role;
  end if;
end $$;
