-- =============================================================================
-- SGI CAP-190 — Esquema inicial (Supabase / PostgreSQL)
--
-- Princípios:
--   * A base de dados é a única fonte de verdade. O navegador não guarda dados
--     de militantes.
--   * Todas as permissões são aplicadas aqui (Row Level Security + privilégios
--     por coluna + funções SECURITY DEFINER). A interface apenas reflecte-as.
--   * Nada de natureza financeira é apagado: as quotas são estornadas, os
--     militantes são eliminados logicamente (soft delete).
--   * Todas as alterações ficam no registo de auditoria (audit_log).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('Administrador', 'Tesoureiro', 'Secretário');
create type public.militante_estado as enum ('Activo', 'Inactivo', 'Suspenso');
create type public.registo_eleitoral as enum ('Registado', 'Não Registado', 'Pendente');
create type public.quota_estado as enum ('PAGO', 'ESTORNADO');
create type public.etapa_aprovacao as enum ('elaborado', 'verificado', 'aprovado', 'autorizado');
create type public.actividade_estado as enum ('Planeada', 'Em Progresso', 'Concluída', 'Cancelada');
create type public.actividade_tipo as enum (
  'Mobilização', 'Reunião', 'Apoio Social', 'Formação', 'Outro', 'Atividade Extraordinária Temporária'
);

