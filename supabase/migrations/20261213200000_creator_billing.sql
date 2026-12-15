begin;

alter table public.platform_plans drop constraint platform_plans_initial_zero_price_check,
  drop constraint platform_plans_launch_visibility_check,
  add constraint platform_plans_publishable check (not is_active or
    ((is_free and code = 'free') or (price_cents > 0 and billing_interval = 'monthly' and currency = 'BRL')));

create table public.creator_billing_settings (
  id boolean primary key default true check (id),
  environment text not null default 'production' check (environment in ('sandbox','production')),
  enrollment_enabled boolean not null default false,
  grace_days integer not null default 7 check (grace_days between 0 and 30)
);
insert into public.creator_billing_settings default values;
create table public.creator_billing_pilot (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true
);

alter table public.creator_subscriptions drop constraint creator_subscriptions_status_check,
  add constraint creator_subscriptions_status_check check (status in ('pending','trialing','active','past_due','canceled','expired')),
  add column environment text check (environment in ('sandbox','production')),
  add column asaas_customer_id text,
  add column asaas_subscription_id text,
  add column plan_snapshot jsonb,
  add column first_due_on date,
  add column grace_days integer not null default 7 check (grace_days between 0 and 30),
  add column change_snapshot jsonb,
  add column change_on date,
  add column change_synced boolean not null default false,
  add column closing_reason text check (closing_reason in ('user','overdue','remote')),
  add column closed_at timestamptz,
  add column reconcile_after timestamptz not null default now(),
  add column billing_issue text,
  add unique (environment, asaas_subscription_id);
create unique index creator_subscription_one_open on public.creator_subscriptions(user_id,environment)
  where environment is not null and closed_at is null;

alter table public.platform_payment_records drop constraint platform_payment_records_status_check,
  add constraint platform_payment_records_status_check check (status in ('pending','paid','failed','overdue','refunded','disputed','canceled')),
  add column environment text,
  add column asaas_payment_id text,
  add column cycle_on date,
  add column cycle_end timestamptz,
  add column plan_snapshot jsonb,
  add column card_attempt_id uuid,
  add unique (environment, asaas_payment_id);
create unique index creator_payment_one_per_cycle on public.platform_payment_records(subscription_id,cycle_on)
  where asaas_payment_id is not null and status not in ('canceled','refunded');

create table public.creator_billing_events (
  environment text not null,
  event_id text not null,
  subscription_id uuid not null references public.creator_subscriptions(id) on delete cascade,
  primary key(environment,event_id)
);
create table public.creator_billing_emails (
  id bigint generated always as identity primary key,
  subscription_id uuid not null references public.creator_subscriptions(id) on delete cascade,
  dedupe_key text not null,
  kind text not null check (kind in ('activated','renewed','payment_failed','canceled')),
  recipient text not null,
  details jsonb not null,
  state text not null default 'pending' check (state in ('pending','sending','preview','sent','failed')),
  attempted_at timestamptz,
  first_attempt_at timestamptz,
  attempt_id uuid,
  unique(subscription_id,dedupe_key)
);
alter table public.creator_billing_settings enable row level security;
alter table public.creator_billing_pilot enable row level security;
alter table public.creator_billing_events enable row level security;
alter table public.creator_billing_emails enable row level security;
revoke all on public.creator_billing_settings, public.creator_billing_pilot, public.creator_billing_events,
  public.creator_billing_emails from public,anon,authenticated;
grant select,insert,update on public.creator_billing_settings, public.creator_billing_pilot,
  public.creator_billing_events, public.creator_billing_emails to service_role;
revoke insert,update,delete on public.creator_subscriptions,public.platform_payment_records,public.platform_plans
  from public,anon,authenticated;
grant select,insert,update on public.creator_subscriptions,public.platform_payment_records,public.platform_plans to service_role;

create function public.creator_plan_snapshot(plan public.platform_plans) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',plan.id,'code',plan.code,'name',plan.name,'price_cents',plan.price_cents,
    'max_birds',plan.max_birds,'features',plan.features,'version',plan.updated_at);
$$;

