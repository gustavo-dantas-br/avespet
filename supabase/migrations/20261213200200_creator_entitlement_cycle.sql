begin;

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

  select p.plan_snapshot,p.cycle_end,s.closing_reason,s.billing_issue,s.grace_days into paid
    from public.platform_payment_records p join public.creator_subscriptions s on s.id=p.subscription_id
    join public.creator_billing_settings c on c.environment=p.environment
    where p.user_id=p_user and p.status='paid' and p.cycle_on<=(now() at time zone 'America/Sao_Paulo')::date
      and p.cycle_end<=s.ends_at and p.plan_snapshot is not null
    order by p.cycle_on desc,p.paid_at desc limit 1;
  if found then
    access_until := paid.cycle_end + case when paid.closing_reason is null and paid.billing_issue is distinct from 'payment_reversed'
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

commit;
