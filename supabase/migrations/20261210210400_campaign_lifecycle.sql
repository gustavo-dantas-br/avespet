begin;

alter table public.campaign_emails drop constraint campaign_emails_kind_check,
  add constraint campaign_emails_kind_check check (kind in ('payment_confirmed','publications_approved','campaign_ended')),
  add column started_at timestamptz, add column scheduled_end_at timestamptz,
  add column duration_days integer, add column ad_region text, add column includes_meta boolean,
  add column actual_reach integer, add column impressions integer;

create or replace function public.enqueue_campaign_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare template text;
begin
  if old.status = 'aguardando_pagamento' and new.status = 'paga' then
    template := 'payment_confirmed';
  elsif old.status = 'paga' and new.status = 'em_execucao' then
    template := 'publications_approved';
  elsif old.status = 'em_execucao' and new.status = 'concluida' and new.direct_checkout then
    template := 'campaign_ended';
  else
    return new;
  end if;
  insert into public.campaign_emails(order_id,kind,recipient,campaign_name,amount_cents,started_at,scheduled_end_at,
    duration_days,ad_region,includes_meta,actual_reach,impressions)
    select new.id,template,u.email,coalesce(o.package_snapshot->>'name','Campanha de divulgação'),o.contracted_cents,
      o.started_at,o.scheduled_end_at,(o.package_snapshot->>'duration_days')::integer,
      concat_ws(' · ',nullif(new.area_alvo,''),concat_ws('/',new.cidade,new.uf)),
      coalesce((o.package_snapshot->>'media_cents')::integer,0) > 0,o.actual_reach,o.impressions
    from auth.users u join public.campaign_order_operations o on o.order_id = new.id
    where u.id = new.customer_user_id and nullif(u.email,'') is not null and u.email_confirmed_at is not null
      and o.payment_confirmed_at is not null
      and (template = 'payment_confirmed' or o.started_at is not null)
      and (template <> 'campaign_ended' or o.ended_at is not null)
    on conflict (order_id,kind) do nothing;
  return new;
end;
$$;

create function public.campaign_email_priorities(p_kind text)
returns integer language sql immutable set search_path = '' as $$
  select case p_kind when 'payment_confirmed' then 1 when 'publications_approved' then 2 when 'campaign_ended' then 3 end;
$$;

create or replace function public.claim_campaign_email(p_order uuid, p_kind text, p_attempt uuid)
returns setof public.campaign_emails language sql security invoker set search_path = '' as $$
  update public.campaign_emails e
    set status = 'sending', attempt_id = p_attempt, attempted_at = now(),
      first_attempt_at = coalesce(e.first_attempt_at,now()), error_code = null
    where e.order_id = p_order and e.kind = p_kind
      and (e.status in ('pending','failed','uncertain') or (e.status = 'sending' and e.attempted_at < now() - interval '60 seconds'))
      and (e.first_attempt_at is null or e.first_attempt_at > now() - interval '23 hours')
      and not exists (select 1 from public.campaign_payments p where p.order_id = p_order
        and p.financial_status in ('canceled','refunded','disputed'))
      and not exists (select 1 from public.campaign_emails earlier where earlier.order_id = p_order
        and public.campaign_email_priorities(earlier.kind) < public.campaign_email_priorities(p_kind)
        and earlier.status not in ('sent','preview'))
    returning e.*;
$$;

create index campaign_emails_to_deliver on public.campaign_emails(created_at)
  where status in ('pending','sending','failed','uncertain');
create function public.campaign_emails_to_deliver()
returns table(order_id uuid) language sql security invoker set search_path = '' as $$
  select e.order_id from public.campaign_emails e
    where e.status in ('pending','sending','failed','uncertain')
      and (e.attempted_at is null or e.attempted_at < now() - interval '2 minutes')
      and (e.first_attempt_at is null or e.first_attempt_at > now() - interval '23 hours')
      and not exists (select 1 from public.campaign_payments p where p.order_id = e.order_id
        and p.financial_status in ('canceled','refunded','disputed'))
      and not exists (select 1 from public.campaign_emails earlier where earlier.order_id = e.order_id
        and public.campaign_email_priorities(earlier.kind) < public.campaign_email_priorities(e.kind)
        and earlier.status not in ('sent','preview'))
    order by e.created_at limit 4;
$$;
revoke all on function public.campaign_emails_to_deliver() from public, anon, authenticated;
grant execute on function public.campaign_emails_to_deliver() to service_role;

-- Avoid firing the hosted platform's CREATE EXTENSION event triggers when the
-- extension is already installed. Some projects have delegated cron privileges
-- that those triggers cannot revoke without affecting existing grants.
do $extensions$
begin
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    create extension pg_cron with schema pg_catalog;
  end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    create extension pg_net with schema extensions;
  end if;
end;
$extensions$;
select cron.schedule('avespet-campaign-lifecycle','* * * * *',$job$
  select net.http_post(url := config.url, headers := jsonb_build_object('Content-Type','application/json',
    'x-avespet-scheduler',config.token), body := '{}'::jsonb, timeout_milliseconds := 40000)
  from (
    select max(decrypted_secret) filter (where name = 'campaign_lifecycle_url') as url,
      max(decrypted_secret) filter (where name = 'campaign_lifecycle_token') as token
    from vault.decrypted_secrets where name in ('campaign_lifecycle_url','campaign_lifecycle_token')
  ) config where config.url is not null and config.token is not null;
$job$);

commit;