create function public.reserve_creator_subscription(p_user uuid,p_plan uuid,p_price integer,p_version timestamptz,p_env text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare plan public.platform_plans%rowtype;
  existing public.creator_subscriptions%rowtype;
  payer text;
  days integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('creator-billing:'||p_user,0));
  select * into existing from public.creator_subscriptions where user_id=p_user and environment=p_env
    and (closed_at is null or ends_at>now()) order by created_at desc limit 1;
  if found then return jsonb_build_object('code','existing_subscription','id',existing.id); end if;
  select grace_days into days from public.creator_billing_settings where enrollment_enabled and environment=p_env for share;
  if days is null or not exists (select 1 from public.creator_billing_pilot where user_id=p_user and enabled) then
    return jsonb_build_object('code','enrollment_disabled');
  end if;
  select * into plan from public.platform_plans where id=p_plan and is_active and not is_free
    and price_cents>0 and billing_interval='monthly' for share;
  if not found or p_price is distinct from plan.price_cents or p_version is distinct from plan.updated_at then
    return jsonb_build_object('code','plan_changed');
  end if;
  select asaas_customer_id into payer from public.asaas_customers where user_id=p_user and environment=p_env;
  if payer is null then return jsonb_build_object('code','payer_required'); end if;
  insert into public.creator_subscriptions(user_id,plan_id,status,environment,asaas_customer_id,
    plan_snapshot,first_due_on,grace_days,reconcile_after)
    values(p_user,p_plan,'pending',p_env,payer,public.creator_plan_snapshot(plan),
      (now() at time zone 'America/Sao_Paulo')::date,days,now()+interval '2 minutes')
    returning * into existing;
  return to_jsonb(existing);
end;
$$;

