-- =============================================================================
-- Importação de dados a partir de Excel (módulo temporário de carga inicial).
--
-- A importação usa as mesmas tabelas, RLS e restrições do registo manual
-- (militantes.editar / quotas.registar). Esta permissão apenas liga ou desliga
-- o ecrã «Importar»; quando a carga inicial terminar, basta retirá-la dos
-- perfis na matriz de permissões.
-- =============================================================================

insert into public.permissoes (codigo, modulo, descricao, ordem) values
  ('dados.importar', 'Administração', 'Importar militantes e quotas a partir de Excel (carga inicial)', 72)
on conflict (codigo) do nothing;

insert into public.perfil_permissoes (perfil_id, permissao)
select p.id, 'dados.importar' from public.perfis p where p.sistema
on conflict do nothing;

-- Regista na auditoria o resumo de cada importação (as linhas gravadas já ficam
-- registadas uma a uma pelo gatilho de auditoria das tabelas).
create or replace function public.registar_importacao(p_tipo text, p_registos int, p_rejeitados int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.tem_permissao('dados.importar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_tipo not in ('militantes', 'quotas') then
    raise exception 'Tipo de importação inválido.' using errcode = '22023';
  end if;
  insert into public.audit_log (tabela, operacao, registo_id, dados_depois)
  values ('importacao', 'IMPORT', p_tipo,
          jsonb_build_object('registos', greatest(p_registos, 0), 'rejeitados', greatest(p_rejeitados, 0)));
end;
$$;

revoke all on function public.registar_importacao(text, int, int) from public, anon;
grant execute on function public.registar_importacao(text, int, int) to authenticated;
