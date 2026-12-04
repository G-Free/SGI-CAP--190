-- =============================================================================
-- Perfis configuráveis
--
-- Os três perfis fixos (enum app_role) passam a ser registos de public.perfis,
-- cada um com um conjunto de permissões (public.perfil_permissoes) escolhidas de
-- um catálogo fixo (public.permissoes). As regras RLS e as funções verificam
-- PERMISSÕES, não nomes de perfil, pelo que o Administrador pode editar a matriz
-- e criar perfis novos sem alterar a base de dados.
--
-- O perfil «Administrador» é de sistema: tem todas as permissões e não pode ser
-- alterado nem eliminado (evita que o sistema fique sem quem o administre).
--
-- Inclui ainda:
--   * validação das percentagens de partilha (soma = 100 %)
--   * cópia das percentagens no momento da elaboração de cada mês
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Catálogo de permissões e perfis
-- -----------------------------------------------------------------------------
create table public.permissoes (
  codigo     text primary key,
  modulo     text not null,
  descricao  text not null,
  ordem      smallint not null
);

insert into public.permissoes (codigo, modulo, descricao, ordem) values
  ('militantes.ver',         'Militantes',     'Consultar militantes',                                10),
  ('militantes.editar',      'Militantes',     'Registar e editar militantes',                        11),
  ('militantes.eliminar',    'Militantes',     'Eliminar militantes (com motivo) e ver eliminados',   12),
  ('quotas.ver',             'Quotas',         'Consultar quotas, dívidas e partilhas',               20),
  ('quotas.registar',        'Quotas',         'Registar quotas',                                     21),
  ('quotas.estornar',        'Quotas',         'Estornar quotas (com motivo)',                        22),
  ('partilha.elaborar',      'Partilha',       'Elaborar e submeter a partilha mensal',               30),
  ('partilha.autorizar',     'Partilha',       'Autorizar a partilha mensal',                         31),
  ('partilha.configurar',    'Partilha',       'Alterar beneficiários e percentagens da partilha',    32),
  ('actividades.ver',        'Actividades',    'Consultar actividades',                               40),
  ('actividades.editar',     'Actividades',    'Criar, editar e eliminar actividades',                41),
  ('campanha.configurar',    'Actividades',    'Activar e concluir a campanha eleitoral',             42),
  ('indicadores.ver',        'Análise',        'Indicadores e crescimento',                           50),
  ('relatorios.cadastrais',  'Relatórios',     'Relatórios cadastrais (listas de militantes)',        60),
  ('relatorios.financeiros', 'Relatórios',     'Relatórios financeiros',                              61),
  ('utilizadores.gerir',     'Administração',  'Gerir utilizadores, perfis e permissões',             70),
  ('auditoria.ver',          'Administração',  'Consultar a auditoria',                               71);

create table public.perfis (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (char_length(btrim(nome)) between 2 and 60),
  descricao   text not null default '' check (char_length(descricao) <= 300),
  exige_mfa   boolean not null default false,
  sistema     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index perfis_nome_unico on public.perfis (lower(btrim(nome)));

create table public.perfil_permissoes (
  perfil_id  uuid not null references public.perfis (id) on delete cascade,
  permissao  text not null references public.permissoes (codigo) on delete cascade,
  primary key (perfil_id, permissao)
);
create index perfil_permissoes_permissao_idx on public.perfil_permissoes (permissao);

-- Perfis iniciais (equivalentes aos três perfis fixos anteriores)
insert into public.perfis (nome, descricao, exige_mfa, sistema) values
  ('Administrador', 'Acesso total. Perfil de sistema: não pode ser alterado nem eliminado.', true, true),
  ('Tesoureiro', 'Quotas, estornos, elaboração da partilha mensal e relatórios financeiros.', true, false),
  ('Secretário', 'Cadastro de militantes, consulta de actividades e relatórios cadastrais.', false, false);

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x.codigo from public.perfis p cross join public.permissoes x where p.nome = 'Administrador';

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x from public.perfis p,
  unnest(array['militantes.ver', 'quotas.ver', 'quotas.registar', 'quotas.estornar', 'partilha.elaborar',
               'relatorios.financeiros']) x
 where p.nome = 'Tesoureiro';

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x from public.perfis p,
  unnest(array['militantes.ver', 'militantes.editar', 'quotas.ver', 'actividades.ver', 'relatorios.cadastrais']) x
 where p.nome = 'Secretário';

-- Utilizadores: role (enum) → perfil_id
alter table public.profiles add column perfil_id uuid references public.perfis (id);
update public.profiles pr set perfil_id = p.id from public.perfis p where p.nome = pr.role::text;
create index profiles_perfil_idx on public.profiles (perfil_id);

-- -----------------------------------------------------------------------------
-- 2. Funções de autorização
-- -----------------------------------------------------------------------------
create or replace function public.mfa_satisfeito()
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when exists (
      select 1 from public.profiles pr join public.perfis p on p.id = pr.perfil_id
       where pr.id = auth.uid() and pr.activo and p.exige_mfa
    ) and coalesce((select (valor)::text::boolean from public.configuracoes where chave = 'exigir_mfa'), true)
      then coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    else true
  end
$$;

-- Utilizador activo com perfil atribuído (e 2.º factor, se o perfil o exigir)
create or replace function public.tem_perfil()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and activo and perfil_id is not null)
         and public.mfa_satisfeito()
