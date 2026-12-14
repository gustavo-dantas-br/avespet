begin;

alter table public.solicitacoes_campanhas_aves add column direct_checkout boolean not null default false;
create unique index campaign_direct_active_ad on public.solicitacoes_campanhas_aves(anuncio_id)
  where direct_checkout and status in ('aguardando_pagamento','paga','em_execucao');

alter table public.campaign_order_operations
  add column scheduled_end_at timestamptz,
  add column review_note text,
  add column review_reply text,
  add column refund_state text check (refund_state in ('requested','failed','confirmed')),
  add column refund_url text;
create index campaign_scheduled_end on public.campaign_order_operations(scheduled_end_at)
  where scheduled_end_at is not null and ended_at is null;

create or replace function public.set_campaign_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.customer_user_id := auth.uid();
  new.direct_checkout := false;
  if new.customer_user_id is not null and new.anuncio_id is not null and not exists (
    select 1 from public.anuncios_aves_perdidas where id = new.anuncio_id and user_id = new.customer_user_id
  ) then raise exception 'Escolha um anúncio da sua conta.'; end if;
  return new;
end;
$$;

create function public.open_campaign_checkout(p_user uuid, p_ad uuid, p_package text, p_price integer, p_contact jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ad public.anuncios_aves_perdidas%rowtype;
  pkg public.campaign_packages%rowtype;
  existing public.solicitacoes_campanhas_aves%rowtype;
  order_id uuid;
  buyer_email text;
begin
  select * into ad from public.anuncios_aves_perdidas where id = p_ad and user_id = p_user
    and status in ('pendente','aprovado') for no key update;
  if not found then return jsonb_build_object('code','invalid_ad'); end if;
  select email into buyer_email from auth.users where id = p_user and email_confirmed_at is not null;
  if nullif(buyer_email,'') is null then return jsonb_build_object('code','email_unverified'); end if;
  select * into existing from public.solicitacoes_campanhas_aves
    where anuncio_id = p_ad and direct_checkout and status in ('aguardando_pagamento','paga','em_execucao');
  if found then
    if existing.customer_user_id is distinct from p_user then return jsonb_build_object('code','invalid_ad'); end if;
    if existing.pacote <> p_package then
      return jsonb_build_object('code','existing_order','orderId',existing.id);
    end if;
    return jsonb_build_object('orderId',existing.id);
  end if;

  select * into pkg from public.campaign_packages where code = p_package and is_published for share;
  if not found or pkg.price_cents <= 0 or pkg.media_cents > pkg.price_cents or pkg.duration_days <= 0 then
    return jsonb_build_object('code','package_unavailable');
  end if;
  if p_price is distinct from pkg.price_cents then return jsonb_build_object('code','total_changed'); end if;

  insert into public.solicitacoes_campanhas_aves
    (anuncio_id,pacote,nome_contato,whatsapp,email,cidade,uf,area_alvo,descricao_ave,status)
    values (p_ad,pkg.code,p_contact->>'nome',p_contact->>'whatsapp',buyer_email,p_contact->>'cidade',
      p_contact->>'uf',p_contact->>'areaAlvo',coalesce(p_contact->>'descricaoAve',''),'solicitada')
    returning id into order_id;
  insert into public.campaign_order_operations(order_id,package_snapshot,contracted_cents)
    values (order_id,jsonb_build_object('code',pkg.code,'name',pkg.name,'price_cents',pkg.price_cents,
      'duration_days',pkg.duration_days,'radius_km',pkg.radius_km,'media_cents',pkg.media_cents,
      'media_tax_bps',pkg.media_tax_bps,'operating_cents',pkg.operating_cents,'company_tax_bps',pkg.company_tax_bps,
      'snapshot_at',now(),'source','catalog_at_checkout'),pkg.price_cents);
  update public.solicitacoes_campanhas_aves set customer_user_id = p_user, direct_checkout = true,
    status = 'aguardando_pagamento', valor = pkg.price_cents::numeric / 100, atualizado_em = now() where id = order_id;
  return jsonb_build_object('orderId',order_id);
end;
$$;

create or replace function public.prepare_campaign_payment(p_order uuid, p_user uuid, p_environment text,
  p_method text, p_amount integer, p_due date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  payment public.campaign_payments%rowtype;
  quote public.campaign_order_operations%rowtype;
  customer text;
begin
  select * into request from public.solicitacoes_campanhas_aves where id = p_order and customer_user_id = p_user for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  select * into payment from public.campaign_payments where order_id = p_order;
  if found then
    if payment.environment <> p_environment then return jsonb_build_object('code','not_payable'); end if;
    if payment.amount_cents <> p_amount or payment.method <> p_method then return jsonb_build_object('code','payment_locked'); end if;
    return to_jsonb(payment);
  end if;
  select * into quote from public.campaign_order_operations where order_id = p_order;
  if request.status <> 'aguardando_pagamento' or quote.order_id is null or quote.contracted_cents <= 0 or not exists (
    select 1 from public.anuncios_aves_perdidas where id = request.anuncio_id and user_id = p_user
      and (status = 'aprovado' or (request.direct_checkout and status = 'pendente'))
  ) then return jsonb_build_object('code','not_payable'); end if;
  if p_amount <> quote.contracted_cents then return jsonb_build_object('code','total_changed'); end if;
  select asaas_customer_id into customer from public.asaas_customers where user_id = p_user and environment = p_environment;
  if customer is null then return jsonb_build_object('code','customer_required'); end if;
  insert into public.campaign_payments(order_id,environment,customer_id,amount_cents,method,due_date)
    values (p_order,p_environment,customer,quote.contracted_cents,p_method,p_due) returning * into payment;
  return to_jsonb(payment);
end;
$$;

create or replace function public.claim_campaign_payment(p_order uuid, p_user uuid, p_environment text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
begin
  select * into request from public.solicitacoes_campanhas_aves where id = p_order and customer_user_id = p_user for update;
  if not found or request.status <> 'aguardando_pagamento' then return false; end if;
  perform 1 from public.anuncios_aves_perdidas where id = request.anuncio_id and user_id = p_user
    and (status = 'aprovado' or (request.direct_checkout and status = 'pendente')) for share;
  if not found then return false; end if;
  update public.campaign_payments set issuance = 'issuing', updated_at = now()
    where order_id = p_order and environment = p_environment and issuance = 'ready';
  return found;
end;
$$;

create or replace function public.guard_online_campaign_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare payment public.campaign_payments%rowtype;
begin
  if old.status = new.status then return new; end if;
  select * into payment from public.campaign_payments where order_id = old.id;
  if new.status = 'paga' and ((new.direct_checkout and payment.financial_status is distinct from 'paid')
    or (payment.issuance <> 'ready' and payment.financial_status <> 'paid')) then
    raise exception 'Aguarde a confirmação do Asaas.';
  end if;
  if new.status = 'cancelada' and payment.issuance <> 'ready' and payment.financial_status not in ('canceled','refunded') then
    raise exception 'Cancele a cobrança do Asaas antes de cancelar a campanha.';
  end if;
  if new.status = 'em_execucao' and (new.direct_checkout or payment.issuance <> 'ready') and (
    payment.financial_status is distinct from 'paid' or not exists (
      select 1 from public.anuncios_aves_perdidas where id = new.anuncio_id and status = 'aprovado'
    ) or exists (select 1 from public.campaign_order_operations where order_id = old.id and refund_state = 'requested')
  ) then raise exception 'Confirme a situação do pagamento e do anúncio antes de iniciar.'; end if;
  return new;
end;
$$;

alter function public.master_campaign_order_action(uuid, uuid, text, jsonb) rename to legacy_campaign_order_action;
create function public.master_campaign_order_action(p_actor uuid, p_order uuid, p_action text, p_payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  op public.campaign_order_operations%rowtype;
  note text := btrim(p_payload->>'note');
  moment timestamptz := now();
begin
  if not exists (select 1 from public.master_admins where user_id = p_actor) then raise exception 'Acesso negado.'; end if;
  select * into request from public.solicitacoes_campanhas_aves where id = p_order for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if not request.direct_checkout then
    perform public.legacy_campaign_order_action(p_actor,p_order,p_action,p_payload);
    return;
  end if;
  select * into strict op from public.campaign_order_operations where order_id = p_order for update;
  if p_action = 'start' and request.status = 'paga' and op.refund_state is distinct from 'requested' then
    if op.review_note is not null and op.review_reply is null then raise exception 'Aguarde a resposta do criador.'; end if;
    update public.anuncios_aves_perdidas set status = 'aprovado'
      where id = request.anuncio_id and user_id = request.customer_user_id and status in ('pendente','aprovado');
    if not found then raise exception 'Revise a situação do anúncio antes de iniciar.'; end if;
    update public.campaign_order_operations set
      scheduled_end_at = moment + make_interval(hours => (package_snapshot->>'duration_days')::integer * 24),
      review_note = null, updated_at = moment where order_id = p_order;
    perform public.legacy_campaign_order_action(p_actor,p_order,p_action,p_payload);
  elsif p_action = 'request_changes' and request.status = 'paga' and op.refund_state is distinct from 'requested'
    and exists (select 1 from public.campaign_payments where order_id = p_order and financial_status = 'paid') then
    if note is null or char_length(note) not between 5 and 1000 then raise exception 'Informe os ajustes necessários.'; end if;
    update public.campaign_order_operations set review_note = note, review_reply = null, updated_at = moment where order_id = p_order;
    insert into public.campaign_order_events(order_id,actor_id,event_type,details)
      values (p_order,p_actor,'campaign_changes_requested',jsonb_build_object('note',note));
  elsif (p_action = 'metrics' and request.status = 'em_execucao') or p_action = 'cancel' then
    perform public.legacy_campaign_order_action(p_actor,p_order,p_action,p_payload);
  else
    raise exception 'Operação indisponível neste pedido.';
  end if;
end;
$$;

create function public.reply_campaign_review(p_user uuid, p_order uuid, p_note text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_note is null or char_length(btrim(p_note)) not between 5 and 1000 then return false; end if;
  perform 1 from public.solicitacoes_campanhas_aves where id = p_order and direct_checkout
    and customer_user_id = p_user and status = 'paga' for update;
  if not found then return false; end if;
  update public.campaign_order_operations set review_reply = btrim(p_note), updated_at = now()
    where order_id = p_order and review_note is not null and review_reply is null and refund_state is distinct from 'requested';
  if not found then return false; end if;
  insert into public.campaign_order_events(order_id,actor_id,event_type,details)
    values (p_order,p_user,'campaign_changes_submitted',jsonb_build_object('note',btrim(p_note)));
  return true;
end;
$$;

create function public.begin_campaign_refund(p_actor uuid, p_order uuid, p_environment text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  payment public.campaign_payments%rowtype;
  op public.campaign_order_operations%rowtype;
begin
  if not exists (select 1 from public.master_admins where user_id = p_actor) then raise exception 'Acesso negado.'; end if;
  select * into request from public.solicitacoes_campanhas_aves where id = p_order for update;
  if not found or not request.direct_checkout or request.status <> 'paga' then return null; end if;
  select * into op from public.campaign_order_operations where order_id = p_order for update;
  select * into payment from public.campaign_payments where order_id = p_order and environment = p_environment for update;
  if payment.issuance is distinct from 'issued' or payment.financial_status not in ('paid','disputed') then return null; end if;
  if op.refund_state = 'requested' then return to_jsonb(payment) || jsonb_build_object('submit',false); end if;
  if payment.financial_status <> 'paid' then return null; end if;
  update public.campaign_order_operations set refund_state = 'requested', refund_url = null, updated_at = now() where order_id = p_order;
  insert into public.campaign_order_events(order_id,actor_id,event_type,details)
    values (p_order,p_actor,'campaign_refund_requested','{}');
  return to_jsonb(payment) || jsonb_build_object('submit',true);
end;
$$;

create function public.complete_campaign_refund() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.financial_status = 'refunded' and old.financial_status <> 'refunded' and exists (
    select 1 from public.solicitacoes_campanhas_aves where id = new.order_id and direct_checkout and status = 'paga'
  ) then
    update public.campaign_order_operations set refund_state = 'confirmed', refund_url = null, updated_at = now() where order_id = new.order_id;
    update public.solicitacoes_campanhas_aves set status = 'cancelada', atualizado_em = now() where id = new.order_id;
    insert into public.campaign_order_events(order_id,event_type,details) values (new.order_id,'campaign_refunded','{}');
  end if;
  return new;
end;
$$;
revoke all on function public.complete_campaign_refund() from public, anon, authenticated;
create trigger complete_campaign_refund after update of financial_status on public.campaign_payments
  for each row execute function public.complete_campaign_refund();

create function public.close_due_campaigns()
returns integer language plpgsql security invoker set search_path = '' as $$
declare due record;
  closed integer := 0;
begin
  for due in
    select s.id, o.scheduled_end_at from public.solicitacoes_campanhas_aves s
    join public.campaign_order_operations o on o.order_id = s.id
    where s.direct_checkout and s.status = 'em_execucao' and o.ended_at is null and o.scheduled_end_at <= now()
    order by o.scheduled_end_at limit 100 for update of s skip locked
  loop
    update public.campaign_order_operations set ended_at = due.scheduled_end_at, updated_at = now() where order_id = due.id;
    update public.solicitacoes_campanhas_aves set status = 'concluida', atualizado_em = now() where id = due.id;
    insert into public.campaign_order_events(order_id,event_type,details)
      values (due.id,'campaign_period_ended',jsonb_build_object('from','em_execucao','to','concluida'));
    closed := closed + 1;
  end loop;
  return closed;
end;
$$;

revoke all on function public.open_campaign_checkout(uuid,uuid,text,integer,jsonb),
  public.master_campaign_order_action(uuid,uuid,text,jsonb), public.reply_campaign_review(uuid,uuid,text),
  public.begin_campaign_refund(uuid,uuid,text), public.close_due_campaigns() from public, anon, authenticated;
grant execute on function public.open_campaign_checkout(uuid,uuid,text,integer,jsonb),
  public.master_campaign_order_action(uuid,uuid,text,jsonb), public.reply_campaign_review(uuid,uuid,text),
  public.begin_campaign_refund(uuid,uuid,text), public.close_due_campaigns() to service_role;
grant update (customer_user_id, direct_checkout) on public.solicitacoes_campanhas_aves to service_role;

commit;