-- -----------------------------------------------------------------------------
-- Perfis de utilizador (1:1 com auth.users)
-- role NULL = conta criada mas sem acesso até um Administrador atribuir perfil.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nome        text not null check (char_length(nome) between 2 and 120),
  email       text not null,
  role        public.app_role,
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Configurações partilhadas (campanha eleitoral, beneficiários da partilha, MFA…)
create table public.configuracoes (
  chave       text primary key check (chave ~ '^[a-z0-9_]{2,60}$'),
  valor       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

insert into public.configuracoes (chave, valor) values
  ('exigir_mfa', 'true'::jsonb),
  ('campanha_activa', 'true'::jsonb),
  ('campanha_concluida', 'false'::jsonb),
  ('beneficiarios_partilha', '[
    {"id":"cap190","nome":"CAP-190 (Comité Local)","percentagem":40},
    {"id":"distrito","nome":"Comité de Distrito (Ingombota)","percentagem":25},
    {"id":"provincial","nome":"Comité Provincial (Luanda)","percentagem":15},
    {"id":"central","nome":"Comité Central (Nacional)","percentagem":10},
    {"id":"solidariedade","nome":"Fundo de Solidariedade Social","percentagem":5}
  ]'::jsonb);

-- -----------------------------------------------------------------------------
-- Funções de autorização
-- -----------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = public
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.activo
$$;

-- Administrador e Tesoureiro têm de ter sessão com 2.º factor (aal2) quando
-- a configuração 'exigir_mfa' está activa.
create or replace function public.mfa_satisfeito()
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when public.current_app_role() in ('Administrador', 'Tesoureiro')
         and coalesce((select (valor)::text::boolean from public.configuracoes where chave = 'exigir_mfa'), true)
      then coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    else true
  end
$$;

create or replace function public.has_role(variadic roles public.app_role[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.current_app_role() = any (roles), false) and public.mfa_satisfeito()
$$;

-- -----------------------------------------------------------------------------
-- Militantes
-- -----------------------------------------------------------------------------
create table public.militantes (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null check (char_length(btrim(nome)) between 2 and 160),
  numero_cartao      text not null check (numero_cartao ~ '^[A-Za-z0-9/\-\. ]{3,40}$'),
  estado             public.militante_estado not null default 'Activo',
  telefone           text not null check (telefone ~ '^\+?[0-9 ]{9,20}$'),
  bairro             text check (char_length(bairro) <= 120),
  data_admissao      date not null,
  email              text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cargo              text check (char_length(cargo) <= 120),
  profissao          text check (char_length(profissao) <= 120),
  ano_inclusao       integer check (ano_inclusao between 1956 and 2100),
  data_nascimento    date check (data_nascimento > date '1900-01-01'),
  morada             text check (char_length(morada) <= 250),
  setor              text check (char_length(setor) <= 120),
  zona               text check (char_length(zona) <= 120),
  genero             text check (genero in ('Masculino', 'Feminino')),
  -- Fotografia reduzida no cliente (≤ 256 px). Limite rígido de ~150 KB.
  foto               text check (
                       foto is null or (
                         char_length(foto) <= 200000
                         and foto ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'
                       )
                     ),
  registo_eleitoral  public.registo_eleitoral not null default 'Pendente',
  numero_eleitor     text check (char_length(numero_eleitor) <= 40),
  local_votacao      text check (char_length(local_votacao) <= 160),
  mesa_voto          text check (char_length(mesa_voto) <= 40),
  -- Lei n.º 22/11: consentimento do titular para o tratamento dos dados
  consentimento_em   timestamptz not null,
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid() references auth.users (id),
  updated_at         timestamptz not null default now(),
  updated_by         uuid references auth.users (id),
  deleted_at         timestamptz,
  deleted_by         uuid references auth.users (id),
  motivo_eliminacao  text
);

create unique index militantes_numero_cartao_unico
  on public.militantes (lower(numero_cartao)) where deleted_at is null;
create index militantes_nome_idx on public.militantes (nome);

-- -----------------------------------------------------------------------------
-- Quotas (livro de movimentos: nunca se apaga, estorna-se)
-- -----------------------------------------------------------------------------
create table public.quotas (
  id               uuid primary key default gen_random_uuid(),
  militante_id     uuid not null references public.militantes (id),
  mes              smallint not null check (mes between 1 and 12),
  ano              smallint not null check (ano between 2000 and 2100),
  valor            numeric(12, 2) not null check (valor > 0 and valor <= 10000000),
  data_pagamento   date not null,
  estado           public.quota_estado not null default 'PAGO',
  created_at       timestamptz not null default now(),
  created_by       uuid default auth.uid() references auth.users (id),
  estornado_em     timestamptz,
  estornado_por    uuid references auth.users (id),
  motivo_estorno   text,
  check (
    (estado = 'PAGO' and estornado_em is null and estornado_por is null and motivo_estorno is null)
    or (estado = 'ESTORNADO' and estornado_em is not null and estornado_por is not null
        and char_length(btrim(motivo_estorno)) >= 3)
  )
);

-- No máximo UMA quota válida por militante, mês e ano.
create unique index quotas_uma_por_mes
  on public.quotas (militante_id, ano, mes) where estado = 'PAGO';
create index quotas_periodo_idx on public.quotas (ano, mes);

-- -----------------------------------------------------------------------------
-- Actividades
-- -----------------------------------------------------------------------------
create table public.actividades (
  id              uuid primary key default gen_random_uuid(),
  titulo          text not null check (char_length(btrim(titulo)) between 3 and 200),
  descricao       text not null default '' check (char_length(descricao) <= 4000),
  data            date not null,
  local           text not null check (char_length(local) <= 200),
  responsavel     text not null check (char_length(responsavel) <= 160),
  estado          public.actividade_estado not null default 'Planeada',
  tipo            public.actividade_tipo not null default 'Mobilização',
  custo_previsto  numeric(14, 2) not null default 0 check (custo_previsto >= 0),
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid() references auth.users (id),
  updated_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Aprovação da partilha mensal de quotas
-- -----------------------------------------------------------------------------
create table public.aprovacoes_distribuicao (
  mes           smallint not null check (mes between 1 and 12),
  ano           smallint not null check (ano between 2000 and 2100),
  etapa         public.etapa_aprovacao not null,
  nome          text not null,
  assinado_por  uuid not null references auth.users (id),
  assinado_em   timestamptz not null default now(),
  primary key (mes, ano, etapa)
);

create table public.submissoes_distribuicao (
  mes            smallint not null check (mes between 1 and 12),
  ano            smallint not null check (ano between 2000 and 2100),
  submetido_por  uuid not null references auth.users (id),
  submetido_em   timestamptz not null default now(),
  primary key (mes, ano)
);

-- -----------------------------------------------------------------------------
-- Registo de auditoria (só de leitura para o Administrador)
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id            bigint generated always as identity primary key,
  ocorrido_em   timestamptz not null default now(),
  utilizador    uuid default auth.uid(),
  tabela        text not null,
  operacao      text not null,
  registo_id    text,
  dados_antes   jsonb,
  dados_depois  jsonb
);
create index audit_log_tempo_idx on public.audit_log (ocorrido_em desc);

create or replace function public.tg_auditar()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  antes  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  chave  text;
begin
  -- A fotografia não é copiada para a auditoria (volume); regista-se só se mudou.
  if antes ? 'foto' then antes := antes - 'foto' || jsonb_build_object('foto_presente', old.foto is not null); end if;
  if depois ? 'foto' then depois := depois - 'foto' || jsonb_build_object('foto_presente', new.foto is not null); end if;

  chave := coalesce(depois ->> 'id', antes ->> 'id', depois ->> 'chave', antes ->> 'chave',
                    concat_ws('-', coalesce(depois ->> 'mes', antes ->> 'mes'),
                                   coalesce(depois ->> 'ano', antes ->> 'ano'),
                                   coalesce(depois ->> 'etapa', antes ->> 'etapa')));

  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  values (tg_table_name, tg_op, chave, antes, depois);
  return coalesce(new, old);
end;
$$;

-- Carimbos de alteração
create or replace function public.tg_carimbar()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_table_name = 'militantes' then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger militantes_carimbo before update on public.militantes
  for each row execute function public.tg_carimbar();
create trigger actividades_carimbo before update on public.actividades
  for each row execute function public.tg_carimbar();
create trigger profiles_carimbo before update on public.profiles
  for each row execute function public.tg_carimbar();

-- Não aceitar quotas para militantes eliminados nem datas de pagamento futuras.
create or replace function public.tg_validar_quota()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.militantes m where m.id = new.militante_id and m.deleted_at is not null) then
      raise exception 'Militante eliminado: não é possível registar quotas.' using errcode = 'P0001';
    end if;
    if new.data_pagamento > current_date then
      raise exception 'A data de pagamento não pode ser futura.' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid();
    new.created_at := now();
  end if;
  return new;
end;
$$;
create trigger quotas_validar before insert on public.quotas
  for each row execute function public.tg_validar_quota();

-- Auditoria em todas as tabelas de negócio
create trigger auditar after insert or update or delete on public.profiles
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.militantes
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.quotas
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.actividades
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.configuracoes
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.aprovacoes_distribuicao
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.submissoes_distribuicao
  for each row execute function public.tg_auditar();

-- -----------------------------------------------------------------------------
-- Criação automática do perfil quando o Administrador cria um utilizador
-- no painel do Supabase (Authentication → Users → Invite/Add user).
-- -----------------------------------------------------------------------------
create or replace function public.tg_novo_utilizador()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nome, email, role)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)),
    new.email,
    null  -- sem acesso até um Administrador atribuir perfil
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.tg_novo_utilizador();

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles                enable row level security;
alter table public.configuracoes           enable row level security;
alter table public.militantes              enable row level security;
alter table public.quotas                  enable row level security;
alter table public.actividades             enable row level security;
alter table public.aprovacoes_distribuicao enable row level security;
alter table public.submissoes_distribuicao enable row level security;
alter table public.audit_log               enable row level security;