$$;

create or replace function public.tem_permissao(p_permissao text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
           select 1 from public.profiles pr
             join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
            where pr.id = auth.uid() and pr.activo and pp.permissao = p_permissao
         ) and public.mfa_satisfeito()
$$;

-- Dados da sessão para a interface (sem exigir 2.º factor: só diz respeito ao próprio)
create or replace function public.minha_sessao()
returns table (id uuid, nome text, email text, activo boolean, deve_alterar_password boolean,
               perfil_id uuid, perfil text, exige_mfa boolean, permissoes text[])
language sql stable security definer set search_path = public
as $$
  select pr.id, pr.nome, pr.email, pr.activo, pr.deve_alterar_password, p.id, p.nome, p.exige_mfa,
         coalesce(array(select pp.permissao from public.perfil_permissoes pp where pp.perfil_id = p.id order by 1), '{}')
    from public.profiles pr left join public.perfis p on p.id = pr.perfil_id
   where pr.id = auth.uid()
$$;

create or replace function public.e_administrador()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.tem_permissao('utilizadores.gerir')
$$;

-- -----------------------------------------------------------------------------
-- 3. Regras RLS (reescritas por permissão)
-- -----------------------------------------------------------------------------
drop policy profiles_ver_proprio on public.profiles;
create policy profiles_ver on public.profiles for select to authenticated
  using (id = (select auth.uid())
         or (select public.tem_permissao('utilizadores.gerir'))
         or (select public.tem_permissao('auditoria.ver')));

drop policy config_ler on public.configuracoes;
drop policy config_inserir on public.configuracoes;
drop policy config_actualizar on public.configuracoes;
create policy config_ler on public.configuracoes for select to authenticated
  using ((select public.tem_perfil()));
create policy config_actualizar on public.configuracoes for update to authenticated
  using (case chave
           when 'beneficiarios_partilha' then (select public.tem_permissao('partilha.configurar'))
           when 'exigir_mfa' then (select public.tem_permissao('utilizadores.gerir'))
           else (select public.tem_permissao('campanha.configurar'))
         end)
  with check (case chave
           when 'beneficiarios_partilha' then (select public.tem_permissao('partilha.configurar'))
           when 'exigir_mfa' then (select public.tem_permissao('utilizadores.gerir'))
           else (select public.tem_permissao('campanha.configurar'))
         end);
revoke insert on public.configuracoes from authenticated;

drop policy militantes_ler on public.militantes;
drop policy militantes_inserir on public.militantes;
drop policy militantes_actualizar on public.militantes;
create policy militantes_ler on public.militantes for select to authenticated
  using ((deleted_at is null and (select public.tem_permissao('militantes.ver')))
         or (select public.tem_permissao('militantes.eliminar')));
create policy militantes_inserir on public.militantes for insert to authenticated
  with check ((select public.tem_permissao('militantes.editar')) and consentimento_em is not null);
