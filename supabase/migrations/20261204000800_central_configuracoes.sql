-- =============================================================================
-- Central de Configurações
--
-- Reaproveita a tabela public.configuracoes (chave → valor) e acrescenta:
--  * metadados de cada parâmetro (categoria, tipo, validação, valor
--    predefinido, crítico, público, gerido noutro ecrã);
--  * histórico de versões (configuracoes_versoes) com restauro;
--  * alterações críticas com aprovação de outro utilizador
--    (alteracoes_configuracao);
--  * funcionalidades activáveis (feature flags) por perfil e com agendamento;
--  * tabelas de referência (cargos, bairros, sectores, zonas);
--  * modo de manutenção aplicado no servidor (só quem gere as configurações
--    mantém o acesso);
--  * leitura das tarefas agendadas e verificação de integridade.
-- Nada é apagado: as chaves antigas mantêm os valores e os ecrãs que as usam.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Permissões
-- -----------------------------------------------------------------------------
insert into public.permissoes (codigo, modulo, descricao, ordem) values
  ('configuracoes.ver',     'Configurações', 'Consultar a Central de Configurações e o histórico',       90),
  ('configuracoes.gerir',   'Configurações', 'Alterar configurações, funcionalidades e tabelas de referência', 91),
  ('configuracoes.aprovar', 'Configurações', 'Aprovar alterações críticas propostas por outro utilizador', 92)
on conflict (codigo) do nothing;

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, x from public.perfis p,
  unnest(array['configuracoes.ver', 'configuracoes.gerir', 'configuracoes.aprovar']) x
 where p.sistema
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Metadados dos parâmetros
-- -----------------------------------------------------------------------------
alter table public.configuracoes
  add column categoria         text not null default 'geral',
  add column titulo            text not null default '',
  add column descricao         text default '',
  add column tipo              text not null default 'json'
    check (tipo in ('texto', 'texto_longo', 'numero', 'booleano', 'lista', 'email', 'url', 'telefone', 'mes', 'json')),
  add column opcoes            jsonb,
  add column validacao         jsonb not null default '{}'::jsonb,
  add column valor_predefinido jsonb,
  add column critico           boolean not null default false,
  add column publico           boolean not null default false,
  add column gerido_em         text,
  add column ordem             smallint not null default 100;

-- Parâmetros existentes (mantêm o valor actual)
update public.configuracoes set categoria = 'negocio', titulo = 'Campanha eleitoral activa', tipo = 'booleano',
  descricao = 'Mostra os indicadores e o planeamento da campanha.', valor_predefinido = 'true', ordem = 30
 where chave = 'campanha_activa';
update public.configuracoes set categoria = 'negocio', titulo = 'Campanha eleitoral concluída', tipo = 'booleano',
  descricao = 'Marca a campanha como encerrada.', valor_predefinido = 'false', ordem = 31
 where chave = 'campanha_concluida';
update public.configuracoes set categoria = 'negocio', titulo = 'Regra de partilha das quotas', tipo = 'json',
  descricao = 'Beneficiários e percentagens (somam 100 %). Editada em Quotas → Distribuição de Receitas.',
  gerido_em = 'QUOTAS', ordem = 20
 where chave = 'beneficiarios_partilha';
update public.configuracoes set categoria = 'seguranca', titulo = 'Exigir verificação em dois passos', tipo = 'booleano',
  descricao = 'Quando desligado, nenhum perfil exige o 2.º factor, mesmo que o perfil o indique.',
  valor_predefinido = 'true', critico = true, ordem = 10
 where chave = 'exigir_mfa';

