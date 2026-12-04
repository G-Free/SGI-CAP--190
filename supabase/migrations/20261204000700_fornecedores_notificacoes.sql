-- =============================================================================
-- Fornecedores de comunicações e parâmetros gerais das notificações
--
--  * fornecedores_comunicacao — registo completo de cada fornecedor/conta:
--    empresa, contactos, contrato, custos por mensagem e dados técnicos
--    (identificador da conta, remetentes aprovados, endereços do painel).
--    A chave da API continua por canal, em privado.segredos_canais.
--  * canais_comunicacao.fornecedor_id — cada canal usa um fornecedor registado.
--  * mensagens.fornecedor_id — quem entregou cada mensagem (custos por fornecedor).
--  * parametros_notificacoes — hora do envio diário, horário permitido,
--    tentativas máximas e indicativo do país.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fornecedores
-- -----------------------------------------------------------------------------
create table public.fornecedores_comunicacao (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null check (char_length(btrim(nome)) between 2 and 120),
  tipo_api           text not null check (tipo_api in ('africastalking', 'twilio', 'brevo', 'resend', 'meta')),
  canais             public.canal_comunicacao[] not null check (cardinality(canais) between 1 and 3),
  estado             text not null default 'Em avaliação' check (estado in ('Em avaliação', 'Activo', 'Suspenso', 'Encerrado')),
  -- Empresa
  razao_social       text not null default '' check (char_length(razao_social) <= 200),
  nif                text not null default '' check (char_length(nif) <= 40),
  pais               text not null default '' check (char_length(pais) <= 80),
  morada             text not null default '' check (char_length(morada) <= 300),
  site               text not null default '' check (char_length(site) <= 200),
  -- Contactos
  contacto_nome      text not null default '' check (char_length(contacto_nome) <= 120),
  contacto_email     text not null default '' check (char_length(contacto_email) <= 160),
  contacto_telefone  text not null default '' check (char_length(contacto_telefone) <= 40),
  suporte_email      text not null default '' check (char_length(suporte_email) <= 160),
  suporte_telefone   text not null default '' check (char_length(suporte_telefone) <= 40),
  -- Contrato e custos
  numero_contrato    text not null default '' check (char_length(numero_contrato) <= 80),
  plano              text not null default '' check (char_length(plano) <= 120),
  modalidade         text not null default 'Pré-pago' check (modalidade in ('Pré-pago', 'Pós-pago', 'Gratuito/teste')),
  data_inicio        date,
  data_fim           date,
  moeda              text not null default 'AOA' check (moeda in ('AOA', 'USD', 'EUR')),
  custo_sms          numeric(12, 4) check (custo_sms >= 0),
  custo_email        numeric(12, 4) check (custo_email >= 0),
  custo_whatsapp     numeric(12, 4) check (custo_whatsapp >= 0),
  orcamento_mensal   numeric(14, 2) check (orcamento_mensal >= 0),
  -- Dados técnicos (não secretos)
  conta_identificador text not null default '' check (char_length(conta_identificador) <= 200),
  remetentes_aprovados text not null default '' check (char_length(remetentes_aprovados) <= 500),
  url_painel         text not null default '' check (char_length(url_painel) <= 300),
  url_documentacao   text not null default '' check (char_length(url_documentacao) <= 300),
  observacoes        text not null default '' check (char_length(observacoes) <= 2000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint fornecedor_datas check (data_fim is null or data_inicio is null or data_fim >= data_inicio),
  constraint fornecedor_canais_validos check (
    (tipo_api = 'africastalking' and canais <@ '{SMS}') or
    (tipo_api = 'twilio'         and canais <@ '{SMS,WHATSAPP}') or
    (tipo_api = 'brevo'          and canais <@ '{SMS,EMAIL}') or
    (tipo_api = 'resend'         and canais <@ '{EMAIL}') or
    (tipo_api = 'meta'           and canais <@ '{WHATSAPP}')
  )
);
create unique index fornecedores_nome_unico on public.fornecedores_comunicacao (lower(btrim(nome)));

alter table public.fornecedores_comunicacao enable row level security;
revoke all on public.fornecedores_comunicacao from anon, authenticated;
grant select on public.fornecedores_comunicacao to authenticated;
create policy fornecedores_ler on public.fornecedores_comunicacao for select to authenticated
  using ((select public.tem_permissao('notificacoes.ver')) or (select public.tem_permissao('notificacoes.configurar')));

create trigger auditar after insert or update or delete on public.fornecedores_comunicacao
  for each row execute function public.tg_auditar();
create trigger fornecedores_carimbo before update on public.fornecedores_comunicacao
  for each row execute function public.tg_carimbar();

alter table public.canais_comunicacao
  add column fornecedor_id uuid references public.fornecedores_comunicacao (id) on delete set null;
alter table public.mensagens
  add column fornecedor_id uuid references public.fornecedores_comunicacao (id) on delete set null;
create index mensagens_fornecedor_idx on public.mensagens (fornecedor_id, enviado_em);

-- Grava (cria ou altera) um fornecedor a partir de um objecto JSON.
create or replace function public.guardar_fornecedor(p_id uuid, p_dados jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid := p_id;
  r public.fornecedores_comunicacao;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_dados) <> 'object' then
    raise exception 'Dados inválidos.' using errcode = '22023';
  end if;
  r := jsonb_populate_record(null::public.fornecedores_comunicacao, p_dados);
  if exists (select 1 from public.fornecedores_comunicacao
              where lower(btrim(nome)) = lower(btrim(r.nome)) and id is distinct from v_id) then
    raise exception 'Já existe um fornecedor com esse nome.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.fornecedores_comunicacao (
      nome, tipo_api, canais, estado, razao_social, nif, pais, morada, site,
      contacto_nome, contacto_email, contacto_telefone, suporte_email, suporte_telefone,
      numero_contrato, plano, modalidade, data_inicio, data_fim, moeda,
      custo_sms, custo_email, custo_whatsapp, orcamento_mensal,
      conta_identificador, remetentes_aprovados, url_painel, url_documentacao, observacoes)
    values (
      btrim(r.nome), r.tipo_api, r.canais, coalesce(r.estado, 'Em avaliação'),
      coalesce(r.razao_social, ''), coalesce(r.nif, ''), coalesce(r.pais, ''), coalesce(r.morada, ''), coalesce(r.site, ''),
      coalesce(r.contacto_nome, ''), coalesce(r.contacto_email, ''), coalesce(r.contacto_telefone, ''),
      coalesce(r.suporte_email, ''), coalesce(r.suporte_telefone, ''),
      coalesce(r.numero_contrato, ''), coalesce(r.plano, ''), coalesce(r.modalidade, 'Pré-pago'), r.data_inicio, r.data_fim,
      coalesce(r.moeda, 'AOA'), r.custo_sms, r.custo_email, r.custo_whatsapp, r.orcamento_mensal,
      coalesce(r.conta_identificador, ''), coalesce(r.remetentes_aprovados, ''), coalesce(r.url_painel, ''),
      coalesce(r.url_documentacao, ''), coalesce(r.observacoes, ''))
    returning id into v_id;
  else
    update public.fornecedores_comunicacao set
      nome = btrim(r.nome), tipo_api = r.tipo_api, canais = r.canais, estado = coalesce(r.estado, estado),
      razao_social = coalesce(r.razao_social, ''), nif = coalesce(r.nif, ''), pais = coalesce(r.pais, ''),
      morada = coalesce(r.morada, ''), site = coalesce(r.site, ''),
      contacto_nome = coalesce(r.contacto_nome, ''), contacto_email = coalesce(r.contacto_email, ''),
      contacto_telefone = coalesce(r.contacto_telefone, ''), suporte_email = coalesce(r.suporte_email, ''),
      suporte_telefone = coalesce(r.suporte_telefone, ''),
      numero_contrato = coalesce(r.numero_contrato, ''), plano = coalesce(r.plano, ''),
      modalidade = coalesce(r.modalidade, 'Pré-pago'), data_inicio = r.data_inicio, data_fim = r.data_fim,
      moeda = coalesce(r.moeda, 'AOA'), custo_sms = r.custo_sms, custo_email = r.custo_email,
      custo_whatsapp = r.custo_whatsapp, orcamento_mensal = r.orcamento_mensal,
      conta_identificador = coalesce(r.conta_identificador, ''), remetentes_aprovados = coalesce(r.remetentes_aprovados, ''),
      url_painel = coalesce(r.url_painel, ''), url_documentacao = coalesce(r.url_documentacao, ''),
      observacoes = coalesce(r.observacoes, '')
    where id = v_id;
    if not found then raise exception 'Fornecedor não encontrado.' using errcode = 'P0001'; end if;

    -- Um canal não pode ficar ligado a um fornecedor que deixou de o suportar
    -- ou que foi suspenso/encerrado: o canal passa a modo de teste.
    update public.canais_comunicacao c
       set modo_teste = true, updated_at = now(), updated_by = auth.uid()
     where c.fornecedor_id = v_id and not c.modo_teste
       and (not (c.canal = any (r.canais)) or r.estado in ('Suspenso', 'Encerrado') or c.fornecedor <> r.tipo_api);
  end if;
  return v_id;