create function public.queue_creator_plan_change(p_user uuid,p_id uuid,p_plan uuid,p_price integer,p_version timestamptz,p_env text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare sub public.creator_subscriptions%rowtype;
  plan public.platform_plans%rowtype;
  effective date;
begin
  select * into sub from public.creator_subscriptions where id=p_id and user_id=p_user and environment=p_env for update;
  if not found or sub.status <> 'active' or sub.closing_reason is not null or sub.change_on is not null
    or sub.asaas_subscription_id is null or coalesce(sub.ends_at,now())<=now() or sub.plan_id=p_plan then
    return jsonb_build_object('code','change_unavailable');
  end if;
  select * into plan from public.platform_plans where id=p_plan and is_active and not is_free
    and billing_interval='monthly' for share;
  if not found or p_price is distinct from plan.price_cents or p_version is distinct from plan.updated_at then
    return jsonb_build_object('code','plan_changed');
  end if;
  effective := (sub.ends_at at time zone 'America/Sao_Paulo')::date;
  update public.creator_subscriptions set change_snapshot=public.creator_plan_snapshot(plan),change_on=effective,
    change_synced=false,reconcile_after=now(),billing_issue=null,updated_at=now() where id=sub.id returning * into sub;
  return to_jsonb(sub);
end;
$$;

create function public.enqueue_creator_billing_email(p_sub uuid,p_key text,p_kind text,p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.creator_billing_emails(subscription_id,dedupe_key,kind,recipient,details)
    select p_sub,p_key,p_kind,u.email,p_details from public.creator_subscriptions s join auth.users u on u.id=s.user_id
    where s.id=p_sub and u.email_confirmed_at is not null and nullif(u.email,'') is not null
    on conflict(subscription_id,dedupe_key) do nothing;
$$;

create function public.apply_creator_billing_payment(p_sub uuid,p_env text,p_event text,p_payment text,p_customer text,
  p_provider_sub text,p_amount integer,p_cycle date,p_status text)
returns text language plpgsql security invoker set search_path = '' as $$
declare sub public.creator_subscriptions%rowtype;
  existing public.platform_payment_records%rowtype;
  terms jsonb;
  until_date timestamptz;
  confirmed_before boolean;
  scheduled boolean;
  notice jsonb;
begin
  select * into sub from public.creator_subscriptions where id=p_sub and environment=p_env for update;
  if not found or sub.asaas_subscription_id is distinct from p_provider_sub or sub.asaas_customer_id is distinct from p_customer then
    return 'unmatched';
  end if;
  insert into public.creator_billing_events(environment,event_id,subscription_id) values(p_env,p_event,p_sub)
    on conflict do nothing;
  if not found then return 'duplicate'; end if;

  select * into existing from public.platform_payment_records where environment=p_env and asaas_payment_id=p_payment for update;
  if existing.id is not null and existing.subscription_id <> p_sub then return 'unmatched'; end if;
  if existing.status in ('paid','refunded') and p_status in ('failed','overdue','pending') then return 'stale'; end if;
  if existing.status in ('failed','overdue') and p_status='pending' then return 'stale'; end if;
  if existing.status='refunded' then return 'stale'; end if;
  p_cycle := coalesce(existing.cycle_on,p_cycle);
  if p_cycle is null or p_cycle<sub.first_due_on then return 'unmatched'; end if;
  scheduled := sub.change_on is not null and p_cycle>=sub.change_on;
  terms := case when existing.status in ('paid','refunded','disputed') then existing.plan_snapshot
    when scheduled and p_amount=(sub.change_snapshot->>'price_cents')::integer then sub.change_snapshot
    else sub.plan_snapshot end;
  if p_amount is distinct from (terms->>'price_cents')::integer or
    (p_status='paid' and scheduled and not sub.change_synced and terms=sub.change_snapshot) then
    update public.creator_subscriptions set billing_issue='verify_cycle_amount',updated_at=now() where id=p_sub;
    return 'review';
  end if;
  if exists (select 1 from public.platform_payment_records where subscription_id=p_sub and cycle_on=p_cycle
    and asaas_payment_id<>p_payment and status not in ('canceled','refunded')) then
    update public.creator_subscriptions set billing_issue='duplicate_cycle',updated_at=now() where id=p_sub;
    return 'review';
  end if;
  until_date := (date_trunc('month',p_cycle+interval '1 month') +
    make_interval(days => least(extract(day from sub.first_due_on)::integer,
      extract(day from date_trunc('month',p_cycle+interval '2 months')-interval '1 day')::integer)-1))
    at time zone 'America/Sao_Paulo';
  confirmed_before := exists(select 1 from public.platform_payment_records where subscription_id=p_sub
    and status in ('paid','refunded','disputed') and asaas_payment_id<>p_payment);
  insert into public.platform_payment_records(user_id,subscription_id,amount_cents,status,payment_method,external_reference,
    due_at,paid_at,environment,asaas_payment_id,cycle_on,cycle_end,plan_snapshot)
    values(sub.user_id,p_sub,p_amount,p_status,'CREDIT_CARD','avespet:subscription:'||p_sub,
      p_cycle::timestamp at time zone 'America/Sao_Paulo',case when p_status='paid' then now() end,
      p_env,p_payment,p_cycle,until_date,terms)
    on conflict(environment,asaas_payment_id) do update set status=excluded.status,amount_cents=excluded.amount_cents,
      plan_snapshot=excluded.plan_snapshot,paid_at=coalesce(public.platform_payment_records.paid_at,excluded.paid_at);

  notice := jsonb_build_object('plan',terms->>'name','amount_cents',p_amount,'until',until_date,'due_on',p_cycle);
  if p_status='paid' and existing.status is distinct from 'paid' then
    if sub.closed_at is not null and (sub.ends_at is null or until_date>sub.ends_at) then
      update public.creator_subscriptions set billing_issue='payment_after_cancel' where id=p_sub;
      return 'review';
    end if;
    if until_date>coalesce(sub.ends_at,'-infinity') and sub.closing_reason is null then
      update public.creator_subscriptions set status='active',ends_at=until_date,
        grace_days=(select grace_days from public.creator_billing_settings where id),
        plan_id=(terms->>'id')::uuid,plan_snapshot=terms,
        change_snapshot=case when scheduled and terms=sub.change_snapshot then null else change_snapshot end,
        change_on=case when scheduled and terms=sub.change_snapshot then null else change_on end,
        change_synced=case when scheduled and terms=sub.change_snapshot then false else change_synced end,
        billing_issue=case when scheduled and terms<>sub.change_snapshot then 'plan_change_not_applied' else null end,
        updated_at=now() where id=p_sub;
    end if;
    perform public.enqueue_creator_billing_email(p_sub,'paid:'||p_payment,
      case when confirmed_before then 'renewed' else 'activated' end,notice);
  elsif p_status in ('failed','overdue') and p_cycle<=(now() at time zone 'America/Sao_Paulo')::date
    and sub.closed_at is null and coalesce(sub.ends_at,'-infinity')<=now() then
    update public.creator_subscriptions set status='past_due',updated_at=now() where id=p_sub;
    perform public.enqueue_creator_billing_email(p_sub,'failed:'||p_payment,'payment_failed',notice);
  elsif p_status in ('refunded','disputed') and existing.status='paid' and existing.cycle_end=sub.ends_at then
    update public.creator_subscriptions set ends_at=(select max(cycle_end) from public.platform_payment_records
      where subscription_id=p_sub and status='paid'),status=case when closed_at is null then 'past_due' else status end,
      billing_issue='payment_reversed',updated_at=now() where id=p_sub;
  end if;
  return 'processed';
end;
$$;

create function public.close_creator_subscription(p_sub uuid,p_env text,p_reason text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare sub public.creator_subscriptions%rowtype;
begin
  update public.creator_subscriptions set closed_at=now(),canceled_at=coalesce(canceled_at,now()),
    closing_reason=coalesce(closing_reason,p_reason),status=case when coalesce(closing_reason,p_reason)='overdue' then 'expired' else 'canceled' end,
    change_on=null,change_snapshot=null,change_synced=false,billing_issue=null,updated_at=now()
    where id=p_sub and environment=p_env and closed_at is null returning * into sub;
  if not found then return false; end if;
  update public.platform_payment_records set status='canceled'
    where subscription_id=p_sub and status in ('pending','failed','overdue');
  perform public.enqueue_creator_billing_email(p_sub,'canceled','canceled',
    jsonb_build_object('plan',sub.plan_snapshot->>'name','until',sub.ends_at,'reason',sub.closing_reason));
  return true;
end;
$$;

create function public.claim_creator_billing_email(p_attempt uuid) returns setof public.creator_billing_emails
language sql security invoker set search_path = '' as $$
  update public.creator_billing_emails e set state='sending',attempt_id=p_attempt,attempted_at=now(),
    first_attempt_at=coalesce(first_attempt_at,now())
  where id=(select id from public.creator_billing_emails
    where state in ('pending','sending','failed') and (attempted_at is null or attempted_at<now()-interval '2 minutes')
      and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours')
    order by id for update skip locked limit 1)
  returning e.*;
$$;

create function public.claim_creator_billing_work(p_env text) returns setof public.creator_subscriptions
language sql security invoker set search_path = '' as $$
  update public.creator_subscriptions s set reconcile_after=now()+interval '2 minutes'
  where id in (select id from public.creator_subscriptions
    where environment=p_env and closed_at is null and reconcile_after<=now()
      and (closing_reason is not null or asaas_subscription_id is null
        or (change_on is not null and not change_synced)
        or coalesce(ends_at,first_due_on::timestamp at time zone 'America/Sao_Paulo')<=now())
    order by reconcile_after for update skip locked limit 3)
  returning s.*;
$$;

create function public.expire_creator_subscription(p_sub uuid,p_env text) returns boolean
language sql security invoker set search_path = '' as $$
  with expired as (
    update public.creator_subscriptions set closing_reason='overdue',updated_at=now()
    where id=p_sub and environment=p_env and closed_at is null and closing_reason is null
      and coalesce(ends_at,first_due_on::timestamp at time zone 'America/Sao_Paulo')+make_interval(days=>grace_days)<=now()
    returning 1
  ) select exists(select 1 from expired);
$$;

create function public.claim_creator_recovery(p_user uuid,p_sub uuid,p_id uuid,p_attempt uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.creator_subscriptions
    where id=p_sub and user_id=p_user and asaas_subscription_id is not null and closed_at is null and closing_reason is null
      and coalesce(ends_at,first_due_on::timestamp at time zone 'America/Sao_Paulo')+make_interval(days=>grace_days)>now()
    for update;
  if not found then return false; end if;
  update public.platform_payment_records set card_attempt_id=p_attempt
    where id=p_id and subscription_id=p_sub and status in ('overdue','failed') and card_attempt_id is null
      and cycle_on<=(now() at time zone 'America/Sao_Paulo')::date;
  return found;
end;
$$;

revoke all on function public.reserve_creator_subscription(uuid,uuid,integer,timestamptz,text),
  public.queue_creator_plan_change(uuid,uuid,uuid,integer,timestamptz,text),
  public.enqueue_creator_billing_email(uuid,text,text,jsonb),public.claim_creator_billing_email(uuid),
  public.apply_creator_billing_payment(uuid,text,text,text,text,text,integer,date,text),public.close_creator_subscription(uuid,text,text),
  public.claim_creator_billing_work(text),public.expire_creator_subscription(uuid,text),public.claim_creator_recovery(uuid,uuid,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.reserve_creator_subscription(uuid,uuid,integer,timestamptz,text),
  public.queue_creator_plan_change(uuid,uuid,uuid,integer,timestamptz,text),
  public.enqueue_creator_billing_email(uuid,text,text,jsonb),public.claim_creator_billing_email(uuid),
  public.apply_creator_billing_payment(uuid,text,text,text,text,text,integer,date,text),public.close_creator_subscription(uuid,text,text),
  public.claim_creator_billing_work(text),public.expire_creator_subscription(uuid,text),public.claim_creator_recovery(uuid,uuid,uuid,uuid)
  to service_role;

commit;