insert into public.configuracoes (chave, valor, categoria, titulo, descricao, tipo, opcoes, validacao, valor_predefinido, critico, publico, ordem) values
  -- Geral / institucional
  ('app_nome', '"SGI CAP-190"', 'geral', 'Nome da aplicação', 'Aparece no separador do navegador e nos relatórios.', 'texto', null, '{"max": 60, "min": 2}', '"SGI CAP-190"', false, true, 1),
  ('instituicao_nome', '"Comité de Acção do Partido"', 'geral', 'Nome institucional', 'Linha principal do cabeçalho.', 'texto', null, '{"max": 120, "min": 2}', '"Comité de Acção do Partido"', false, true, 2),
  ('instituicao_sigla', '"CAP 190"', 'geral', 'Sigla', 'Identificação curta da estrutura.', 'texto', null, '{"max": 20, "min": 2}', '"CAP 190"', false, true, 3),
  ('instituicao_local', '"Ingombota"', 'geral', 'Localidade', 'Distrito/município mostrado no cabeçalho.', 'texto', null, '{"max": 60}', '"Ingombota"', false, true, 4),
  ('instituicao_provincia', '"Luanda"', 'geral', 'Província', null, 'texto', null, '{"max": 60}', '"Luanda"', false, true, 5),
  ('instituicao_lema', '"Unidade • Trabalho • Disciplina"', 'geral', 'Lema', 'Mostrado na barra superior.', 'texto', null, '{"max": 80}', '"Unidade • Trabalho • Disciplina"', false, true, 6),
  ('instituicao_slogan', '"A força do povo, a força do futuro!"', 'geral', 'Slogan', 'Mostrado no cabeçalho.', 'texto', null, '{"max": 80}', '"A força do povo, a força do futuro!"', false, true, 7),
  ('contacto_email', '""', 'geral', 'Email institucional', null, 'email', null, '{}', '""', false, true, 10),
  ('contacto_telefone', '""', 'geral', 'Telefone de contacto', null, 'telefone', null, '{}', '""', false, true, 11),
  ('contacto_endereco', '""', 'geral', 'Endereço institucional', null, 'texto', null, '{"max": 200}', '""', false, true, 12),
  ('website', '""', 'geral', 'Website oficial', null, 'url', null, '{}', '""', false, true, 13),
  ('mensagem_institucional', '""', 'geral', 'Mensagem institucional', 'Aviso mostrado a todos os utilizadores no painel principal (vazio = sem aviso).', 'texto_longo', null, '{"max": 500}', '""', false, false, 14),
  ('direitos_autor', '"© CAP-190 Ingombota"', 'geral', 'Copyright', 'Rodapé dos relatórios.', 'texto', null, '{"max": 120}', '"© CAP-190 Ingombota"', false, true, 15),
  -- Negócio (quotas)
  ('valor_quota_padrao', '10000', 'negocio', 'Valor de referência da quota (AKZ)', 'Usado no cálculo das dívidas e nas mensagens de cobrança.', 'numero', null, '{"min": 1, "max": 10000000}', '10000', true, false, 10),
  ('inicio_cobranca', '"2026-01"', 'negocio', 'Início da cobrança pelo sistema', 'Meses anteriores não contam como dívida (formato AAAA-MM).', 'mes', null, '{}', '"2026-01"', true, false, 11),
  -- Segurança
  ('password_min', '12', 'seguranca', 'Tamanho mínimo da palavra-passe', 'Aplicado na troca de palavra-passe na aplicação. Configure o mesmo valor em Supabase → Authentication.', 'numero', null, '{"min": 8, "max": 64}', '12', true, false, 20),
  ('sessao_inactividade_min', '30', 'seguranca', 'Terminar sessão após inactividade (minutos)', 'A sessão termina se não houver actividade durante este tempo.', 'numero', null, '{"min": 5, "max": 480}', '30', false, false, 21),
  ('aprovacao_alteracoes_criticas', 'true', 'seguranca', 'Alterações críticas exigem aprovação', 'Um segundo utilizador com permissão de aprovação tem de confirmar. Se não houver outro aprovador activo, a alteração é aplicada e fica assinalada na auditoria.', 'booleano', null, '{}', 'true', true, false, 22),
  -- Aparência
  ('tema_predefinido', '"claro"', 'aparencia', 'Tema predefinido', 'Cada utilizador pode mudar no botão do cabeçalho.', 'lista', '["claro", "escuro", "automatico"]', '{}', '"claro"', false, true, 1),
  ('tamanho_texto', '"normal"', 'aparencia', 'Tamanho do texto', null, 'lista', '["pequeno", "normal", "grande"]', '{}', '"normal"', false, true, 2),
  -- Relatórios
  ('pdf_titulo', '"COMITE DE ACCAO DO PARTIDO - 190"', 'relatorios', 'Cabeçalho dos PDF: título', null, 'texto', null, '{"max": 80, "min": 2}', '"COMITE DE ACCAO DO PARTIDO - 190"', false, false, 1),
  ('pdf_sigla', '"MPLA"', 'relatorios', 'Cabeçalho dos PDF: sigla', null, 'texto', null, '{"max": 20}', '"MPLA"', false, false, 2),
  ('pdf_local', '"Ingombota - Luanda * Angola"', 'relatorios', 'Cabeçalho dos PDF: localização', null, 'texto', null, '{"max": 80}', '"Ingombota - Luanda * Angola"', false, false, 3),
  ('pdf_assinatura_1', '"SECRETARIA PARA ADMINISTRACAO"', 'relatorios', 'Assinatura à esquerda', null, 'texto', null, '{"max": 60}', '"SECRETARIA PARA ADMINISTRACAO"', false, false, 4),
  ('pdf_assinatura_2', '"COORDENADOR GERAL DO CAP-190"', 'relatorios', 'Assinatura à direita', null, 'texto', null, '{"max": 60}', '"COORDENADOR GERAL DO CAP-190"', false, false, 5),
  ('csv_separador', '";"', 'relatorios', 'Separador das exportações CSV', '«;» abre directamente no Excel em português.', 'lista', '[";", ","]', '{}', '";"', false, false, 6),
  -- Manutenção
  ('modo_manutencao', 'false', 'manutencao', 'Modo de manutenção', 'Só quem gere ou aprova configurações continua a usar o sistema; os restantes vêem a mensagem de manutenção.', 'booleano', null, '{}', 'false', true, true, 1),
  ('mensagem_manutencao', '"O sistema está em manutenção. Tente novamente mais tarde."', 'manutencao', 'Mensagem de manutenção', null, 'texto_longo', null, '{"max": 300, "min": 5}', '"O sistema está em manutenção. Tente novamente mais tarde."', false, true, 2)
