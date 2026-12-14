begin;

alter table public.solicitacoes_campanhas_aves
  add column customer_user_id uuid references auth.users(id) on delete set null;
create index campaign_requests_customer_idx on public.solicitacoes_campanhas_aves (customer_user_id, created_at desc);

-- Buyers use the Commerce function, which only returns the fields needed for checkout.
revoke update on public.solicitacoes_campanhas_aves from authenticated;
grant update (status, valor, observacoes_admin, atualizado_em) on public.solicitacoes_campanhas_aves to authenticated;
grant select, update on public.solicitacoes_campanhas_aves to service_role;

create function public.set_campaign_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.customer_user_id := auth.uid();
  if new.customer_user_id is not null and new.anuncio_id is not null and not exists (
    select 1 from public.anuncios_aves_perdidas
    where id = new.anuncio_id and user_id = new.customer_user_id
  ) then
    raise exception 'Escolha um anúncio da sua conta.';
  end if;
  return new;
end;
$$;
revoke all on function public.set_campaign_customer() from public, anon, authenticated;
create trigger campaign_request_customer before insert on public.solicitacoes_campanhas_aves
  for each row execute function public.set_campaign_customer();

create table public.campaign_payments (
  order_id uuid primary key references public.campaign_order_operations(order_id),
  environment text not null check (environment in ('sandbox', 'production')),
  customer_id text not null check (customer_id ~ '^cus_[A-Za-z0-9]+$'),
  amount_cents integer not null check (amount_cents > 0),
  method text not null check (method in ('PIX', 'CREDIT_CARD', 'BOLETO')),
  due_date date not null,
  issuance text not null default 'ready' check (issuance in ('ready', 'issuing', 'issued')),
  financial_status text not null default 'pending'
    check (financial_status in ('pending', 'under_review', 'overdue', 'paid', 'canceled', 'refunded', 'disputed')),
  asaas_payment_id text check (asaas_payment_id ~ '^pay_[A-Za-z0-9]+(_[A-Za-z0-9]+)*$'),
  invoice_url text,
  updated_at timestamptz not null default now(),
  unique (environment, asaas_payment_id),
  check ((issuance = 'issued') = (asaas_payment_id is not null and invoice_url is not null))
);

create table public.campaign_payment_events (
  environment text not null,
  event_id text not null,
  order_id uuid not null references public.campaign_payments(order_id),
  event_type text not null,
  financial_status text not null,
  processed_at timestamptz not null default now(),
  primary key (environment, event_id)
);

alter table public.campaign_payments enable row level security;
alter table public.campaign_payment_events enable row level security;
revoke all on public.campaign_payments, public.campaign_payment_events from public, anon, authenticated, service_role;
grant select, insert, update on public.campaign_payments to service_role;
grant select, insert on public.campaign_payment_events to service_role;
alter table public.campaign_order_events alter column actor_id drop not null;

