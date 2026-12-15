create table public.checkout_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id uuid not null,
  customer_id text not null check (customer_id ~ '^cus_[A-Za-z0-9]+$'),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  subtotal_cents integer not null check (subtotal_cents > 0),
  discount_cents integer not null check (discount_cents between 0 and subtotal_cents),
  shipping_cents integer not null check (shipping_cents >= 0),
  total_cents integer not null check (total_cents > 0 and total_cents = subtotal_cents - discount_cents + shipping_cents),
  payment_method text not null check (payment_method in ('PIX', 'CREDIT_CARD', 'BOLETO')),
  due_date date not null,
  state text not null default 'ready' check (state in ('ready', 'issuing', 'issued')),
  asaas_payment_id text unique check (asaas_payment_id ~ '^pay_[A-Za-z0-9]+(_[A-Za-z0-9]+)*$'),
  invoice_url text,
  created_at timestamptz not null default now(),
  unique (user_id, client_request_id),
  check ((asaas_payment_id is null) = (invoice_url is null)),
  check ((state = 'issued') = (asaas_payment_id is not null))
);

alter table public.checkout_orders enable row level security;
revoke all on table public.checkout_orders from public, anon, authenticated, service_role;
grant select, insert, update on table public.checkout_orders to service_role;