on conflict (chave) do nothing;

-- Só as chaves antigas continuam a poder ser alteradas directamente (ecrãs existentes);
-- todas as outras passam pela função definir_configuracao (validação, versões e aprovação).
drop policy config_actualizar on public.configuracoes;
create policy config_actualizar on public.configuracoes for update to authenticated
  using (case chave
           when 'beneficiarios_partilha' then (select public.tem_permissao('partilha.configurar'))
           when 'campanha_activa' then (select public.tem_permissao('campanha.configurar'))
           when 'campanha_concluida' then (select public.tem_permissao('campanha.configurar'))
           else false
         end)
  with check (case chave
           when 'beneficiarios_partilha' then (select public.tem_permissao('partilha.configurar'))
           when 'campanha_activa' then (select public.tem_permissao('campanha.configurar'))
           when 'campanha_concluida' then (select public.tem_permissao('campanha.configurar'))
           else false
         end);
revoke update on public.configuracoes from authenticated;
grant update (valor) on public.configuracoes to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Versões e alterações pendentes
-- -----------------------------------------------------------------------------
create table public.configuracoes_versoes (
  id              bigint generated always as identity primary key,
  chave           text not null references public.configuracoes (chave) on delete cascade,
  valor_anterior  jsonb,
  valor_novo      jsonb not null,
  alterado_por    uuid default auth.uid(),
  alterado_em     timestamptz not null default now(),
  origem          text not null default 'directo',
  motivo          text,
  aprovado_por    uuid
);
create index configuracoes_versoes_chave_idx on public.configuracoes_versoes (chave, alterado_em desc);

create table public.alteracoes_configuracao (
  id              uuid primary key default gen_random_uuid(),
  chave           text not null references public.configuracoes (chave) on delete cascade,
  valor_actual    jsonb,
  valor_proposto  jsonb not null,
  motivo          text not null default '' check (char_length(motivo) <= 500),
  proposto_por    uuid not null default auth.uid(),
  proposto_em     timestamptz not null default now(),
  estado          text not null default 'PENDENTE' check (estado in ('PENDENTE', 'APROVADA', 'REJEITADA', 'CANCELADA')),
  decidido_por    uuid,
  decidido_em     timestamptz,
  comentario      text check (char_length(comentario) <= 500)
);
create unique index alteracoes_uma_pendente on public.alteracoes_configuracao (chave) where estado = 'PENDENTE';

-- Cada mudança de valor fica registada (inclui as feitas pelos ecrãs antigos).
create or replace function public.tg_versao_configuracao()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.valor is distinct from old.valor then
    insert into public.configuracoes_versoes (chave, valor_anterior, valor_novo, origem, motivo, aprovado_por)
    values (new.chave, old.valor, new.valor,
            coalesce(nullif(current_setting('app.config_origem', true), ''), 'directo'),
            nullif(current_setting('app.config_motivo', true), ''),
            nullif(current_setting('app.config_aprovado_por', true), '')::uuid);
  end if;
  return new;
end;
$$;
create trigger configuracoes_versao after update on public.configuracoes
  for each row execute function public.tg_versao_configuracao();

alter table public.configuracoes_versoes enable row level security;
alter table public.alteracoes_configuracao enable row level security;
revoke all on public.configuracoes_versoes, public.alteracoes_configuracao from anon, authenticated;
grant select on public.configuracoes_versoes, public.alteracoes_configuracao to authenticated;
create policy versoes_ler on public.configuracoes_versoes for select to authenticated
  using ((select public.tem_permissao('configuracoes.ver')));
create policy alteracoes_ler on public.alteracoes_configuracao for select to authenticated
  using ((select public.tem_permissao('configuracoes.ver')));
create trigger auditar after insert or update or delete on public.alteracoes_configuracao
  for each row execute function public.tg_auditar();

-- Valida um valor segundo os metadados do parâmetro; devolve a mensagem de erro ou null.
create or replace function public.validar_valor_configuracao(c public.configuracoes, v jsonb)
returns text
language plpgsql immutable set search_path = public
as $$
declare
  s text;
  n numeric;
