begin;

create function public.resolve_creator_plan_access(p_user uuid) returns jsonb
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
  select s.plan_snapshot,s.ends_at,s.closing_reason,s.billing_issue,s.grace_days into paid
    from public.creator_subscriptions s join public.creator_billing_settings c on c.environment=s.environment
    where s.user_id=p_user and s.ends_at is not null order by s.ends_at desc limit 1;
  if found then
    access_until := paid.ends_at + case when paid.closing_reason is null and paid.billing_issue is distinct from 'payment_reversed'
      then make_interval(days=>paid.grace_days) else interval '0' end;
    if access_until>now() then terms := paid.plan_snapshot; end if;
  end if;
  if terms is null then select public.creator_plan_snapshot(p) into terms from public.platform_plans p where code='free'; end if;
  select * into override_row from public.creator_entitlement_overrides where user_id=p_user
    and (expires_at is null or expires_at>now());
  return jsonb_build_object('controlled',true,'plan',terms->>'name','access_until',access_until,
    'max_birds',case when override_row.unlimited_birds_override then null
      when override_row.max_birds_override is not null then override_row.max_birds_override else (terms->>'max_birds')::integer end,
    'features',coalesce(terms->'features','{}') || coalesce(override_row.feature_overrides,'{}'));
end;
$$;
revoke all on function public.resolve_creator_plan_access(uuid) from public,anon,authenticated;
grant execute on function public.resolve_creator_plan_access(uuid) to service_role;

create function public.my_creator_plan_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.resolve_creator_plan_access(auth.uid());
$$;
revoke all on function public.my_creator_plan_access() from public,anon;
grant execute on function public.my_creator_plan_access() to authenticated;

create or replace function public.guard_creator_module() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
  access jsonb;
begin
  owner := case when tg_op='DELETE' then old.user_id else new.user_id end;
  if auth.uid()=owner then
    access := public.resolve_creator_plan_access(owner);
    if (access->>'controlled')::boolean and not coalesce((access->'features'->>tg_argv[0])::boolean,false) then
      raise exception 'Seu plano atual permite consultar esses registros. Altere seu plano para fazer mudanças.' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_creator_module() from public,anon,authenticated;

do $$
declare entry record;
begin
  for entry in select * from (values ('perfil_criador','basic_profile'),('perfil_criador_privado','basic_profile'),
    ('anuncios','basic_ads'),('mutacoes','advanced_genetics'),('posturas','reproduction_management'),
    ('despesas','financial_management'),('avespet_ia_diario','avespet_ia')) as modules(table_name,feature)
  loop
    if to_regclass('public.'||entry.table_name) is not null then
      execute format('create trigger creator_module_access before insert or update or delete on public.%I
        for each row execute function public.guard_creator_module(%L)',entry.table_name,entry.feature);
    end if;
  end loop;
end;
$$;

create function public.guard_creator_birds() returns trigger
language plpgsql security definer set search_path = '' as $$
declare access jsonb;
  previous jsonb;
  bird_limit integer;
  owner uuid;
  field text;
begin
  owner := case when tg_op='DELETE' then old.user_id else new.user_id end;
  if auth.uid() is distinct from owner then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;
  access := public.resolve_creator_plan_access(owner);
  if not (access->>'controlled')::boolean then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;
  if not coalesce((access->'features'->>'basic_bird_management')::boolean,false) then
    raise exception 'Seu plano atual permite apenas consultar o plantel.' using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  if tg_op='UPDATE' then previous:=old.data;
  else select data into previous from public.aves where id=new.id and user_id=owner;
  end if;
  if previous is not null and not coalesce((access->'features'->>'after_sales')::boolean,false) then
    foreach field in array array['statusPosVenda','dataUltimoContato','obsPosVenda','clienteSatisfeito'] loop
      if coalesce(nullif(new.data->>field,''),case field when 'statusPosVenda' then 'Venda realizada'
        when 'clienteSatisfeito' then 'Pendente' else '' end)
        is distinct from coalesce(nullif(previous->>field,''),case field when 'statusPosVenda' then 'Venda realizada'
        when 'clienteSatisfeito' then 'Pendente' else '' end) then
        raise exception 'O seu plano atual permite apenas consultar o pós-venda.' using errcode='42501';
      end if;
    end loop;
  end if;
  bird_limit := (access->>'max_birds')::integer;
  if bird_limit is null or coalesce(nullif(new.data->>'status',''),'No plantel') not in ('No plantel','A venda','Reservada')
    or (previous is not null and coalesce(nullif(previous->>'status',''),'No plantel') in ('No plantel','A venda','Reservada')) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('creator-birds:'||owner,0));
  if (select count(*) from public.aves where user_id=owner and id<>new.id
    and coalesce(nullif(data->>'status',''),'No plantel') in ('No plantel','A venda','Reservada'))>=bird_limit then
    raise exception 'Você atingiu o limite de aves ativas do seu plano.' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_creator_birds() from public,anon,authenticated;
create trigger creator_birds_access before insert or update or delete on public.aves
  for each row execute function public.guard_creator_birds();

create function public.set_creator_billing_pilot(p_actor uuid,p_email text,p_enabled boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if not exists (select 1 from public.master_admins where user_id=p_actor) then return false; end if;
  select id into target from auth.users where lower(email)=lower(btrim(p_email));
  if target is null or exists (select 1 from public.master_admins where user_id=target) or
    exists (select 1 from public.admins where user_id=target) then return false; end if;
  insert into public.creator_billing_pilot(user_id,enabled) values(target,p_enabled)
    on conflict(user_id) do update set enabled=excluded.enabled;
  insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
    values(p_actor,'subscription_pilot_set','creator',target,jsonb_build_object('enabled',p_enabled));
  return true;
end;
$$;

create function public.creator_billing_overview(p_env text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings',(select to_jsonb(c) from public.creator_billing_settings c where c.id),
    'pilots',(select coalesce(jsonb_agg(x),'[]') from (
      select u.email,p.enabled from public.creator_billing_pilot p join auth.users u on u.id=p.user_id order by u.email limit 100
    ) x),
    'subscriptions',(select coalesce(jsonb_agg(x),'[]') from (
      select s.id,u.email,s.status,s.ends_at,s.billing_issue,s.closing_reason,s.closed_at,
        s.plan_snapshot->>'name' as plan,s.change_snapshot->>'name' as next_plan,s.change_on,s.change_synced,
        (select p.status from public.platform_payment_records p where p.subscription_id=s.id
          order by p.cycle_on desc nulls last,p.created_at desc limit 1) as latest_payment
      from public.creator_subscriptions s join auth.users u on u.id=s.user_id
      where s.environment=p_env order by s.created_at desc limit 100
    ) x)
  );
$$;
revoke all on function public.set_creator_billing_pilot(uuid,text,boolean), public.creator_billing_overview(text)
  from public,anon,authenticated;
grant execute on function public.set_creator_billing_pilot(uuid,text,boolean), public.creator_billing_overview(text) to service_role;

commit;
