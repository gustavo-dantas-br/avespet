begin;

create or replace function public.campaign_request_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pkg public.campaign_packages%rowtype;
begin
  new.catalog_price_cents := null;
  new.catalog_snapshot := null;
  select * into pkg from public.campaign_packages where code = new.pacote and is_published;
  if found then
    new.catalog_price_cents := pkg.price_cents;
    new.catalog_snapshot := jsonb_build_object('code', pkg.code, 'name', pkg.name,
      'duration_days', pkg.duration_days, 'radius_km', pkg.radius_km, 'price_cents', pkg.price_cents);
  elsif new.pacote = 'destaque' then
    raise exception 'Pacote indisponível.';
  end if;
  return new;
end;
$$;
revoke all on function public.campaign_request_snapshot() from public, anon, authenticated;
drop trigger if exists campaign_request_snapshot_before_insert on public.solicitacoes_campanhas_aves;
create trigger campaign_request_snapshot_before_insert before insert on public.solicitacoes_campanhas_aves
  for each row execute function public.campaign_request_snapshot();

create or replace function public.master_campaign_order_action(p_actor uuid, p_order uuid, p_action text, p_payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  operation public.campaign_order_operations%rowtype;
  pkg public.campaign_packages%rowtype;
  snapshot jsonb;
  price integer;
  next_status text;
  moment timestamptz := now();
begin
  if not exists (select 1 from public.master_admins where user_id = p_actor) then
    raise exception 'Acesso negado.';
  end if;
  select * into request from public.solicitacoes_campanhas_aves where id = p_order for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  select * into operation from public.campaign_order_operations where order_id = p_order for update;

  if p_action = 'quote' then
    if operation.order_id is not null or request.status not in ('solicitada', 'em_orcamento', 'aguardando_pagamento') then
      raise exception 'Orçamento já registrado ou pedido indisponível.';
    end if;
    select * into pkg from public.campaign_packages where code = request.pacote;
    if not found then raise exception 'Pacote indisponível.'; end if;
    price := (p_payload->>'contracted_cents')::integer;
    if price is null or price < 0 or price > 10000000 then raise exception 'Preço inválido.'; end if;
    if pkg.media_cents > price then raise exception 'Valor contratado inferior à verba Meta.'; end if;
    snapshot := jsonb_build_object('code', pkg.code, 'name', coalesce(request.catalog_snapshot->>'name', pkg.name),
      'price_cents', price, 'duration_days', coalesce((request.catalog_snapshot->>'duration_days')::integer, pkg.duration_days),
      'radius_km', coalesce((request.catalog_snapshot->>'radius_km')::integer, pkg.radius_km), 'media_cents', pkg.media_cents,
      'media_tax_bps', pkg.media_tax_bps, 'operating_cents', pkg.operating_cents, 'company_tax_bps', pkg.company_tax_bps,
      'snapshot_at', moment, 'source', 'catalog_at_quote');
    insert into public.campaign_order_operations(order_id, package_snapshot, contracted_cents) values (p_order, snapshot, price);
    next_status := 'aguardando_pagamento';
  elsif operation.order_id is null then
    raise exception 'Registre o orçamento primeiro.';
  elsif p_action = 'pay' and request.status = 'aguardando_pagamento' and operation.payment_confirmed_at is null then
    update public.campaign_order_operations set payment_confirmed_at = moment, updated_at = moment where order_id = p_order;
    next_status := 'paga';
  elsif p_action = 'start' and request.status = 'paga' and operation.payment_confirmed_at is not null and operation.started_at is null then
    update public.campaign_order_operations set started_at = moment, updated_at = moment where order_id = p_order;
    next_status := 'em_execucao';
  elsif p_action in ('metrics', 'finish') and request.status = 'em_execucao' and operation.started_at is not null then
    update public.campaign_order_operations set actual_media_cents = (p_payload->>'actual_media_cents')::integer,
      actual_reach = (p_payload->>'actual_reach')::integer, impressions = (p_payload->>'impressions')::integer,
      recovered = (p_payload->>'recovered')::boolean, notes = coalesce(p_payload->>'notes', ''), updated_at = moment,
      ended_at = case when p_action = 'finish' then moment else ended_at end where order_id = p_order;
    next_status := case when p_action = 'finish' then 'concluida' else request.status end;
  elsif p_action = 'cancel' and request.status = 'aguardando_pagamento' and operation.payment_confirmed_at is null then
    next_status := 'cancelada';
  else
    raise exception 'Transição não permitida.';
  end if;

  update public.solicitacoes_campanhas_aves set status = next_status, atualizado_em = moment,
    valor = case when p_action = 'quote' then price::numeric / 100 else valor end where id = p_order;
  insert into public.campaign_order_events(order_id, actor_id, event_type, details)
    values (p_order, p_actor, p_action, jsonb_build_object('from', request.status, 'to', next_status, 'payload', p_payload));
end;
$$;
revoke all on function public.master_campaign_order_action(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.master_campaign_order_action(uuid, uuid, text, jsonb) to service_role;

commit;
