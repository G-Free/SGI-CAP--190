-- =============================================================================
-- Gestão de utilizadores (módulo «Utilizadores e Permissões»)
--
-- A criação de contas, reposição de password e de MFA é feita pela Edge Function
-- `gerir-utilizadores` (precisa da chave service_role, que nunca chega ao
-- navegador). Aqui ficam as peças de base de dados que essa função e o ecrã usam.
-- =============================================================================

-- Contas criadas pelo Administrador recebem uma password temporária e têm de a
-- trocar no primeiro acesso.
alter table public.profiles
  add column if not exists deve_alterar_password boolean not null default false;

-- O próprio utilizador confirma que já definiu a sua password.
create or replace function public.password_alterada()
returns void
language sql security definer set search_path = public
as $$
  update public.profiles set deve_alterar_password = false
   where id = auth.uid() and deve_alterar_password;
$$;

-- Verificação usada pela Edge Function: Administrador activo e com 2.º factor.
create or replace function public.e_administrador()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.has_role('Administrador')
$$;

-- Lista de utilizadores para o ecrã de gestão (só Administrador).
create or replace function public.listar_utilizadores()
returns table (
  id uuid,
  nome text,
  email text,
  role public.app_role,
  activo boolean,
  deve_alterar_password boolean,
  criado_em timestamptz,
  ultimo_acesso timestamptz,
  mfa_activo boolean
)
language plpgsql stable security definer set search_path = public, auth
as $$
#variable_conflict use_column
begin
  if not public.has_role('Administrador') then
    raise exception 'Só o Administrador pode consultar os utilizadores.' using errcode = '42501';
  end if;
  return query
    select p.id, p.nome, p.email, p.role, p.activo, p.deve_alterar_password, p.created_at,
           u.last_sign_in_at,
           exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status::text = 'verified')
      from public.profiles p
      join auth.users u on u.id = p.id
     order by p.nome;
end;
$$;

-- O Administrador também pode corrigir o nome apresentado de um utilizador.
create or replace function public.definir_nome_utilizador(p_utilizador uuid, p_nome text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('Administrador') then
    raise exception 'Só o Administrador pode gerir utilizadores.' using errcode = '42501';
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

revoke all on function public.password_alterada(), public.e_administrador(), public.listar_utilizadores(),
  public.definir_nome_utilizador(uuid, text) from public, anon;
grant execute on function public.password_alterada(), public.e_administrador(), public.listar_utilizadores(),
  public.definir_nome_utilizador(uuid, text) to authenticated;