create policy militantes_actualizar on public.militantes for update to authenticated
  using (deleted_at is null and (select public.tem_permissao('militantes.editar')))
  with check (deleted_at is null and (select public.tem_permissao('militantes.editar')));

drop policy quotas_ler on public.quotas;
drop policy quotas_inserir on public.quotas;
create policy quotas_ler on public.quotas for select to authenticated
  using ((select public.tem_permissao('quotas.ver')));
create policy quotas_inserir on public.quotas for insert to authenticated
  with check ((select public.tem_permissao('quotas.registar')) and estado = 'PAGO');

drop policy actividades_ler on public.actividades;
drop policy actividades_inserir on public.actividades;
drop policy actividades_actualizar on public.actividades;
drop policy actividades_eliminar on public.actividades;
create policy actividades_ler on public.actividades for select to authenticated
  using ((select public.tem_permissao('actividades.ver')) or (select public.tem_permissao('actividades.editar')));
create policy actividades_inserir on public.actividades for insert to authenticated
  with check ((select public.tem_permissao('actividades.editar')));
create policy actividades_actualizar on public.actividades for update to authenticated
  using ((select public.tem_permissao('actividades.editar'))) with check ((select public.tem_permissao('actividades.editar')));
create policy actividades_eliminar on public.actividades for delete to authenticated
  using ((select public.tem_permissao('actividades.editar')));

drop policy aprovacoes_ler on public.aprovacoes_distribuicao;
drop policy submissoes_ler on public.submissoes_distribuicao;
create policy aprovacoes_ler on public.aprovacoes_distribuicao for select to authenticated
  using ((select public.tem_permissao('quotas.ver')));
create policy submissoes_ler on public.submissoes_distribuicao for select to authenticated
  using ((select public.tem_permissao('quotas.ver')));

drop policy auditoria_ler on public.audit_log;
create policy auditoria_ler on public.audit_log for select to authenticated
  using ((select public.tem_permissao('auditoria.ver')));

alter table public.permissoes enable row level security;
alter table public.perfis enable row level security;
alter table public.perfil_permissoes enable row level security;
revoke all on public.permissoes, public.perfis, public.perfil_permissoes from anon, authenticated;
grant select on public.permissoes, public.perfis, public.perfil_permissoes to authenticated;
create policy permissoes_ler on public.permissoes for select to authenticated using ((select public.tem_perfil()));
create policy perfis_ler on public.perfis for select to authenticated using ((select public.tem_perfil()));
create policy perfil_permissoes_ler on public.perfil_permissoes for select to authenticated using ((select public.tem_perfil()));

-- Auditoria dos perfis (chave legível para perfil_permissoes)
create or replace function public.tg_auditar()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  antes  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  chave  text;
begin
  if antes ? 'foto' then antes := antes - 'foto' || jsonb_build_object('foto_presente', old.foto is not null); end if;
  if depois ? 'foto' then depois := depois - 'foto' || jsonb_build_object('foto_presente', new.foto is not null); end if;

  chave := coalesce(depois ->> 'id', antes ->> 'id', depois ->> 'chave', antes ->> 'chave',
                    nullif(concat_ws(':', coalesce(depois ->> 'perfil_id', antes ->> 'perfil_id'),
                                          coalesce(depois ->> 'permissao', antes ->> 'permissao')), ''),
                    concat_ws('-', coalesce(depois ->> 'mes', antes ->> 'mes'),
                                   coalesce(depois ->> 'ano', antes ->> 'ano'),
                                   coalesce(depois ->> 'etapa', antes ->> 'etapa')));

  insert into public.audit_log (tabela, operacao, registo_id, dados_antes, dados_depois)
  values (tg_table_name, tg_op, chave, antes, depois);
  return coalesce(new, old);
end;
$$;

create trigger auditar after insert or update or delete on public.perfis
  for each row execute function public.tg_auditar();
create trigger auditar after insert or update or delete on public.perfil_permissoes
  for each row execute function public.tg_auditar();
create trigger perfis_carimbo before update on public.perfis
  for each row execute function public.tg_carimbar();

