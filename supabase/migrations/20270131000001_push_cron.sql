-- FRUIT MY · run the notification sender every 5 minutes (Supabase only: needs pg_net,
-- pg_cron and the Vault token; skipped on a plain PostgreSQL test database).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_extension where extname = 'pg_cron')
     and to_regclass('vault.decrypted_secrets') is not null then
    create extension if not exists pg_net;
    perform cron.unschedule('fruitmy-push') where exists (select 1 from cron.job where jobname = 'fruitmy-push');
    perform cron.schedule('fruitmy-push', '*/5 * * * *', $job$
      select net.http_post(
        url := 'https://mlpqzcunxegueugcydkx.supabase.co/functions/v1/push-send',
        headers := jsonb_build_object('content-type', 'application/json',
          'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_token')),
        body := '{}'::jsonb, timeout_milliseconds := 20000)
    $job$);
  end if;
end $$;
