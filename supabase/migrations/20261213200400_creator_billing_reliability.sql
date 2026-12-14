begin;

alter table public.creator_subscriptions
  add column cancel_requested_at timestamptz,
  add column provider_state text not null default 'unknown'
    check (provider_state in ('unknown','active','inactive','deleted')),
  add column provider_checked_at timestamptz;
update public.creator_subscriptions set provider_state='deleted'
  where environment is not null and closed_at is not null and asaas_subscription_id is not null and closing_reason is not null;
alter table public.platform_payment_records
  add column provider_paid_at timestamptz,
  add column provider_paid_on date,
  add column review_reason text check (review_reason in ('after_cancel','cancel_order_unknown')),
  add column review_resolved_at timestamptz,
  add column card_attempt_at timestamptz;
-- Existing unresolved attempts go to the review queue, with their existing lock preserved.
update public.platform_payment_records set card_attempt_at=now()-interval '15 minutes'
  where card_attempt_id is not null;
alter table public.creator_billing_emails
  add column delivery_id text,
  add column last_http_status integer,
  add column delivery_checked_at timestamptz;
alter table public.creator_billing_emails drop constraint creator_billing_emails_state_check,
  add constraint creator_billing_emails_state_check
    check (state in ('pending','sending','preview','sent','delivered','failed','review'));

create index creator_billing_recovery_queue on public.platform_payment_records(environment,card_attempt_at)
  where card_attempt_id is not null;
create index creator_billing_open_queue on public.creator_subscriptions(environment,reconcile_after) where closed_at is null;
create index creator_billing_provider_lookup on public.platform_payment_records (subscription_id,cycle_on desc);
create table public.creator_billing_inbox (
  environment text not null check (environment in ('sandbox','production')),
  event_id text not null,
  event_type text not null,
  subscription_ref text not null,
  payment_ref text,
  local_ref text,
  received_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  processed_at timestamptz,
  attempts integer not null default 0,
  claim_id uuid,
  last_error text,
  primary key(environment,event_id)
);
create index creator_billing_inbox_pending on public.creator_billing_inbox(environment,available_at)
  where processed_at is null;
alter table public.creator_billing_inbox enable row level security;
revoke all on public.creator_billing_inbox from public,anon,authenticated;
grant select,insert,update on public.creator_billing_inbox to service_role;

create function public.request_creator_cancellation(p_user uuid,p_sub uuid,p_env text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.creator_subscriptions
    set closing_reason='user',cancel_requested_at=coalesce(cancel_requested_at,clock_timestamp()),
      reconcile_after=now(),updated_at=now()
    where id=p_sub and user_id=p_user and environment=p_env and closed_at is null
      and asaas_subscription_id is not null and (closing_reason is null or closing_reason='user');
  return found;
end;
$$;

create function public.creator_payment_cancel_review(p_requested timestamptz,p_paid_at timestamptz,p_paid_on date)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_requested is null then 'cancel_order_unknown'
    when p_paid_at is not null then case when p_paid_at>p_requested then 'after_cancel' end
    when p_paid_on<(p_requested at time zone 'America/Sao_Paulo')::date then null
    when p_paid_on>(p_requested at time zone 'America/Sao_Paulo')::date then 'after_cancel'
    else 'cancel_order_unknown'
  end;
$$;

create function public.claim_creator_billing_inbox(p_env text,p_claim uuid) returns setof public.creator_billing_inbox
language sql security invoker set search_path = '' as $$
  update public.creator_billing_inbox q set claim_id=p_claim,attempts=q.attempts+1,available_at=now()+interval '3 minutes'
  from (select environment,event_id from public.creator_billing_inbox
    where environment=p_env and processed_at is null and available_at<=now()
    order by available_at,received_at for update skip locked limit 10) pending
  where q.environment=pending.environment and q.event_id=pending.event_id returning q.*;
$$;

create function public.claim_creator_billing_email(p_env text,p_attempt uuid) returns setof public.creator_billing_emails
language sql security invoker set search_path = '' as $$
  update public.creator_billing_emails e set state='sending',attempt_id=p_attempt,attempted_at=now(),
    first_attempt_at=coalesce(first_attempt_at,now())
  where id=(select n.id from public.creator_billing_emails n join public.creator_subscriptions s on s.id=n.subscription_id
    where s.environment=p_env and n.state in ('pending','sending','failed')
      and (n.attempted_at is null or n.attempted_at<now()-interval '2 minutes')
      and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '23 hours')
    order by n.id for update of n skip locked limit 1) returning e.*;