-- Privilégios de base: nada para anónimos; o mínimo para autenticados.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.configuracoes, public.militantes, public.quotas,
               public.actividades, public.aprovacoes_distribuicao, public.submissoes_distribuicao,
               public.audit_log
  to authenticated;

-- Militantes: inserir/editar só colunas de negócio (eliminação via função).
grant insert (nome, numero_cartao, estado, telefone, bairro, data_admissao, email, cargo, profissao,
              ano_inclusao, data_nascimento, morada, setor, zona, genero, foto, registo_eleitoral,
              numero_eleitor, local_votacao, mesa_voto, consentimento_em)
  on public.militantes to authenticated;
grant update (nome, numero_cartao, estado, telefone, bairro, data_admissao, email, cargo, profissao,
              ano_inclusao, data_nascimento, morada, setor, zona, genero, foto, registo_eleitoral,
              numero_eleitor, local_votacao, mesa_voto)
  on public.militantes to authenticated;

-- Quotas: só inserção directa (estorno via função; nunca update/delete).
grant insert (militante_id, mes, ano, valor, data_pagamento) on public.quotas to authenticated;

-- Actividades
grant insert (titulo, descricao, data, local, responsavel, estado, tipo, custo_previsto)
  on public.actividades to authenticated;
grant update (titulo, descricao, data, local, responsavel, estado, tipo, custo_previsto)
  on public.actividades to authenticated;
grant delete on public.actividades to authenticated;

-- Configurações
grant insert (chave, valor), update (valor) on public.configuracoes to authenticated;

-- ---- profiles
create policy profiles_ver_proprio on public.profiles for select to authenticated
  using (id = auth.uid() or (select public.has_role('Administrador')));

-- ---- configuracoes
create policy config_ler on public.configuracoes for select to authenticated
  using ((select public.has_role('Administrador', 'Tesoureiro', 'Secretário')));
create policy config_inserir on public.configuracoes for insert to authenticated
  with check ((select public.has_role('Administrador')));
create policy config_actualizar on public.configuracoes for update to authenticated
  using ((select public.has_role('Administrador'))) with check ((select public.has_role('Administrador')));

-- ---- militantes
create policy militantes_ler on public.militantes for select to authenticated
  using (
    (deleted_at is null and (select public.has_role('Administrador', 'Tesoureiro', 'Secretário')))
    or (select public.has_role('Administrador'))
  );
