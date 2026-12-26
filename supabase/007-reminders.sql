-- The daily streak reminder. Run after 006 and after deploying the notify function.
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into app_keys (name, value) values ('cron', gen_random_uuid()::text) on conflict do nothing;
-- Hourly; the function itself only sends between 17:00 and 21:00 in London, once a day each.
select cron.schedule('emerald-reminders', '5 * * * *', $$
  select net.http_post(url := 'https://xfeeykzprkwcxuqzlgku.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron', (select value from public.app_keys where name = 'cron')),
    body := '{"type":"remind"}'::jsonb) $$);
