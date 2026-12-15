begin;
do $test$
declare
  creator uuid := gen_random_uuid();
  master uuid := gen_random_uuid();
  sub uuid;
  other_sub uuid;
  payment uuid;
  attempt uuid := gen_random_uuid();
  previous_plan jsonb;
  next_plan jsonb;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  last_cycle date := (today-interval '1 month')::date;
  older_cycle date := (today-interval '2 months')::date;
  future_cycle date := (today+interval '1 month')::date;
  request_at timestamptz;
  access jsonb;
  result text;
begin
  insert into auth.users(id,email,email_confirmed_at)
    values(creator,'billing-test-'||creator||'@example.test',now()),(master,'billing-test-'||master||'@example.test',now());
  insert into public.master_admins(user_id) values(master);
  update public.creator_billing_settings set environment='sandbox' where id;
  insert into public.creator_billing_pilot(user_id) values(creator);
  insert into public.platform_plans(code,name,is_active,price_cents,max_birds,features)
    values('ci_standard','Teste Essencial',true,1990,25,'{"financial_management":true}'),
      ('ci_next','Teste Profissional',true,2990,50,'{"reproduction_management":true}');
  select public.creator_plan_snapshot(p) into strict previous_plan from public.platform_plans p where p.code='ci_standard';
  select public.creator_plan_snapshot(p) into strict next_plan from public.platform_plans p where p.code='ci_next';
  insert into public.creator_subscriptions(user_id,plan_id,status,environment,asaas_customer_id,asaas_subscription_id,plan_snapshot,first_due_on)
    values(creator,(previous_plan->>'id')::uuid,'pending','sandbox','cus_ci','sub_ci',previous_plan,older_cycle)
    returning id into sub;
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_first','pay_ci_first','cus_ci','sub_ci',1990,older_cycle,'paid',null,older_cycle);
  if result<>'processed' then raise exception 'First payment: %',result; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_first','pay_ci_first','cus_ci','sub_ci',1990,older_cycle,'paid',null,older_cycle);
  if result<>'duplicate' then raise exception 'Webhook duplicate: %',result; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox',null,'pay_ci_first','cus_ci','sub_ci',1990,older_cycle,'overdue',null,null);
  if result<>'stale' then raise exception 'Stale webhook: %',result; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox',null,'pay_ci_first','cus_ci','sub_ci',1990,older_cycle,'paid',null,older_cycle);
  if result<>'unchanged' or (select count(*) from public.creator_billing_events where subscription_id=sub)<>1 then
    raise exception 'Repeated reconciliation changed the event history: %',result; end if;

  update public.creator_subscriptions set change_on=last_cycle,change_snapshot=next_plan,change_synced=true where id=sub;
  if not public.request_creator_cancellation(creator,sub,'sandbox') then raise exception 'Cancellation request did not save'; end if;
  select cancel_requested_at into request_at from public.creator_subscriptions where id=sub;
  perform public.request_creator_cancellation(creator,sub,'sandbox');
  if (select cancel_requested_at from public.creator_subscriptions where id=sub)<>request_at then
    raise exception 'Duplicate cancellation changed the cutoff'; end if;
  perform public.close_creator_subscription(sub,'sandbox','user');
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_paid_before','pay_ci_before','cus_ci','sub_ci',
    2990,last_cycle,'paid',request_at-interval '1 second',null);
  if result<>'processed' or not exists(select 1 from public.creator_subscriptions where id=sub and closed_at is not null
      and ends_at>(request_at-interval '1 month') and plan_snapshot=next_plan) then
    raise exception 'Late confirmation of a payment before cancellation: %',result; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_paid_after','pay_ci_after','cus_ci','sub_ci',
    2990,today,'paid',request_at+interval '1 second',null);
  if result<>'review' or not exists(select 1 from public.platform_payment_records
    where subscription_id=sub and asaas_payment_id='pay_ci_after' and review_reason='after_cancel') then
    raise exception 'Payment after cancellation should be in review'; end if;
  if exists(select 1 from public.creator_billing_emails where subscription_id=sub and dedupe_key='paid:pay_ci_after') then
    raise exception 'A renewal under review cannot send a confirmation'; end if;
  if public.creator_payment_cancel_review(request_at,null,today) <> 'cancel_order_unknown' then
    raise exception 'Same-day date-only payment must be reviewed'; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_refund','pay_ci_after','cus_ci','sub_ci',2990,today,'refunded',null,null);
  if result<>'processed' or not exists(select 1 from public.platform_payment_records
    where asaas_payment_id='pay_ci_after' and status='refunded' and review_reason is null) then raise exception 'Refund did not resolve review'; end if;
  result:=public.apply_creator_billing_payment(sub,'sandbox','ci_uncertain','pay_ci_uncertain','cus_ci','sub_ci',2990,today,'paid',null,today);
  if result<>'review' then raise exception 'Unknown ordering: %',result; end if;
  select id into strict payment from public.platform_payment_records where asaas_payment_id='pay_ci_uncertain';
  if public.resolve_creator_billing_review(creator,'sandbox',payment,'honor_cycle',null) then raise exception 'Creator can review'; end if;

  insert into public.creator_subscriptions(user_id,plan_id,status,environment,asaas_customer_id,asaas_subscription_id,plan_snapshot,first_due_on)
    values(creator,(previous_plan->>'id')::uuid,'pending','sandbox','cus_ci','sub_ci_recovery',previous_plan,today)
    returning id into other_sub;
  perform public.apply_creator_billing_payment(other_sub,'sandbox','ci_due','pay_ci_recovery','cus_ci','sub_ci_recovery',1990,today,'overdue',null,null);
  select id into strict payment from public.platform_payment_records where asaas_payment_id='pay_ci_recovery';
  if not public.claim_creator_recovery(creator,other_sub,payment,attempt) then raise exception 'Recovery not claimed'; end if;
  if public.claim_creator_recovery(creator,other_sub,payment,gen_random_uuid()) then raise exception 'Duplicate charge attempt accepted'; end if;
  perform public.apply_creator_billing_payment(other_sub,'sandbox',null,'pay_ci_recovery','cus_ci','sub_ci_recovery',1990,today,'overdue',null,null);
  if (select card_attempt_id from public.platform_payment_records where id=payment)<>attempt then
    raise exception 'Overdue observation did not preserve the uncertain attempt'; end if;
  if public.resolve_creator_billing_review(master,'sandbox',payment,'release_recovery',attempt) then
    raise exception 'A fresh attempt cannot be released'; end if;
  update public.platform_payment_records set card_attempt_at=now()-interval '16 minutes' where id=payment;
  if not public.resolve_creator_billing_review(master,'sandbox',payment,'release_recovery',attempt) then
    raise exception 'Master could not release a reconciled overdue attempt'; end if;
  if not public.claim_creator_recovery(creator,other_sub,payment,gen_random_uuid()) then
    raise exception 'A verified uncaptured charge could not be retried'; end if;
  perform public.apply_creator_billing_payment(other_sub,'sandbox','ci_recovered','pay_ci_recovery','cus_ci','sub_ci_recovery',1990,today,'paid',now(),today);
  if exists(select 1 from public.platform_payment_records where id=payment and card_attempt_id is not null) then
    raise exception 'Confirmed recovery did not clear the attempt'; end if;
  access:=public.resolve_creator_plan_access(creator);
  if access->>'plan' <> 'Teste Essencial' then raise exception 'Recovery did not provide the new paid cycle: %',access; end if;
  update public.creator_subscriptions set provider_state='inactive' where id=other_sub;
  if public.resolve_creator_plan_access(creator)->>'access_until' <> (select ends_at from public.creator_subscriptions where id=other_sub)::text
    and (public.resolve_creator_plan_access(creator)->>'access_until')::timestamptz <>
      (select ends_at from public.creator_subscriptions where id=other_sub)
  then raise exception 'Inactive recurrence should preserve only the paid period'; end if;

  if public.set_creator_billing_settings(creator,'sandbox',10,true) then raise exception 'Creator can alter billing settings'; end if;
  if not public.set_creator_billing_settings(master,'sandbox',10,true) then raise exception 'Master settings update failed'; end if;
  if not exists(select from public.master_audit_log where actor_user_id=master and action='subscription_settings_updated') then
    raise exception 'There is no audit record for the settings change'; end if;
  if public.resolve_creator_billing_review(master,'sandbox',
    (select id from public.platform_payment_records where asaas_payment_id='pay_ci_uncertain'),'honor_cycle',null) then
    raise exception 'Master cannot overlap an existing paid subscription'; end if;
  update public.creator_subscriptions set change_on=future_cycle,change_snapshot=next_plan,change_synced=true where id=other_sub;
  result:=public.apply_creator_billing_payment(other_sub,'sandbox','ci_future','pay_ci_future','cus_ci','sub_ci_recovery',2990,future_cycle,'paid',now(),today);
  if result<>'processed' then raise exception 'Early renewal failed: %',result; end if;
  if public.resolve_creator_plan_access(creator)->>'plan' <> 'Teste Essencial' then
    raise exception 'Early renewal changed the current plan before the next cycle'; end if;
  insert into public.creator_billing_inbox(environment,event_id,event_type,subscription_ref)
    values('sandbox','ci_queue','SUBSCRIPTION_INACTIVATED','sub_ci_recovery');
  if not exists(select from public.claim_creator_billing_inbox('sandbox',attempt) where event_id='ci_queue') then
    raise exception 'Inbox event was not claimed'; end if;
  if exists(select from public.claim_creator_billing_inbox('sandbox',gen_random_uuid()) where event_id='ci_queue') then
    raise exception 'Inbox lease did not exclude duplicate processing'; end if;
end;
$test$;
rollback;