$$;

drop function public.claim_creator_billing_email(uuid);

create function public.apply_creator_billing_payment(
  p_sub uuid,p_env text,p_event text,p_payment text,p_customer text,p_provider_sub text,
  p_amount integer,p_cycle date,p_status text,p_paid_at timestamptz,p_paid_on date
) returns text language plpgsql security invoker set search_path = '' as $$
declare sub public.creator_subscriptions%rowtype;
  existing public.platform_payment_records%rowtype;
  owner_id uuid;
  terms jsonb;
  until_date timestamptz;
  confirmed_before boolean;
  scheduled boolean;
  review text;
  notice jsonb;
begin
  select user_id into owner_id from public.creator_subscriptions where id=p_sub and environment=p_env;
  if owner_id is null then return 'unmatched'; end if;
  perform pg_advisory_xact_lock(hashtextextended('creator-billing:'||owner_id,0));
  select * into sub from public.creator_subscriptions where id=p_sub and environment=p_env for update;
  if not found or sub.asaas_subscription_id is distinct from p_provider_sub or sub.asaas_customer_id is distinct from p_customer then
    return 'unmatched';
  end if;
  if p_event is not null then
    insert into public.creator_billing_events(environment,event_id,subscription_id) values(p_env,p_event,p_sub)
      on conflict do nothing;
    if not found then return 'duplicate'; end if;
  end if;

  select * into existing from public.platform_payment_records where environment=p_env and asaas_payment_id=p_payment for update;
  if existing.id is not null and existing.subscription_id is distinct from p_sub then return 'unmatched'; end if;
  if existing.status in ('paid','disputed') and p_status in ('failed','overdue','pending') then return 'stale'; end if;
  if existing.status in ('failed','overdue') and p_status='pending' then return 'stale'; end if;
  if existing.status='refunded' then return 'stale'; end if;
  -- Cancellation can mark a pending charge locally before the provider confirms its capture.
  if existing.status='canceled' and p_status in ('pending','failed','overdue') then return 'stale'; end if;
  p_cycle := coalesce(existing.cycle_on,p_cycle);
  if p_cycle is null or p_cycle<sub.first_due_on then return 'unmatched'; end if;
  scheduled := sub.change_on is not null and p_cycle>=sub.change_on;
  terms := case when existing.status in ('paid','disputed') then existing.plan_snapshot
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
  if p_status='paid' and existing.review_resolved_at is null and
    (existing.review_reason is not null or (existing.status is distinct from 'paid'
      and sub.closing_reason is not null and until_date>coalesce(sub.ends_at,'-infinity'))) then
    review := case when sub.closing_reason='user'
      then public.creator_payment_cancel_review(sub.cancel_requested_at,p_paid_at,p_paid_on)
      else 'cancel_order_unknown' end;
    if review is null and sub.closed_at is not null and until_date>now() and exists(
      select 1 from public.creator_subscriptions s where s.user_id=sub.user_id and s.environment=p_env
        and s.id<>p_sub and (s.closed_at is null or s.ends_at>now())
    ) then review := 'cancel_order_unknown'; end if;
    -- An older observation without a timestamp cannot override a later definitive decision.
    if p_paid_at is null and p_paid_on is null then review := coalesce(existing.review_reason,review); end if;
  end if;

  if existing.status=p_status and existing.amount_cents=p_amount
    and existing.review_reason is not distinct from review
    and (p_status not in ('paid','refunded','disputed','canceled') or existing.card_attempt_id is null)
    and (p_status not in ('failed','overdue') or sub.status='past_due' or sub.closed_at is not null)
  then return 'unchanged'; end if;

  confirmed_before := exists(select 1 from public.platform_payment_records where subscription_id=p_sub
    and status in ('paid','refunded','disputed') and asaas_payment_id<>p_payment);
  insert into public.platform_payment_records(user_id,subscription_id,amount_cents,status,payment_method,external_reference,
    due_at,paid_at,environment,asaas_payment_id,cycle_on,cycle_end,plan_snapshot,provider_paid_at,provider_paid_on,review_reason)
    values(sub.user_id,p_sub,p_amount,p_status,'CREDIT_CARD','avespet:subscription:'||p_sub,
      p_cycle::timestamp at time zone 'America/Sao_Paulo',case when p_status='paid' then coalesce(p_paid_at,now()) end,
      p_env,p_payment,p_cycle,until_date,terms,p_paid_at,p_paid_on,review)
    on conflict(environment,asaas_payment_id) do update set status=excluded.status,amount_cents=excluded.amount_cents,
      plan_snapshot=excluded.plan_snapshot,paid_at=coalesce(public.platform_payment_records.paid_at,excluded.paid_at),
      provider_paid_at=coalesce(excluded.provider_paid_at,public.platform_payment_records.provider_paid_at),
      provider_paid_on=coalesce(excluded.provider_paid_on,public.platform_payment_records.provider_paid_on),
      review_reason=excluded.review_reason,
      review_resolved_at=case when p_status='refunded' and existing.review_reason is not null
        then now() else public.platform_payment_records.review_resolved_at end,
      card_attempt_id=case when p_status in ('paid','refunded','disputed','canceled') then null
        else public.platform_payment_records.card_attempt_id end,
      card_attempt_at=case when p_status in ('paid','refunded','disputed','canceled') then null
        else public.platform_payment_records.card_attempt_at end;

  notice := jsonb_build_object('plan',terms->>'name','amount_cents',p_amount,'until',until_date,'due_on',p_cycle,'reason',sub.closing_reason);
  if p_status='paid' and (existing.status is distinct from 'paid' or existing.review_reason is not null) then
    if review is not null then
      update public.creator_subscriptions set billing_issue='payment_after_cancel',updated_at=now() where id=p_sub;
      return 'review';
    end if;
    if until_date>coalesce(sub.ends_at,'-infinity') then
      update public.creator_subscriptions set status=case when sub.closing_reason is null then 'active' else status end,
        ends_at=until_date,grace_days=(select grace_days from public.creator_billing_settings where id),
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
    and sub.closed_at is null and sub.closing_reason is null and coalesce(sub.ends_at,'-infinity')<=now() then
    update public.creator_subscriptions set status='past_due',updated_at=now() where id=p_sub;
    perform public.enqueue_creator_billing_email(p_sub,'failed:'||p_payment,'payment_failed',notice);
  elsif p_status in ('refunded','disputed') and existing.status='paid'
    and existing.review_reason is null and existing.cycle_end=sub.ends_at then
    update public.creator_subscriptions set ends_at=(select max(cycle_end) from public.platform_payment_records
      where subscription_id=p_sub and status='paid' and review_reason is null),
      status=case when closed_at is null then 'past_due' else status end,
      billing_issue='payment_reversed',updated_at=now() where id=p_sub;
  elsif p_status='refunded' and existing.review_reason is not null then
    update public.creator_subscriptions set billing_issue=null where id=p_sub and billing_issue='payment_after_cancel'
      and not exists (select 1 from public.platform_payment_records where subscription_id=p_sub and review_reason is not null);
  end if;
  return 'processed';