create policy militantes_inserir on public.militantes for insert to authenticated
  with check ((select public.has_role('Administrador', 'Secretário')) and consentimento_em is not null);
create policy militantes_actualizar on public.militantes for update to authenticated
  using (deleted_at is null and (select public.has_role('Administrador', 'Secretário')))
  with check (deleted_at is null and (select public.has_role('Administrador', 'Secretário')));

-- ---- quotas
create policy quotas_ler on public.quotas for select to authenticated
  using ((select public.has_role('Administrador', 'Tesoureiro', 'Secretário')));
create policy quotas_inserir on public.quotas for insert to authenticated
  with check ((select public.has_role('Administrador', 'Tesoureiro')) and estado = 'PAGO');

-- ---- actividades
create policy actividades_ler on public.actividades for select to authenticated
  using ((select public.has_role('Administrador', 'Secretário')));
create policy actividades_inserir on public.actividades for insert to authenticated
  with check ((select public.has_role('Administrador')));
create policy actividades_actualizar on public.actividades for update to authenticated
  using ((select public.has_role('Administrador'))) with check ((select public.has_role('Administrador')));
create policy actividades_eliminar on public.actividades for delete to authenticated
  using ((select public.has_role('Administrador')));

-- ---- aprovações / submissões (escrita só via funções)
create policy aprovacoes_ler on public.aprovacoes_distribuicao for select to authenticated
  using ((select public.has_role('Administrador', 'Tesoureiro', 'Secretário')));
create policy submissoes_ler on public.submissoes_distribuicao for select to authenticated
  using ((select public.has_role('Administrador', 'Tesoureiro', 'Secretário')));

-- ---- auditoria
create policy auditoria_ler on public.audit_log for select to authenticated
  using ((select public.has_role('Administrador')));

-- =============================================================================
-- Funções de negócio (RPC)
-- =============================================================================

-- Eliminação lógica de militante (só Administrador). O histórico de quotas fica.
create or replace function public.eliminar_militante(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('Administrador') then
    raise exception 'Sem permissão para eliminar militantes.' using errcode = '42501';
  end if;
  if p_motivo is null or char_length(btrim(p_motivo)) < 3 then
    raise exception 'Indique o motivo da eliminação.' using errcode = 'P0001';
  end if;
  update public.militantes
     set deleted_at = now(), deleted_by = auth.uid(), motivo_eliminacao = btrim(p_motivo)
   where id = p_id and deleted_at is null;
  if not found then
    raise exception 'Militante não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

-- Estorno de quota: o registo mantém-se, com estado ESTORNADO e motivo.
create or replace function public.estornar_quota(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('Administrador', 'Tesoureiro') then
    raise exception 'Sem permissão para estornar quotas.' using errcode = '42501';
  end if;
  if p_motivo is null or char_length(btrim(p_motivo)) < 3 then
    raise exception 'Indique o motivo do estorno.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.quotas q
      join public.submissoes_distribuicao s on s.mes = q.mes and s.ano = q.ano
     where q.id = p_id
  ) then
    raise exception 'O mês já foi submetido ao Comité de Distrito; não é possível estornar.' using errcode = 'P0001';
  end if;
  update public.quotas
     set estado = 'ESTORNADO', estornado_em = now(), estornado_por = auth.uid(), motivo_estorno = btrim(p_motivo)
   where id = p_id and estado = 'PAGO';
  if not found then
    raise exception 'Quota não encontrada ou já estornada.' using errcode = 'P0002';
  end if;
end;
$$;

-- Assinatura de uma etapa da partilha mensal.
--   elaborado  → Tesoureiro ou Administrador
--   verificado, aprovado, autorizado → Administrador
-- Todas as etapas exigem "elaborado" primeiro; quem elaborou não pode autorizar
-- (princípio dos quatro olhos). A assinatura fica ligada ao utilizador autenticado.
create or replace function public.assinar_distribuicao(p_mes int, p_ano int, p_etapa public.etapa_aprovacao)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_nome text;
begin
  if p_etapa = 'elaborado' then
    if not public.has_role('Administrador', 'Tesoureiro') then
      raise exception 'Só o Tesoureiro ou o Administrador podem elaborar.' using errcode = '42501';
    end if;
  elsif not public.has_role('Administrador') then
    raise exception 'Só o Administrador pode assinar esta etapa.' using errcode = '42501';
  end if;

  if exists (select 1 from public.submissoes_distribuicao where mes = p_mes and ano = p_ano) then
    raise exception 'O relatório deste mês já foi submetido.' using errcode = 'P0001';
  end if;

  if p_etapa <> 'elaborado' and not exists (
    select 1 from public.aprovacoes_distribuicao where mes = p_mes and ano = p_ano and etapa = 'elaborado'
  ) then
    raise exception 'O relatório tem de ser elaborado antes desta etapa.' using errcode = 'P0001';
  end if;

  if p_etapa = 'autorizado' and exists (
    select 1 from public.aprovacoes_distribuicao
     where mes = p_mes and ano = p_ano and etapa = 'elaborado' and assinado_por = auth.uid()
  ) then
    raise exception 'Quem elaborou o relatório não o pode autorizar.' using errcode = 'P0001';
  end if;

  select nome into v_nome from public.profiles where id = auth.uid();

  insert into public.aprovacoes_distribuicao (mes, ano, etapa, nome, assinado_por)
  values (p_mes, p_ano, p_etapa, v_nome, auth.uid());
exception
  when unique_violation then
    raise exception 'Esta etapa já está assinada.' using errcode = 'P0001';
end;
$$;

-- Anular assinatura: só antes da submissão, só a última etapa assinada,
-- e só por quem assinou ou pelo Administrador.
create or replace function public.anular_assinatura(p_mes int, p_ano int, p_etapa public.etapa_aprovacao)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_assinante uuid;
begin
  if not public.has_role('Administrador', 'Tesoureiro') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from public.submissoes_distribuicao where mes = p_mes and ano = p_ano) then
    raise exception 'O relatório já foi submetido; as assinaturas são definitivas.' using errcode = 'P0001';
  end if;
  select assinado_por into v_assinante from public.aprovacoes_distribuicao
   where mes = p_mes and ano = p_ano and etapa = p_etapa;
  if v_assinante is null then
    raise exception 'Etapa não assinada.' using errcode = 'P0002';
  end if;
  if v_assinante <> auth.uid() and not public.has_role('Administrador') then
    raise exception 'Só quem assinou ou o Administrador pode anular.' using errcode = '42501';
  end if;
  if exists (select 1 from public.aprovacoes_distribuicao
              where mes = p_mes and ano = p_ano and etapa > p_etapa) then
    raise exception 'Anule primeiro as etapas seguintes.' using errcode = 'P0001';
  end if;
  delete from public.aprovacoes_distribuicao where mes = p_mes and ano = p_ano and etapa = p_etapa;