create function public.master_link_campaign_buyer(p_actor uuid, p_order uuid, p_anuncio uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare buyer uuid;
begin
  if not exists (select 1 from public.master_admins where user_id = p_actor) then raise exception 'Acesso negado.'; end if;
  select user_id into buyer from public.anuncios_aves_perdidas where id = p_anuncio and status = 'aprovado';
  if buyer is null then raise exception 'Selecione um anúncio aprovado com titular.'; end if;
  update public.solicitacoes_campanhas_aves o
    set anuncio_id = p_anuncio, customer_user_id = buyer, atualizado_em = now()
    where id = p_order and status in ('solicitada', 'em_orcamento', 'aguardando_pagamento')
      and (anuncio_id is null or anuncio_id = p_anuncio)
      and (customer_user_id is null or customer_user_id = buyer)
      and not exists (select 1 from public.campaign_payments p where p.order_id = o.id);
  if not found then raise exception 'Pedido indisponível para vincular.'; end if;
  insert into public.master_audit_log(actor_user_id, action, resource_type, resource_id, metadata)
    values (p_actor, 'campaign_buyer_linked', 'campaign_order', p_order::text, jsonb_build_object('anuncio_id', p_anuncio));
end;
$$;

create function public.prepare_campaign_payment(p_order uuid, p_user uuid, p_environment text,
  p_method text, p_amount integer, p_due date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  payment public.campaign_payments%rowtype;
  quote public.campaign_order_operations%rowtype;
  customer text;
begin
  select * into request from public.solicitacoes_campanhas_aves where id = p_order and customer_user_id = p_user for update;
  if not found then return jsonb_build_object('code', 'not_found'); end if;

  select * into payment from public.campaign_payments where order_id = p_order;
  if found then
    if payment.environment <> p_environment then return jsonb_build_object('code', 'not_payable'); end if;
    if payment.amount_cents <> p_amount or payment.method <> p_method then return jsonb_build_object('code', 'payment_locked'); end if;
    return to_jsonb(payment);
  end if;

  select * into quote from public.campaign_order_operations where order_id = p_order;
  if request.status <> 'aguardando_pagamento' or quote.order_id is null or quote.contracted_cents <= 0
    or not exists (select 1 from public.anuncios_aves_perdidas where id = request.anuncio_id and user_id = p_user and status = 'aprovado') then
    return jsonb_build_object('code', 'not_payable');
  end if;
  if p_amount <> quote.contracted_cents then return jsonb_build_object('code', 'total_changed'); end if;

  select asaas_customer_id into customer from public.asaas_customers where user_id = p_user and environment = p_environment;
  if customer is null then return jsonb_build_object('code', 'customer_required'); end if;
  insert into public.campaign_payments(order_id, environment, customer_id, amount_cents, method, due_date)
    values (p_order, p_environment, customer, quote.contracted_cents, p_method, p_due) returning * into payment;
  return to_jsonb(payment);
end;
$$;

create function public.claim_campaign_payment(p_order uuid, p_user uuid, p_environment text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
begin
  select * into request from public.solicitacoes_campanhas_aves where id = p_order and customer_user_id = p_user for update;
  if not found or request.status <> 'aguardando_pagamento' then return false; end if;
  perform 1 from public.anuncios_aves_perdidas where id = request.anuncio_id and user_id = p_user and status = 'aprovado' for share;
  if not found then return false; end if;
  update public.campaign_payments set issuance = 'issuing', updated_at = now()
    where order_id = p_order and environment = p_environment and issuance = 'ready';
  return found;
end;
$$;

create function public.guard_online_campaign_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare payment public.campaign_payments%rowtype;
begin
  if old.status = new.status then return new; end if;
  select * into payment from public.campaign_payments where order_id = old.id;
  if not found then return new; end if;
  if new.status = 'paga' and payment.financial_status <> 'paid' then
    if payment.issuance <> 'ready' then raise exception 'Aguarde a confirmação do Asaas.'; end if;
  end if;
  if new.status = 'cancelada' and payment.issuance <> 'ready' and payment.financial_status <> 'canceled' then
    raise exception 'Cancele a cobrança do Asaas antes de cancelar a campanha.';
  end if;
  if new.status = 'em_execucao' and payment.issuance <> 'ready' and (
      payment.financial_status <> 'paid' or not exists (
        select 1 from public.anuncios_aves_perdidas where id = new.anuncio_id and status = 'aprovado'
      )
  ) then raise exception 'Confirme a situação do pagamento e do anúncio antes de iniciar.'; end if;
  return new;
end;
$$;
revoke all on function public.guard_online_campaign_payment() from public, anon, authenticated;
create trigger guard_online_campaign_payment before update of status on public.solicitacoes_campanhas_aves
  for each row execute function public.guard_online_campaign_payment();

create function public.apply_campaign_payment_event(p_order uuid, p_environment text, p_event_id text,
  p_event_type text, p_provider_id text, p_invoice_url text, p_status text)
returns void language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
  payment public.campaign_payments%rowtype;
begin
  select * into strict request from public.solicitacoes_campanhas_aves where id = p_order for update;
  select * into strict payment from public.campaign_payments where order_id = p_order and environment = p_environment for update;
  if payment.issuance = 'ready' or (payment.asaas_payment_id is not null and payment.asaas_payment_id <> p_provider_id) then
    raise exception 'Cobrança incompatível com o pedido.';
  end if;
  insert into public.campaign_payment_events(environment, event_id, order_id, event_type, financial_status)
    values (p_environment, p_event_id, p_order, p_event_type, p_status) on conflict do nothing;
  if not found then return; end if;

  if payment.financial_status = 'refunded'
    or (payment.financial_status = 'paid' and p_status in ('pending', 'under_review', 'overdue'))
    or (payment.financial_status = 'overdue' and p_status in ('pending', 'under_review'))
    or (payment.financial_status in ('canceled', 'disputed') and p_status in ('pending', 'under_review', 'overdue', 'paid')) then return; end if;

  update public.campaign_payments set issuance = 'issued', asaas_payment_id = p_provider_id,
    invoice_url = p_invoice_url, financial_status = p_status, updated_at = now() where order_id = p_order;

  if p_status = 'paid' and request.status = 'aguardando_pagamento' then
    update public.campaign_order_operations set payment_confirmed_at = now(), updated_at = now()
      where order_id = p_order and payment_confirmed_at is null;
    update public.solicitacoes_campanhas_aves set status = 'paga', atualizado_em = now() where id = p_order;
    insert into public.campaign_order_events (order_id, event_type, details)
      values (p_order, 'asaas_payment_confirmed', jsonb_build_object('from', request.status, 'to', 'paga', 'source', 'asaas'));
  end if;
end;
$$;

revoke all on function public.master_link_campaign_buyer(uuid, uuid, uuid),
  public.prepare_campaign_payment(uuid, uuid, text, text, integer, date),
  public.claim_campaign_payment(uuid, uuid, text),
  public.apply_campaign_payment_event(uuid, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.master_link_campaign_buyer(uuid, uuid, uuid),
  public.prepare_campaign_payment(uuid, uuid, text, text, integer, date),
  public.claim_campaign_payment(uuid, uuid, text),
  public.apply_campaign_payment_event(uuid, text, text, text, text, text, text) to service_role;

commit;