end;
$$;

drop function public.apply_creator_billing_payment(uuid,text,text,text,text,text,integer,date,text);

create or replace function public.close_creator_subscription(p_sub uuid,p_env text,p_reason text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare sub public.creator_subscriptions%rowtype;
begin
  update public.creator_subscriptions set closed_at=now(),canceled_at=coalesce(canceled_at,now()),
    closing_reason=coalesce(closing_reason,p_reason),status=case when coalesce(closing_reason,p_reason)='overdue' then 'expired' else 'canceled' end,
    provider_state='deleted',provider_checked_at=now(),updated_at=now()
    where id=p_sub and environment=p_env and closed_at is null returning * into sub;
  if not found then return false; end if;
  update public.platform_payment_records set status='canceled',card_attempt_id=null,card_attempt_at=null
    where subscription_id=p_sub and status in ('pending','failed','overdue');
  perform public.enqueue_creator_billing_email(p_sub,'canceled','canceled',
    jsonb_build_object('plan',sub.plan_snapshot->>'name','until',sub.ends_at,'reason',sub.closing_reason));
  return true;
end;
$$;

create or replace function public.claim_creator_recovery(p_user uuid,p_sub uuid,p_id uuid,p_attempt uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.creator_subscriptions
    where id=p_sub and user_id=p_user and asaas_subscription_id is not null and closed_at is null and closing_reason is null
      and coalesce(ends_at,first_due_on::timestamp at time zone 'America/Sao_Paulo')+make_interval(days=>grace_days)>now()
    for update;
  if not found then return false; end if;
  update public.platform_payment_records set card_attempt_id=p_attempt,card_attempt_at=now()
    where id=p_id and subscription_id=p_sub and status in ('overdue','failed') and card_attempt_id is null
      and cycle_on<=(now() at time zone 'America/Sao_Paulo')::date;
  if not found then return false; end if;
  update public.creator_subscriptions set reconcile_after=least(reconcile_after,now()+interval '1 minute') where id=p_sub;
  return true;
end;
$$;

create or replace function public.claim_creator_billing_work(p_env text) returns setof public.creator_subscriptions
language sql security invoker set search_path = '' as $$
  update public.creator_subscriptions s set reconcile_after=now()+interval '3 minutes'
  where id in (select candidate.id from public.creator_subscriptions candidate
    where environment=p_env and closed_at is null and reconcile_after<=now()
    order by reconcile_after for update skip locked limit 6)
  returning s.*;
$$;

create or replace function public.resolve_creator_plan_access(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare terms jsonb;
  access_until timestamptz;
  paid record;
  override_row public.creator_entitlement_overrides%rowtype;
  pilot boolean;
begin
  if p_user is null then return jsonb_build_object('controlled',false); end if;
  select exists(select 1 from public.creator_billing_pilot where user_id=p_user and enabled)
    or exists(select 1 from public.creator_subscriptions s join public.creator_billing_settings c on c.environment=s.environment
      where s.user_id=p_user) into pilot;
  if not pilot then return jsonb_build_object('controlled',false); end if;

  select p.plan_snapshot,p.cycle_end,s.closing_reason,s.billing_issue,s.grace_days,s.provider_state into paid
    from public.platform_payment_records p join public.creator_subscriptions s on s.id=p.subscription_id
    join public.creator_billing_settings c on c.environment=p.environment
    where p.user_id=p_user and p.status='paid' and p.cycle_on<=(now() at time zone 'America/Sao_Paulo')::date
      and p.review_reason is null and p.cycle_end<=s.ends_at and p.plan_snapshot is not null
    order by p.cycle_on desc,p.paid_at desc limit 1;
  if found then
    access_until := paid.cycle_end + case when paid.closing_reason is null and paid.provider_state<>'inactive' and paid.billing_issue is distinct from 'payment_reversed'
      then make_interval(days=>paid.grace_days) else interval '0' end;
    if access_until>now() then terms := paid.plan_snapshot; end if;
  end if;
  if terms is null then select public.creator_plan_snapshot(p) into terms from public.platform_plans p where code='free'; end if;
  select * into override_row from public.creator_entitlement_overrides where user_id=p_user
    and (expires_at is null or expires_at>now());
  return jsonb_build_object('controlled',true,'plan',terms->>'name','plan_id',terms->>'id',
    'price_cents',terms->'price_cents','access_until',access_until,
    'max_birds',case when override_row.unlimited_birds_override then null
      when override_row.max_birds_override is not null then override_row.max_birds_override else (terms->>'max_birds')::integer end,
    'features',coalesce(terms->'features','{}') || coalesce(override_row.feature_overrides,'{}'));
end;
$$;


-- Carry forward historic records that were paid locally but never counted toward access.
update public.platform_payment_records p set review_reason='cancel_order_unknown'
  from public.creator_subscriptions s where s.id=p.subscription_id and s.closing_reason is not null
    and p.status='paid' and p.cycle_end>coalesce(s.ends_at,'-infinity');

create or replace function public.reserve_creator_subscription(p_user uuid,p_plan uuid,p_price integer,p_version timestamptz,p_env text)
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
  if exists(select 1 from public.platform_payment_records where user_id=p_user and environment=p_env and review_reason is not null)
  then return jsonb_build_object('code','review_pending'); end if;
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

create function public.set_creator_billing_settings(p_actor uuid,p_env text,p_days integer,p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.master_admins where user_id=p_actor) then return false; end if;
  update public.creator_billing_settings set grace_days=p_days,enrollment_enabled=p_enabled where id and environment=p_env;
  if not found then return false; end if;
  insert into public.master_audit_log(actor_user_id,action,resource_type,metadata)
    values(p_actor,'subscription_settings_updated','creator_billing_settings',
      jsonb_build_object('environment',p_env,'grace_days',p_days,'enrollment_enabled',p_enabled));
  return true;
end;
$$;

create function public.resolve_creator_billing_review(p_actor uuid,p_env text,p_id uuid,p_action text,p_expected_attempt uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare payment public.platform_payment_records%rowtype; sub public.creator_subscriptions%rowtype; owner_id uuid;
begin
  if not exists(select 1 from public.master_admins where user_id=p_actor) then return false; end if;
  select user_id into owner_id from public.platform_payment_records where id=p_id and environment=p_env;
  if owner_id is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('creator-billing:'||owner_id,0));
  select s.* into sub from public.creator_subscriptions s join public.platform_payment_records p on p.subscription_id=s.id
    where p.id=p_id and p.environment=p_env and s.environment=p_env for update of s;
  if not found then return false; end if;
  select * into payment from public.platform_payment_records where id=p_id for update;
  case p_action
    when 'honor_cycle' then
      if payment.status<>'paid' or payment.review_reason is null or payment.cycle_end is null then return false; end if;
      if payment.cycle_end>now() and exists(select 1 from public.creator_subscriptions s
        where s.user_id=sub.user_id and s.environment=p_env and s.id<>sub.id and (s.closed_at is null or s.ends_at>now()))
      then return false; end if;
      update public.platform_payment_records set review_reason=null,review_resolved_at=now() where id=p_id;
      update public.creator_subscriptions set ends_at=greatest(ends_at,payment.cycle_end),
        plan_id=case when payment.cycle_end>=coalesce(ends_at,'-infinity') then (payment.plan_snapshot->>'id')::uuid else plan_id end,
        plan_snapshot=case when payment.cycle_end>=coalesce(ends_at,'-infinity') then payment.plan_snapshot else plan_snapshot end,
        billing_issue=case when billing_issue='payment_after_cancel' then null else billing_issue end,updated_at=now()
        where id=sub.id;
      perform public.enqueue_creator_billing_email(sub.id,'paid:'||payment.asaas_payment_id,'renewed',
        jsonb_build_object('plan',payment.plan_snapshot->>'name','amount_cents',payment.amount_cents,
          'until',payment.cycle_end,'due_on',payment.cycle_on,'reason',sub.closing_reason));
    when 'release_recovery' then
      if p_expected_attempt is null or payment.card_attempt_id is distinct from p_expected_attempt
        or payment.card_attempt_at is null or payment.card_attempt_at>now()-interval '15 minutes'
        or payment.status not in ('overdue','failed') or sub.closed_at is not null or sub.closing_reason is not null
      then return false; end if;
      update public.platform_payment_records set card_attempt_id=null,card_attempt_at=null where id=p_id;
    else return false;
  end case;
  insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
    values(p_actor,'subscription_'||p_action,'creator_subscription',sub.id,jsonb_build_object('payment_id',p_id,'environment',p_env));
  return true;
end;
$$;

create function public.requeue_creator_billing_email(p_actor uuid,p_env text,p_notice bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare notice public.creator_billing_emails%rowtype;
begin
  if not exists(select 1 from public.master_admins where user_id=p_actor) then return false; end if;
  update public.creator_billing_emails e set state='pending',first_attempt_at=null,attempted_at=null,attempt_id=null
  from public.creator_subscriptions s where s.id=e.subscription_id and s.environment=p_env and e.id=p_notice
    and e.state in ('failed','review') and e.delivery_id is null and e.last_http_status in (400,401,403,422,429)
  returning e.* into notice;
  if not found then return false; end if;
  insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
    values(p_actor,'subscription_email_requeued','creator_subscription',notice.subscription_id,
      jsonb_build_object('notice_id',p_notice,'environment',p_env));
  return true;
end;
$$;

create function public.creator_billing_console(p_env text,p_search text,p_filter text,p_offset integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as (
    select s.id,u.email,s.status,s.ends_at,s.billing_issue,s.closing_reason,s.closed_at,s.provider_state,
      s.plan_snapshot->>'name' as plan,s.change_snapshot->>'name' as next_plan,s.change_on,s.change_synced,
      (select p.status from public.platform_payment_records p where p.subscription_id=s.id
        order by p.cycle_on desc nulls last,p.created_at desc limit 1) as latest_payment,
      (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'status',p.status,'amount',p.amount_cents,'cycle',p.cycle_on,
          'reason',p.review_reason,'recovery',p.card_attempt_at is not null and p.card_attempt_at<=now()-interval '15 minutes')
          order by p.cycle_on desc),'[]') from public.platform_payment_records p where p.subscription_id=s.id
          and (p.review_reason is not null or (p.card_attempt_id is not null and p.card_attempt_at<=now()-interval '15 minutes'))) as reviews,
      s.created_at
    from public.creator_subscriptions s join auth.users u on u.id=s.user_id
    where s.environment=p_env and strpos(lower(coalesce(u.email,'')),lower(coalesce(p_search,'')))>0
      and case p_filter
        when 'payment' then s.billing_issue in ('payment_after_cancel','duplicate_cycle','verify_cycle_amount','payment_reversed')
          or exists(select 1 from public.platform_payment_records p where p.subscription_id=s.id and p.review_reason is not null)
        when 'recovery' then exists(select 1 from public.platform_payment_records p where p.subscription_id=s.id
          and p.card_attempt_id is not null and p.card_attempt_at<=now()-interval '15 minutes')
        when 'email' then exists(select 1 from public.creator_billing_emails e where e.subscription_id=s.id and e.state in ('failed','review'))
        else true end
    order by s.created_at desc,s.id desc offset p_offset limit 21
  ), pilots as (
    select u.email,p.enabled from public.creator_billing_pilot p join auth.users u on u.id=p.user_id
      where strpos(lower(coalesce(u.email,'')),lower(coalesce(p_search,'')))>0
      order by u.email offset p_offset limit 21
  )
  select jsonb_build_object('settings',(select to_jsonb(c) from public.creator_billing_settings c where c.id),
    'subscriptions',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from page limit 20) x),
    'pilots',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from pilots limit 20) x),
    'has_more',(select count(*)>20 from page) or (p_filter='all' and (select count(*)>20 from pilots)),
    'late_events',(select count(*) from public.creator_billing_inbox where environment=p_env and processed_at is null
      and received_at<now()-interval '5 minutes'),
    'late_subscriptions',(select count(*) from public.creator_subscriptions where environment=p_env and closed_at is null
      and reconcile_after<now()-interval '5 minutes'));
