-- Ajustes sugeridos pelo Database Advisor do Supabase.

-- 1. search_path fixo na função de carimbo
alter function public.tg_carimbar() set search_path = public;

-- 2. auth.uid() avaliado uma vez por consulta (e não por linha)
drop policy profiles_ver_proprio on public.profiles;
create policy profiles_ver_proprio on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role('Administrador')));

-- 3. Índices para as chaves estrangeiras
create index if not exists militantes_created_by_idx on public.militantes (created_by);
create index if not exists militantes_updated_by_idx on public.militantes (updated_by);
create index if not exists militantes_deleted_by_idx on public.militantes (deleted_by);
create index if not exists quotas_created_by_idx on public.quotas (created_by);
create index if not exists quotas_estornado_por_idx on public.quotas (estornado_por);
create index if not exists actividades_created_by_idx on public.actividades (created_by);
create index if not exists aprovacoes_assinado_por_idx on public.aprovacoes_distribuicao (assinado_por);
create index if not exists submissoes_submetido_por_idx on public.submissoes_distribuicao (submetido_por);