-- -----------------------------------------------------------------------------
-- 4. Funções de negócio reescritas por permissão
-- -----------------------------------------------------------------------------
create or replace function public.eliminar_militante(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('militantes.eliminar') then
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

create or replace function public.estornar_quota(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('quotas.estornar') then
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

-- Percentagens em vigor no momento da elaboração ficam guardadas com o mês.
alter table public.aprovacoes_distribuicao add column regras jsonb;

create or replace function public.assinar_distribuicao(p_mes int, p_ano int, p_etapa public.etapa_aprovacao)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_nome text;
  v_regras jsonb;
begin
  if p_etapa = 'elaborado' then
    if not public.tem_permissao('partilha.elaborar') then
      raise exception 'Sem permissão para elaborar a partilha.' using errcode = '42501';
    end if;
  elsif not public.tem_permissao('partilha.autorizar') then
    raise exception 'Sem permissão para autorizar a partilha.' using errcode = '42501';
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
  if p_etapa = 'elaborado' then
    select valor into v_regras from public.configuracoes where chave = 'beneficiarios_partilha';
  end if;

  insert into public.aprovacoes_distribuicao (mes, ano, etapa, nome, assinado_por, regras)
  values (p_mes, p_ano, p_etapa, v_nome, auth.uid(), v_regras);
exception
  when unique_violation then
    raise exception 'Esta etapa já está assinada.' using errcode = 'P0001';
end;
$$;

create or replace function public.anular_assinatura(p_mes int, p_ano int, p_etapa public.etapa_aprovacao)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_assinante uuid;
begin
  if not (public.tem_permissao('partilha.elaborar') or public.tem_permissao('partilha.autorizar')) then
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
  if v_assinante <> auth.uid() and not public.tem_permissao('partilha.autorizar') then
    raise exception 'Só quem assinou ou quem autoriza pode anular.' using errcode = '42501';
  end if;
  if exists (select 1 from public.aprovacoes_distribuicao
              where mes = p_mes and ano = p_ano and etapa > p_etapa) then
    raise exception 'Anule primeiro as etapas seguintes.' using errcode = 'P0001';
  end if;
  delete from public.aprovacoes_distribuicao where mes = p_mes and ano = p_ano and etapa = p_etapa;
end;
$$;

create or replace function public.submeter_distribuicao(p_mes int, p_ano int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not (public.tem_permissao('partilha.elaborar') or public.tem_permissao('partilha.autorizar')) then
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

create or replace function public.registar_exportacao(p_tipo text, p_registos int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_perfil() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  insert into public.audit_log (tabela, operacao, registo_id, dados_depois)
  values ('exportacao', 'EXPORT', left(p_tipo, 80), jsonb_build_object('registos', p_registos));
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Gestão de utilizadores e perfis
-- -----------------------------------------------------------------------------
drop function public.listar_utilizadores();
create function public.listar_utilizadores()
returns table (
  id uuid, nome text, email text, perfil_id uuid, perfil text, activo boolean, deve_alterar_password boolean,
  criado_em timestamptz, ultimo_acesso timestamptz, mfa_activo boolean, exige_mfa boolean
)
language plpgsql stable security definer set search_path = public, auth
as $$
#variable_conflict use_column
begin
  if not public.tem_permissao('utilizadores.gerir') then
    raise exception 'Sem permissão para consultar os utilizadores.' using errcode = '42501';
  end if;
  return query
    select pr.id, pr.nome, pr.email, p.id, p.nome, pr.activo, pr.deve_alterar_password, pr.created_at,
           u.last_sign_in_at,
           exists (select 1 from auth.mfa_factors f where f.user_id = pr.id and f.status::text = 'verified'),
           coalesce(p.exige_mfa, false)
      from public.profiles pr
      join auth.users u on u.id = pr.id
      left join public.perfis p on p.id = pr.perfil_id
     order by pr.nome;
end;
$$;

create or replace function public.definir_nome_utilizador(p_utilizador uuid, p_nome text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('utilizadores.gerir') then
    raise exception 'Sem permissão para gerir utilizadores.' using errcode = '42501';
  end if;
  if p_nome is null or char_length(btrim(p_nome)) < 2 then
    raise exception 'Nome inválido.' using errcode = 'P0001';
  end if;
  update public.profiles set nome = btrim(p_nome) where id = p_utilizador;
  if not found then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

-- Garante que fica sempre pelo menos um utilizador activo capaz de gerir utilizadores.
create or replace function public.verificar_gestor_restante()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles pr join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
     where pr.activo and pp.permissao = 'utilizadores.gerir'
  ) then
    raise exception 'O sistema ficaria sem nenhum utilizador capaz de gerir utilizadores.' using errcode = 'P0001';
  end if;
end;
$$;

drop function public.definir_perfil(uuid, public.app_role, boolean);
create function public.definir_perfil(p_utilizador uuid, p_perfil uuid, p_activo boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('utilizadores.gerir') then
    raise exception 'Sem permissão para gerir utilizadores.' using errcode = '42501';
  end if;
  if p_perfil is not null and not exists (select 1 from public.perfis where id = p_perfil) then
    raise exception 'Perfil inexistente.' using errcode = 'P0002';
  end if;
  if p_utilizador = auth.uid() and (
       not p_activo or p_perfil is null or not exists (
         select 1 from public.perfil_permissoes where perfil_id = p_perfil and permissao = 'utilizadores.gerir')
     ) then
    raise exception 'Não pode retirar a si próprio o acesso à gestão de utilizadores.' using errcode = 'P0001';
  end if;
  update public.profiles set perfil_id = p_perfil, activo = p_activo where id = p_utilizador;
  if not found then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0002';
  end if;
  perform public.verificar_gestor_restante();
end;
$$;

-- Criar (p_id null) ou actualizar um perfil e as suas permissões.
create or replace function public.guardar_perfil(
  p_id uuid, p_nome text, p_descricao text, p_exige_mfa boolean, p_permissoes text[]
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_invalidas text[];
begin
  if not public.tem_permissao('utilizadores.gerir') then
    raise exception 'Sem permissão para gerir perfis.' using errcode = '42501';
  end if;
  if p_nome is null or char_length(btrim(p_nome)) < 2 then
    raise exception 'Indique o nome do perfil.' using errcode = 'P0001';
  end if;
  select array_agg(x) into v_invalidas
    from unnest(coalesce(p_permissoes, '{}')) x where x not in (select codigo from public.permissoes);
  if v_invalidas is not null then
    raise exception 'Permissões desconhecidas: %', array_to_string(v_invalidas, ', ') using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.perfis (nome, descricao, exige_mfa)
    values (btrim(p_nome), coalesce(btrim(p_descricao), ''), coalesce(p_exige_mfa, false))
    returning id into v_id;
  else
    if exists (select 1 from public.perfis where id = v_id and sistema) then
      raise exception 'O perfil Administrador é de sistema e não pode ser alterado.' using errcode = 'P0001';
    end if;
    update public.perfis
       set nome = btrim(p_nome), descricao = coalesce(btrim(p_descricao), ''), exige_mfa = coalesce(p_exige_mfa, false)
     where id = v_id;
    if not found then
      raise exception 'Perfil inexistente.' using errcode = 'P0002';
    end if;
  end if;

  delete from public.perfil_permissoes
   where perfil_id = v_id and permissao <> all (coalesce(p_permissoes, '{}'));
  insert into public.perfil_permissoes (perfil_id, permissao)
  select v_id, x from unnest(coalesce(p_permissoes, '{}')) x
  on conflict do nothing;

  perform public.verificar_gestor_restante();
  return v_id;
exception
  when unique_violation then
    raise exception 'Já existe um perfil com esse nome.' using errcode = 'P0001';
end;
$$;

create or replace function public.eliminar_perfil(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('utilizadores.gerir') then
    raise exception 'Sem permissão para gerir perfis.' using errcode = '42501';
  end if;
  if exists (select 1 from public.perfis where id = p_id and sistema) then
    raise exception 'O perfil Administrador é de sistema e não pode ser eliminado.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where perfil_id = p_id) then
    raise exception 'Há utilizadores com este perfil. Atribua-lhes outro perfil antes de o eliminar.' using errcode = 'P0001';
  end if;
  delete from public.perfis where id = p_id;
  if not found then
    raise exception 'Perfil inexistente.' using errcode = 'P0002';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Validação das percentagens de partilha
-- -----------------------------------------------------------------------------
create or replace function public.tg_validar_configuracao()
returns trigger
language plpgsql set search_path = public
as $$
declare
  v_total numeric;
begin
  if new.chave = 'beneficiarios_partilha' then
    if jsonb_typeof(new.valor) <> 'array' or jsonb_array_length(new.valor) = 0 or jsonb_array_length(new.valor) > 20 then
      raise exception 'A partilha tem de ter entre 1 e 20 beneficiários.' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(new.valor) b
       where jsonb_typeof(b -> 'percentagem') <> 'number'
          or (b ->> 'percentagem')::numeric < 0 or (b ->> 'percentagem')::numeric > 100
          or (b ->> 'percentagem')::numeric <> trunc((b ->> 'percentagem')::numeric)
          or char_length(btrim(coalesce(b ->> 'nome', ''))) < 2
          or char_length(b ->> 'nome') > 120
          or coalesce(b ->> 'id', '') = ''
    ) then
      raise exception 'Cada beneficiário precisa de nome e de uma percentagem inteira entre 0 e 100.' using errcode = 'P0001';
    end if;
    if (select count(distinct b ->> 'id') from jsonb_array_elements(new.valor) b) <> jsonb_array_length(new.valor) then
      raise exception 'Beneficiários repetidos.' using errcode = 'P0001';
    end if;
    select sum((b ->> 'percentagem')::numeric) into v_total from jsonb_array_elements(new.valor) b;
    if v_total <> 100 then
      raise exception 'As percentagens têm de somar exactamente 100%% (soma actual: %).', v_total using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger configuracoes_validar before insert or update on public.configuracoes
  for each row execute function public.tg_validar_configuracao();

-- O modelo inicial somava 95 %: corrigir para 100 % (Solidariedade 5 → 10).
update public.configuracoes
   set valor = (
     select jsonb_agg(case when b ->> 'id' = 'solidariedade'
                           then jsonb_set(b, '{percentagem}', to_jsonb(100 - coalesce((select sum((x ->> 'percentagem')::int)
                                  from jsonb_array_elements(valor) x where x ->> 'id' <> 'solidariedade'), 0)))
                           else b end)
       from jsonb_array_elements(valor) b)
 where chave = 'beneficiarios_partilha'
   and (select sum((b ->> 'percentagem')::int) from jsonb_array_elements(valor) b) <> 100
   and exists (select 1 from jsonb_array_elements(valor) b where b ->> 'id' = 'solidariedade');

-- Contas novas: perfil atribuído depois pelo Administrador (ou pela Edge Function)
create or replace function public.tg_novo_utilizador()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nome, email, perfil_id)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)),
    new.email,
    null
  );
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Remover o modelo antigo (enum de perfis)
-- -----------------------------------------------------------------------------
drop function public.has_role(variadic public.app_role[]);
drop function public.current_app_role();
alter table public.profiles drop column role;
drop type public.app_role;

-- -----------------------------------------------------------------------------
-- 8. Privilégios das funções
-- -----------------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.mfa_satisfeito(),
  public.tem_perfil(),
  public.tem_permissao(text),
  public.minha_sessao(),
  public.e_administrador(),
  public.password_alterada(),
  public.eliminar_militante(uuid, text),
  public.estornar_quota(uuid, text),
  public.assinar_distribuicao(int, int, public.etapa_aprovacao),
  public.anular_assinatura(int, int, public.etapa_aprovacao),
  public.submeter_distribuicao(int, int),
  public.registar_exportacao(text, int),
  public.listar_utilizadores(),
  public.definir_nome_utilizador(uuid, text),
  public.definir_perfil(uuid, uuid, boolean),
  public.guardar_perfil(uuid, text, text, boolean, text[]),
  public.eliminar_perfil(uuid)
to authenticated;