$$;

revoke all on function public.request_creator_cancellation(uuid,uuid,text),
  public.creator_payment_cancel_review(timestamptz,timestamptz,date),public.claim_creator_billing_inbox(text,uuid),
  public.claim_creator_billing_email(text,uuid),
  public.apply_creator_billing_payment(uuid,text,text,text,text,text,integer,date,text,timestamptz,date),
  public.set_creator_billing_settings(uuid,text,integer,boolean),public.resolve_creator_billing_review(uuid,text,uuid,text,uuid),
  public.requeue_creator_billing_email(uuid,text,bigint),public.creator_billing_console(text,text,text,integer)
  from public,anon,authenticated;
grant execute on function public.request_creator_cancellation(uuid,uuid,text),
  public.creator_payment_cancel_review(timestamptz,timestamptz,date),public.claim_creator_billing_inbox(text,uuid),
  public.claim_creator_billing_email(text,uuid),
  public.apply_creator_billing_payment(uuid,text,text,text,text,text,integer,date,text,timestamptz,date),
  public.set_creator_billing_settings(uuid,text,integer,boolean),public.resolve_creator_billing_review(uuid,text,uuid,text,uuid),
  public.requeue_creator_billing_email(uuid,text,bigint),public.creator_billing_console(text,text,text,integer)
  to service_role;

commit;