end;
$$;

create or replace function public.eliminar_fornecedor(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from public.canais_comunicacao where fornecedor_id = p_id) then
    raise exception 'O fornecedor está ligado a um canal. Escolha outro fornecedor nesse canal antes de o eliminar.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.mensagens where fornecedor_id = p_id) then
    raise exception 'Há mensagens entregues por este fornecedor. Mude o estado para «Encerrado» em vez de o eliminar.' using errcode = 'P0001';
  end if;
  delete from public.fornecedores_comunicacao where id = p_id;
end;
$$;

-- Canal ligado a um fornecedor registado (substitui a versão anterior).
drop function public.guardar_canal(public.canal_comunicacao, text, boolean, boolean, text, jsonb, int);
create or replace function public.guardar_canal(
  p_canal public.canal_comunicacao, p_fornecedor_id uuid, p_activo boolean, p_modo_teste boolean,
  p_remetente text, p_parametros jsonb, p_limite_diario int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  antes jsonb;
  f public.fornecedores_comunicacao;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_each(coalesce(p_parametros, '{}')) where jsonb_typeof(value) not in ('string', 'number', 'boolean')) then
    raise exception 'Parâmetros inválidos.' using errcode = '22023';
  end if;
  if p_fornecedor_id is not null then
    select * into f from public.fornecedores_comunicacao where id = p_fornecedor_id;
    if not found then raise exception 'Fornecedor não encontrado.' using errcode = 'P0001'; end if;
    if not (p_canal = any (f.canais)) then
      raise exception 'O fornecedor «%» não está registado para o canal %.', f.nome, p_canal using errcode = 'P0001';
    end if;
    if f.estado in ('Suspenso', 'Encerrado') and not p_modo_teste then
      raise exception 'O fornecedor «%» está %: só pode ser usado em modo de teste.', f.nome, lower(f.estado) using errcode = 'P0001';
    end if;
  end if;
  select to_jsonb(c) into antes from public.canais_comunicacao c where canal = p_canal;
  update public.canais_comunicacao
     set fornecedor_id = p_fornecedor_id,
         fornecedor = coalesce(f.tipo_api, 'teste'),
         activo = p_activo,
         modo_teste = p_modo_teste or p_fornecedor_id is null,
         remetente = btrim(coalesce(p_remetente, '')),
         parametros = coalesce(p_parametros, '{}'),
         limite_diario = p_limite_diario, updated_at = now(), updated_by = auth.uid()
   where canal = p_canal;
  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  select 'canais_comunicacao', 'UPDATE', p_canal::text, antes, to_jsonb(c) from public.canais_comunicacao c where canal = p_canal;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Parâmetros gerais