end;
$$;

-- Submissão ao Comité de Distrito: exige "elaborado" e "autorizado".
create or replace function public.submeter_distribuicao(p_mes int, p_ano int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('Administrador', 'Tesoureiro') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if (select count(*) from public.aprovacoes_distribuicao
       where mes = p_mes and ano = p_ano and etapa in ('elaborado', 'autorizado')) < 2 then
    raise exception 'O relatório precisa de ser elaborado e autorizado antes de ser submetido.' using errcode = 'P0001';
  end if;
  insert into public.submissoes_distribuicao (mes, ano, submetido_por) values (p_mes, p_ano, auth.uid());
exception
  when unique_violation then
    raise exception 'Este relatório já foi submetido.' using errcode = 'P0001';
end;
$$;

-- Registo de exportações de dados nominais (CSV/PDF) — Lei n.º 22/11.
create or replace function public.registar_exportacao(p_tipo text, p_registos int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.current_app_role() is null then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  insert into public.audit_log (tabela, operacao, registo_id, dados_depois)
  values ('exportacao', 'EXPORT', left(p_tipo, 80), jsonb_build_object('registos', p_registos));
end;
$$;

-- Gestão de utilizadores (Administrador).
create or replace function public.definir_perfil(p_utilizador uuid, p_role public.app_role, p_activo boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('Administrador') then
    raise exception 'Só o Administrador pode gerir utilizadores.' using errcode = '42501';
  end if;
  if p_utilizador = auth.uid() and (p_role is distinct from 'Administrador' or not p_activo) then
    raise exception 'Não pode retirar o seu próprio acesso de Administrador.' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role, activo = p_activo where id = p_utilizador;
  if not found then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

-- Funções: nada para anónimos; só o necessário para autenticados.
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.current_app_role(),
  public.mfa_satisfeito(),
  public.has_role(variadic public.app_role[]),
  public.eliminar_militante(uuid, text),
  public.estornar_quota(uuid, text),
  public.assinar_distribuicao(int, int, public.etapa_aprovacao),
  public.anular_assinatura(int, int, public.etapa_aprovacao),
  public.submeter_distribuicao(int, int),
  public.registar_exportacao(text, int),
  public.definir_perfil(uuid, public.app_role, boolean)
to authenticated;
