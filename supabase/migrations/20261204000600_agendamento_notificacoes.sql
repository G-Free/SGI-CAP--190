-- =============================================================================
-- Agendamento automático das notificações (pg_cron + pg_net, Supabase).
--
--  * todos os dias às 07:00 UTC (08:00 em Luanda): gera as mensagens
--    automáticas do dia (cobrança, aniversário, convites) e pede o envio;
--  * a cada 10 minutos: se houver mensagens pendentes (manuais ou novas
--    tentativas), chama a Edge Function «notificacoes» para as enviar.
--
-- A chamada à Edge Function usa o URL do projecto guardado em
-- privado.parametros_sistema (chave «url_projecto») e um segredo próprio
-- (chave «segredo_agendamento», criado na migração anterior). Defina o URL uma
-- vez por ambiente:
--   insert into privado.parametros_sistema values ('url_projecto', 'https://<ref>.supabase.co')
--   on conflict (chave) do update set valor = excluded.valor;
-- Fora do Supabase (sem pg_cron/pg_net) esta migração só cria a função.
-- =============================================================================

create or replace function public.disparar_envio_notificacoes()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_url     text;
  v_segredo text;
begin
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

revoke all on function public.disparar_envio_notificacoes() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;

    perform cron.unschedule(jobid) from cron.job
      where jobname in ('sgi-notificacoes-diarias', 'sgi-notificacoes-fila');

    perform cron.schedule('sgi-notificacoes-diarias', '0 7 * * *',
      $job$ select public.gerar_notificacoes(); select public.disparar_envio_notificacoes(); $job$);
    perform cron.schedule('sgi-notificacoes-fila', '*/10 * * * *',
      $job$ select public.disparar_envio_notificacoes(); $job$);
  else
    raise notice 'pg_cron/pg_net indisponíveis: agendamento das notificações não criado.';
  end if;
end $$;