-- -----------------------------------------------------------------------------
create table public.parametros_notificacoes (
  id              boolean primary key default true check (id),
  hora_envio      smallint not null default 8 check (hora_envio between 0 and 23),
  janela_inicio   smallint not null default 8 check (janela_inicio between 0 and 23),
  janela_fim      smallint not null default 21 check (janela_fim between 1 and 24),
  max_tentativas  smallint not null default 3 check (max_tentativas between 1 and 10),
  indicativo      text not null default '244' check (indicativo ~ '^[0-9]{1,4}$'),
  updated_at      timestamptz not null default now(),
  updated_by      uuid default auth.uid(),
  constraint janela_valida check (janela_fim > janela_inicio)
);
insert into public.parametros_notificacoes default values;

alter table public.parametros_notificacoes enable row level security;
revoke all on public.parametros_notificacoes from anon, authenticated;
grant select on public.parametros_notificacoes to authenticated;
create policy parametros_notif_ler on public.parametros_notificacoes for select to authenticated
  using ((select public.tem_permissao('notificacoes.ver')) or (select public.tem_permissao('notificacoes.configurar')));

create or replace function public.guardar_parametros_notificacoes(
  p_hora_envio int, p_janela_inicio int, p_janela_fim int, p_max_tentativas int, p_indicativo text)