begin
  if v is null then return 'Valor em falta.'; end if;
  case c.tipo
    when 'booleano' then
      if jsonb_typeof(v) <> 'boolean' then return 'Indique sim ou não.'; end if;
    when 'numero' then
      if jsonb_typeof(v) <> 'number' then return 'Indique um número.'; end if;
      n := (v #>> '{}')::numeric;
      if c.validacao ? 'min' and n < (c.validacao ->> 'min')::numeric then return format('O valor mínimo é %s.', c.validacao ->> 'min'); end if;
      if c.validacao ? 'max' and n > (c.validacao ->> 'max')::numeric then return format('O valor máximo é %s.', c.validacao ->> 'max'); end if;
    when 'json' then
      null;
    else
      if jsonb_typeof(v) <> 'string' then return 'Indique um texto.'; end if;
      s := v #>> '{}';
      if c.validacao ? 'min' and char_length(btrim(s)) < (c.validacao ->> 'min')::int then return format('Mínimo de %s caracteres.', c.validacao ->> 'min'); end if;
      if char_length(s) > coalesce((c.validacao ->> 'max')::int, case when c.tipo = 'texto_longo' then 2000 else 300 end) then
        return format('Máximo de %s caracteres.', coalesce(c.validacao ->> 'max', '300'));
      end if;
      if c.tipo = 'lista' and not (c.opcoes ? s) then return 'Escolha um dos valores da lista.'; end if;
      if s <> '' and c.tipo = 'email' and s !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'Email inválido.'; end if;
      if s <> '' and c.tipo = 'url' and s !~* '^https://[^\s]+$' then return 'O endereço deve começar por https://.'; end if;
      if s <> '' and c.tipo = 'telefone' and s !~ '^\+?[0-9 ]{9,20}$' then return 'Telefone inválido.'; end if;
      if c.tipo = 'mes' and s !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$' then return 'Use o formato AAAA-MM.'; end if;
  end case;
  return null;
end;
$$;

create or replace function public.aplicar_configuracao(p_chave text, p_valor jsonb, p_origem text, p_motivo text, p_aprovado_por uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform set_config('app.config_origem', p_origem, true);
  perform set_config('app.config_motivo', coalesce(p_motivo, ''), true);
  perform set_config('app.config_aprovado_por', coalesce(p_aprovado_por::text, ''), true);
  update public.configuracoes set valor = p_valor, updated_at = now(), updated_by = auth.uid() where chave = p_chave;
  perform set_config('app.config_origem', '', true);
  perform set_config('app.config_motivo', '', true);
  perform set_config('app.config_aprovado_por', '', true);
end;
$$;

-- Altera um parâmetro. Devolve APLICADA, PENDENTE (aguarda aprovação) ou SEM_ALTERACAO.
create or replace function public.definir_configuracao(p_chave text, p_valor jsonb, p_motivo text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  c public.configuracoes;
  v_erro text;
  v_aprovacao boolean;
  v_ha_aprovador boolean;
begin
  if not public.tem_permissao('configuracoes.gerir') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into c from public.configuracoes where chave = p_chave;
  if not found then raise exception 'Parâmetro desconhecido: %.', p_chave using errcode = 'P0002'; end if;
  if c.gerido_em is not null then
    raise exception 'Este parâmetro é alterado no seu próprio ecrã (%).', c.gerido_em using errcode = 'P0001';
  end if;
  v_erro := public.validar_valor_configuracao(c, p_valor);
  if v_erro is not null then raise exception '%: %', c.titulo, v_erro using errcode = '22023'; end if;
  if c.valor = p_valor then return 'SEM_ALTERACAO'; end if;

  if c.critico then
    v_aprovacao := coalesce((select valor = 'true'::jsonb from public.configuracoes where chave = 'aprovacao_alteracoes_criticas'), true);
    v_ha_aprovador := exists (
      select 1 from public.profiles pr join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
       where pr.activo and pp.permissao = 'configuracoes.aprovar' and pr.id <> auth.uid());
    if v_aprovacao and v_ha_aprovador then
      if exists (select 1 from public.alteracoes_configuracao where chave = p_chave and estado = 'PENDENTE') then
        raise exception 'Já existe uma alteração pendente para «%». Aguarde a decisão ou cancele-a.', c.titulo using errcode = 'P0001';
      end if;
      insert into public.alteracoes_configuracao (chave, valor_actual, valor_proposto, motivo)
      values (p_chave, c.valor, p_valor, coalesce(btrim(p_motivo), ''));
      return 'PENDENTE';
    end if;
    perform public.aplicar_configuracao(p_chave, p_valor,
      case when v_aprovacao then 'central_sem_aprovador' else 'central' end, p_motivo, null);
    return 'APLICADA';
  end if;

  perform public.aplicar_configuracao(p_chave, p_valor, 'central', p_motivo, null);
  return 'APLICADA';
end;
$$;

create or replace function public.decidir_alteracao_configuracao(p_id uuid, p_aprovar boolean, p_comentario text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare a public.alteracoes_configuracao;
begin
  if not public.tem_permissao('configuracoes.aprovar') then
    raise exception 'Sem permissão para aprovar alterações.' using errcode = '42501';
  end if;
  select * into a from public.alteracoes_configuracao where id = p_id and estado = 'PENDENTE' for update;
  if not found then raise exception 'A alteração já não está pendente.' using errcode = 'P0001'; end if;
  if a.proposto_por = auth.uid() then
    raise exception 'Quem propôs a alteração não a pode aprovar nem rejeitar.' using errcode = 'P0001';
  end if;
  update public.alteracoes_configuracao
     set estado = case when p_aprovar then 'APROVADA' else 'REJEITADA' end,
         decidido_por = auth.uid(), decidido_em = now(), comentario = left(p_comentario, 500)
   where id = p_id;
  if p_aprovar then
    perform public.aplicar_configuracao(a.chave, a.valor_proposto, 'aprovacao', a.motivo, auth.uid());
  end if;
end;
$$;

create or replace function public.cancelar_alteracao_configuracao(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.alteracoes_configuracao set estado = 'CANCELADA', decidido_por = auth.uid(), decidido_em = now()
   where id = p_id and estado = 'PENDENTE'
     and (proposto_por = auth.uid() or public.tem_permissao('configuracoes.aprovar'));
  if not found then raise exception 'Não é possível cancelar esta alteração.' using errcode = 'P0001'; end if;
end;
$$;

-- Volta ao valor anterior de uma versão (passa pela mesma validação e aprovação).
create or replace function public.restaurar_versao_configuracao(p_versao bigint, p_motivo text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare v public.configuracoes_versoes;
begin
  select * into v from public.configuracoes_versoes where id = p_versao;
  if not found or v.valor_anterior is null then raise exception 'Versão sem valor anterior.' using errcode = 'P0001'; end if;
  return public.definir_configuracao(v.chave, v.valor_anterior, coalesce(p_motivo, format('Restauro da versão %s', p_versao)));
end;
$$;

create or replace function public.restaurar_predefinido(p_chave text, p_motivo text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare v jsonb;
begin
  select valor_predefinido into v from public.configuracoes where chave = p_chave;
  if v is null then raise exception 'Este parâmetro não tem valor predefinido.' using errcode = 'P0001'; end if;
  return public.definir_configuracao(p_chave, v, coalesce(p_motivo, 'Restaurar valor predefinido'));
end;
$$;

-- Valores visíveis antes de iniciar sessão (nome, aparência, manutenção).
create or replace function public.configuracoes_publicas()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb) from public.configuracoes where publico
$$;

-- -----------------------------------------------------------------------------
-- 4. Modo de manutenção (aplicado nas próprias funções de autorização)
-- -----------------------------------------------------------------------------
create or replace function public.bloqueado_por_manutencao()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select valor = 'true'::jsonb from public.configuracoes where chave = 'modo_manutencao'), false)
     and not exists (
       select 1 from public.profiles pr join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
        where pr.id = auth.uid() and pr.activo and pp.permissao in ('configuracoes.gerir', 'configuracoes.aprovar'))
$$;

create or replace function public.tem_perfil()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and activo and perfil_id is not null)
         and public.mfa_satisfeito()
         and not public.bloqueado_por_manutencao()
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
           and not public.bloqueado_por_manutencao()
$$;

-- -----------------------------------------------------------------------------
-- 5. Funcionalidades (feature flags)
-- -----------------------------------------------------------------------------
create table public.funcionalidades (
  codigo        text primary key check (codigo ~ '^[a-z_]{2,40}$'),
  nome          text not null,
  descricao     text not null default '',
  activo        boolean not null default true,
  experimental  boolean not null default false,
  perfis        uuid[] not null default '{}',
  activar_em    timestamptz,
  desactivar_em timestamptz,
  ordem         smallint not null default 100,
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid(),
  constraint funcionalidade_periodo check (desactivar_em is null or activar_em is null or desactivar_em > activar_em)
);
insert into public.funcionalidades (codigo, nome, descricao, ordem) values
  ('planeamento', 'Actividades e campanha', 'Planeamento de actividades, campanha eleitoral e recenseamento.', 10),
  ('indicadores', 'Indicadores', 'Indicadores de militância e finanças.', 20),
  ('crescimento', 'Crescimento', 'Evolução e metas de crescimento.', 30),
  ('relatorios', 'Relatórios', 'Relatórios cadastrais e financeiros (PDF/CSV).', 40),
  ('comunicacoes', 'Comunicações', 'SMS, Email e WhatsApp. Desligado: nada é enviado (as mensagens ficam na fila).', 50),
  ('importar', 'Importar (Excel)', 'Carga inicial de militantes e quotas.', 60)
on conflict do nothing;

alter table public.funcionalidades enable row level security;
revoke all on public.funcionalidades from anon, authenticated;
grant select on public.funcionalidades to authenticated;
create policy funcionalidades_ler on public.funcionalidades for select to authenticated using ((select public.tem_perfil()));
create trigger auditar after insert or update or delete on public.funcionalidades
  for each row execute function public.tg_auditar();

-- Activa agora (sem olhar a perfis): usada pelos processos automáticos.
create or replace function public.funcionalidade_activa(p_codigo text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select activo and (activar_em is null or activar_em <= now()) and (desactivar_em is null or desactivar_em > now())
                     from public.funcionalidades where codigo = p_codigo), true)
$$;

-- Funcionalidades disponíveis para o utilizador actual.
create or replace function public.minhas_funcionalidades()
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(f.codigo order by f.ordem), '{}')
    from public.funcionalidades f
   where public.funcionalidade_activa(f.codigo)
     and (cardinality(f.perfis) = 0 or (select perfil_id from public.profiles where id = auth.uid()) = any (f.perfis))
     and (not f.experimental or public.tem_permissao('configuracoes.gerir'))
$$;

create or replace function public.guardar_funcionalidade(
  p_codigo text, p_activo boolean, p_experimental boolean, p_perfis uuid[], p_activar_em timestamptz, p_desactivar_em timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('configuracoes.gerir') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(coalesce(p_perfis, '{}')) x where not exists (select 1 from public.perfis where id = x)) then
    raise exception 'Perfil inexistente.' using errcode = 'P0002';
  end if;
  update public.funcionalidades
     set activo = p_activo, experimental = p_experimental, perfis = coalesce(p_perfis, '{}'),
         activar_em = p_activar_em, desactivar_em = p_desactivar_em, updated_at = now(), updated_by = auth.uid()
   where codigo = p_codigo;
  if not found then raise exception 'Funcionalidade desconhecida.' using errcode = 'P0002'; end if;
end;
$$;

-- Comunicações desligadas: nada sai (as mensagens ficam pendentes).
create or replace function public.executar_notificacoes_diarias()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.funcionalidade_activa('comunicacoes') then
    perform public.gerar_notificacoes();
    perform public.disparar_envio_notificacoes();
  end if;
end;
$$;

create or replace function public.disparar_envio_notificacoes()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_url     text;
  v_segredo text;
begin
  if not public.funcionalidade_activa('comunicacoes') then return; end if;
  select valor into v_url from privado.parametros_sistema where chave = 'url_projecto';
  select valor into v_segredo from privado.parametros_sistema where chave = 'segredo_agendamento';
  if v_url is null or v_segredo is null then
    return;
  end if;
  if not exists (select 1 from public.mensagens where estado = 'PENDENTE' and agendado_para <= now()) then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/notificacoes',
    body := jsonb_build_object('accao', 'processar', 'origem', 'agendamento'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-agendamento', v_segredo),
    timeout_milliseconds := 120000
  );
end;
$$;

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

  if to_regclass('cron.job') is not null then
    perform cron.schedule('sgi-notificacoes-diarias', format('0 %s * * *', (p_hora_envio + 23) % 24),
      $job$ select public.executar_notificacoes_diarias(); $job$);
  end if;
end;
$$;

do $$
declare v_hora int;
begin
  if to_regclass('cron.job') is not null then
    select hora_envio into v_hora from public.parametros_notificacoes;
    perform cron.schedule('sgi-notificacoes-diarias', format('0 %s * * *', (coalesce(v_hora, 8) + 23) % 24),
      $job$ select public.executar_notificacoes_diarias(); $job$);
  end if;
end $$;

-- Fila: com Comunicações desligadas só saem as mensagens de teste.
create or replace function public.notif_reservar(p_limite int default 100)
returns setof public.mensagens
language plpgsql security definer set search_path = public
as $$
declare
  v_hora int := extract(hour from (now() at time zone 'Africa/Luanda'));
  v_dentro boolean;
  v_activa boolean := public.funcionalidade_activa('comunicacoes');
begin
  select v_hora >= janela_inicio and v_hora < janela_fim into v_dentro from public.parametros_notificacoes;
  v_dentro := coalesce(v_dentro, true) and v_activa;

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
revoke all on function public.notif_reservar(int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.notif_reservar(int) to service_role;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Tabelas de referência
-- -----------------------------------------------------------------------------
create table public.listas_referencia (
  id      uuid primary key default gen_random_uuid(),
  lista   text not null check (lista in ('cargos', 'bairros', 'sectores', 'zonas')),
  valor   text not null check (char_length(btrim(valor)) between 1 and 120),
  ordem   smallint not null default 100,
  activo  boolean not null default true
);
create unique index listas_valor_unico on public.listas_referencia (lista, lower(btrim(valor)));

insert into public.listas_referencia (lista, valor, ordem)
select 'cargos', v, o from unnest(array[
  'Primeiro (a) Secretário', 'Segundo Secretário', 'Secretário / Organização e Mobilização',
  'Secretário P/ Questões Políticas e Eleitorais', 'Secretário P/ Questões da Comunidade',
  'Secretário P/ Informação e Propaganda', 'Secretário P/ Formação de Militantes e Educação Patriótica',
  'Comissão de Auditoria, Ética e Disciplina', 'Tesoureiro', 'Coordenadora da Secção da OMA',
  'Coordenador (a) do Núcleo da JMPLA', 'Membros de direcção (suplentes)', 'Militantes', 'Membro do Partido'
]) with ordinality as t(v, o)
on conflict do nothing;

-- Valores já usados nos militantes (nada é alterado nos registos).
insert into public.listas_referencia (lista, valor)
select distinct on (l, lower(btrim(v))) l, btrim(v) from (
  select 'bairros' as l, bairro as v from public.militantes
  union all select 'sectores', setor from public.militantes
  union all select 'zonas', zona from public.militantes
  union all select 'cargos', cargo from public.militantes
) x where nullif(btrim(v), '') is not null
on conflict do nothing;

alter table public.listas_referencia enable row level security;
revoke all on public.listas_referencia from anon, authenticated;
grant select on public.listas_referencia to authenticated;
create policy listas_ler on public.listas_referencia for select to authenticated using ((select public.tem_perfil()));
create trigger auditar after insert or update or delete on public.listas_referencia
  for each row execute function public.tg_auditar();

create or replace function public.guardar_item_lista(p_id uuid, p_lista text, p_valor text, p_ordem int, p_activo boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid := p_id;
begin
  if not public.tem_permissao('configuracoes.gerir') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if exists (select 1 from public.listas_referencia where lista = p_lista and lower(btrim(valor)) = lower(btrim(p_valor)) and id is distinct from p_id) then
    raise exception 'Esse valor já existe na lista.' using errcode = 'P0001';
  end if;
  if v_id is null then
    insert into public.listas_referencia (lista, valor, ordem, activo) values (p_lista, btrim(p_valor), coalesce(p_ordem, 100), coalesce(p_activo, true))
    returning id into v_id;
  else
    update public.listas_referencia set valor = btrim(p_valor), ordem = coalesce(p_ordem, ordem), activo = coalesce(p_activo, activo)
     where id = v_id and lista = p_lista;
    if not found then raise exception 'Registo não encontrado.' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end;
$$;

-- Só se elimina um valor que nenhum militante usa; caso contrário, desactiva-se.
create or replace function public.eliminar_item_lista(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare r public.listas_referencia;
begin
  if not public.tem_permissao('configuracoes.gerir') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into r from public.listas_referencia where id = p_id;
  if not found then return; end if;
  if exists (select 1 from public.militantes m where lower(btrim(case r.lista
              when 'cargos' then m.cargo when 'bairros' then m.bairro when 'sectores' then m.setor else m.zona end)) = lower(btrim(r.valor))) then
    raise exception 'Há militantes com este valor: desactive-o em vez de o eliminar.' using errcode = 'P0001';
  end if;
  delete from public.listas_referencia where id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Administração técnica
-- -----------------------------------------------------------------------------
create or replace function public.tarefas_agendadas()
returns table (nome text, agenda text, activa boolean, ultima_execucao timestamptz, ultimo_estado text, ultima_mensagem text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.tem_permissao('configuracoes.ver') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if to_regclass('cron.job') is null then return; end if;
  return query execute $q$
    select j.jobname::text, j.schedule::text, j.active, r.start_time, r.status::text, left(r.return_message, 300)
      from cron.job j
      left join lateral (select d.start_time, d.status, d.return_message from cron.job_run_details d
                          where d.jobid = j.jobid order by d.start_time desc limit 1) r on true
     where j.jobname like 'sgi-%'
     order by j.jobname $q$;
end;
$$;

create or replace function public.verificar_integridade()
returns table (verificacao text, estado text, detalhe text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
declare n bigint;
begin
  if not public.tem_permissao('configuracoes.ver') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;

  select coalesce(sum((b ->> 'percentagem')::numeric), 0) into n
    from public.configuracoes, jsonb_array_elements(valor) b where chave = 'beneficiarios_partilha';
  return query select 'Regra de partilha soma 100 %'::text, case when n = 100 then 'ok' else 'erro' end, format('Soma actual: %s %%', n);

  select count(*) into n from public.profiles pr join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
   where pr.activo and pp.permissao = 'utilizadores.gerir';
  return query select 'Há quem gira utilizadores', case when n > 0 then 'ok' else 'erro' end, format('%s utilizador(es)', n);

  select count(*) into n from public.profiles pr join public.perfil_permissoes pp on pp.perfil_id = pr.perfil_id
   where pr.activo and pp.permissao = 'configuracoes.aprovar';
  return query select 'Aprovadores de alterações críticas', case when n >= 2 then 'ok' else 'aviso' end,
    case when n >= 2 then format('%s aprovadores', n) else 'Só há um aprovador: as alterações críticas aplicam-se sem segunda aprovação.' end;

  select count(*) into n from public.profiles where activo and perfil_id is null;
  return query select 'Contas activas sem perfil', case when n = 0 then 'ok' else 'aviso' end, format('%s conta(s)', n);

  select count(*) into n from public.militantes where deleted_at is null and consentimento_em is null;
  return query select 'Militantes sem consentimento registado', case when n = 0 then 'ok' else 'aviso' end, format('%s militante(s)', n);

  select count(*) into n from public.canais_comunicacao where activo and not modo_teste and not segredo_definido;
  return query select 'Canais em envio real com chave API', case when n = 0 then 'ok' else 'erro' end, format('%s canal(is) sem chave', n);

  select count(*) into n from public.fornecedores_comunicacao f
   where f.data_fim < current_date and exists (select 1 from public.canais_comunicacao c where c.fornecedor_id = f.id and not c.modo_teste);
  return query select 'Contratos de fornecedores em vigor', case when n = 0 then 'ok' else 'aviso' end, format('%s fornecedor(es) em uso com contrato terminado', n);

  select count(*) into n from public.mensagens where estado = 'FALHADA' and criado_em > now() - interval '24 hours';
  return query select 'Mensagens falhadas (24 h)', case when n = 0 then 'ok' else 'aviso' end, format('%s mensagem(ns)', n);

  select count(*) into n from public.alteracoes_configuracao where estado = 'PENDENTE';
  return query select 'Alterações críticas pendentes', case when n = 0 then 'ok' else 'aviso' end, format('%s pendente(s)', n);
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Privilégios
-- -----------------------------------------------------------------------------
revoke all on function
  public.tg_versao_configuracao(),
  public.validar_valor_configuracao(public.configuracoes, jsonb),
  public.aplicar_configuracao(text, jsonb, text, text, uuid),
  public.definir_configuracao(text, jsonb, text),
  public.decidir_alteracao_configuracao(uuid, boolean, text),
  public.cancelar_alteracao_configuracao(uuid),
  public.restaurar_versao_configuracao(bigint, text),
  public.restaurar_predefinido(text, text),
  public.configuracoes_publicas(),
  public.bloqueado_por_manutencao(),
  public.funcionalidade_activa(text),
  public.minhas_funcionalidades(),
  public.guardar_funcionalidade(text, boolean, boolean, uuid[], timestamptz, timestamptz),
  public.executar_notificacoes_diarias(),
  public.disparar_envio_notificacoes(),
  public.guardar_item_lista(uuid, text, text, int, boolean),
  public.eliminar_item_lista(uuid),
  public.tarefas_agendadas(),
  public.verificar_integridade()
from public, anon, authenticated;

grant execute on function public.configuracoes_publicas() to anon, authenticated;
grant execute on function
  public.definir_configuracao(text, jsonb, text),
  public.decidir_alteracao_configuracao(uuid, boolean, text),
  public.cancelar_alteracao_configuracao(uuid),
  public.restaurar_versao_configuracao(bigint, text),
  public.restaurar_predefinido(text, text),
  public.minhas_funcionalidades(),
  public.guardar_funcionalidade(text, boolean, boolean, uuid[], timestamptz, timestamptz),
  public.guardar_item_lista(uuid, text, text, int, boolean),
  public.eliminar_item_lista(uuid),
  public.tarefas_agendadas(),
  public.verificar_integridade()
to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Parâmetros de quotas usados também no servidor (cobranças automáticas)
-- -----------------------------------------------------------------------------
create or replace function public.valor_quota_padrao()
returns numeric language sql stable security definer set search_path = public
as $$ select coalesce((select (valor #>> '{}')::numeric from public.configuracoes where chave = 'valor_quota_padrao'), 10000) $$;

create or replace function public.inicio_cobranca()
returns date language sql stable security definer set search_path = public
as $$
  select coalesce((select to_date(valor #>> '{}', 'YYYY-MM') from public.configuracoes
                    where chave = 'inicio_cobranca' and (valor #>> '{}') ~ '^[0-9]{4}-[0-9]{2}$'), date '2026-01-01')
$$;

create or replace function public.meses_em_atraso(p_militante uuid, p_data date)
returns int language sql stable set search_path = public
as $$
  with m as (
    select greatest(public.inicio_cobranca(), date_trunc('month', data_admissao)::date) as inicio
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
                                      'valor', public.formatar_akz(a.meses * public.valor_quota_padrao())) as campos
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

revoke all on function public.valor_quota_padrao(), public.inicio_cobranca(), public.meses_em_atraso(uuid, date) from public, anon, authenticated;
revoke all on function public.gerar_notificacoes(date) from public, anon;
grant execute on function public.gerar_notificacoes(date) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.gerar_notificacoes(date) to service_role;
  end if;
end $$;