returns void
language plpgsql security definer set search_path = public
as $$
declare antes jsonb;
begin
  if not public.tem_permissao('notificacoes.configurar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_hora_envio < p_janela_inicio or p_hora_envio >= p_janela_fim then
    raise exception 'A hora do envio diário tem de estar dentro do horário permitido.' using errcode = '22023';
  end if;
  select to_jsonb(p) into antes from public.parametros_notificacoes p;
  update public.parametros_notificacoes
     set hora_envio = p_hora_envio, janela_inicio = p_janela_inicio, janela_fim = p_janela_fim,
         max_tentativas = p_max_tentativas, indicativo = btrim(p_indicativo),
         updated_at = now(), updated_by = auth.uid();
  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  select 'parametros_notificacoes', 'UPDATE', 'geral', antes, to_jsonb(p) from public.parametros_notificacoes p;

  -- Reagenda o envio diário (Luanda = UTC+1, sem hora de Verão).
  if to_regclass('cron.job') is not null then
    perform cron.schedule('sgi-notificacoes-diarias', format('0 %s * * *', (p_hora_envio + 23) % 24),
      $job$ select public.gerar_notificacoes(); select public.disparar_envio_notificacoes(); $job$);
  end if;
end;
$$;

-- Indicativo configurável (antes fixo em 244).
create or replace function public.telefone_internacional(p text)
returns text language sql stable set search_path = public
as $$
  select case
    when d is null or length(d) < 9 then null
    when length(d) = 9 then '+' || coalesce((select indicativo from public.parametros_notificacoes), '244') || d
    else '+' || d
  end
  from (select nullif(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '') as d) x
$$;

-- Reserva respeitando o horário permitido (as mensagens de teste saem sempre).
create or replace function public.notif_reservar(p_limite int default 100)
returns setof public.mensagens
language plpgsql security definer set search_path = public
as $$
declare
  v_hora int := extract(hour from (now() at time zone 'Africa/Luanda'));
  v_dentro boolean;
begin
  select v_hora >= janela_inicio and v_hora < janela_fim into v_dentro from public.parametros_notificacoes;
  v_dentro := coalesce(v_dentro, true);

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
       and (v_dentro or m.tipo = 'TESTE')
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

-- Tentativas máximas configuráveis e registo do fornecedor que entregou.
create or replace function public.notif_concluir(
  p_id uuid, p_estado public.estado_mensagem, p_erro text default null,
  p_id_fornecedor text default null, p_fornecedor text default null, p_definitivo boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_max int := coalesce((select max_tentativas from public.parametros_notificacoes), 3);
begin
  update public.mensagens m
     set estado = case
                    when p_estado = 'FALHADA' and not p_definitivo and m.tentativas < v_max then 'PENDENTE'
                    else p_estado end,
         agendado_para = case when p_estado = 'FALHADA' then now() + (m.tentativas * interval '20 minutes') else m.agendado_para end,
         erro = left(p_erro, 500),
         id_fornecedor = left(p_id_fornecedor, 200),
         fornecedor = p_fornecedor,
         fornecedor_id = case when p_estado = 'ENVIADA'
                              then (select c.fornecedor_id from public.canais_comunicacao c where c.canal = m.canal)
                              else m.fornecedor_id end,
         enviado_em = case when p_estado in ('ENVIADA', 'SIMULADA') then now() else m.enviado_em end
   where m.id = p_id and m.estado = 'A_ENVIAR';
end;
$$;

-- Resumo mensal por fornecedor (mensagens entregues e custo estimado).
create or replace function public.custos_fornecedores(p_ano int, p_mes int)
returns table (fornecedor_id uuid, canal public.canal_comunicacao, enviadas bigint, custo numeric, moeda text)
language sql stable security definer set search_path = public
as $$
  select f.id, m.canal, count(*),
         round(count(*) * coalesce(case m.canal when 'SMS' then f.custo_sms when 'EMAIL' then f.custo_email else f.custo_whatsapp end, 0), 2),
         f.moeda
    from public.mensagens m join public.fornecedores_comunicacao f on f.id = m.fornecedor_id
   where m.estado = 'ENVIADA'
     and m.enviado_em >= make_date(p_ano, p_mes, 1)
     and m.enviado_em < make_date(p_ano, p_mes, 1) + interval '1 month'
     and (public.tem_permissao('notificacoes.ver') or public.tem_permissao('notificacoes.configurar'))
   group by f.id, m.canal, f.moeda
$$;

-- -----------------------------------------------------------------------------
-- 3. Privilégios
-- -----------------------------------------------------------------------------
revoke all on function
  public.guardar_fornecedor(uuid, jsonb),
  public.eliminar_fornecedor(uuid),
  public.guardar_canal(public.canal_comunicacao, uuid, boolean, boolean, text, jsonb, int),
  public.guardar_parametros_notificacoes(int, int, int, int, text),
  public.telefone_internacional(text),
  public.notif_reservar(int),
  public.notif_concluir(uuid, public.estado_mensagem, text, text, text, boolean),
  public.custos_fornecedores(int, int)
from public, anon, authenticated;

grant execute on function
  public.guardar_fornecedor(uuid, jsonb),
  public.eliminar_fornecedor(uuid),
  public.guardar_canal(public.canal_comunicacao, uuid, boolean, boolean, text, jsonb, int),
  public.guardar_parametros_notificacoes(int, int, int, int, text),
  public.custos_fornecedores(int, int)
to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select on public.fornecedores_comunicacao, public.parametros_notificacoes to service_role;
    grant execute on function
      public.notif_reservar(int),
      public.notif_concluir(uuid, public.estado_mensagem, text, text, text, boolean)
    to service_role;
  end if;
end $$;
