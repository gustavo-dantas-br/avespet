create table public.asaas_customers (
  user_id uuid not null references auth.users(id) on delete cascade,
  environment text not null check (environment in ('sandbox', 'production')),
  document text not null check (document ~ '^([0-9]{11}|[A-Z0-9]{12}[0-9]{2})$'),
  asaas_customer_id text check (asaas_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  create_pending boolean not null default false,
  lock_token uuid,
  lock_expires_at timestamptz,
  synced_at timestamptz,
  primary key (user_id, environment),
  unique (environment, document),
  unique (environment, asaas_customer_id),
  check ((lock_token is null) = (lock_expires_at is null)),
  check (asaas_customer_id is null or not create_pending)
);

alter table public.asaas_customers enable row level security;
revoke all on table public.asaas_customers from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.asaas_customers to service_role;

create function public.claim_asaas_customer_sync(
  p_user_id uuid, p_environment text, p_document text, p_lock_token uuid
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  customer public.asaas_customers%rowtype;
begin
  insert into public.asaas_customers (user_id, environment, document)
  values (p_user_id, p_environment, p_document)
  on conflict (user_id, environment) do nothing;

  select * into strict customer
  from public.asaas_customers
  where user_id = p_user_id and environment = p_environment
  for update;

  if customer.lock_expires_at > now() then
    return jsonb_build_object('status', 'sync_in_progress');
  end if;

  if customer.document <> p_document then
    if customer.create_pending then
      return jsonb_build_object('status', 'reconciliation_pending');
    end if;
    if customer.asaas_customer_id is not null then
      return jsonb_build_object('status', 'document_locked');
    end if;
  end if;

  update public.asaas_customers
  set document = p_document, lock_token = p_lock_token,
      lock_expires_at = now() + interval '90 seconds'
  where user_id = p_user_id and environment = p_environment;

  return jsonb_build_object(
    'status', 'claimed', 'customerId', customer.asaas_customer_id,
    'createPending', customer.create_pending
  );
exception when unique_violation then
  return jsonb_build_object('status', 'customer_conflict');
end;
$$;

revoke all on function public.claim_asaas_customer_sync(uuid, text, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.claim_asaas_customer_sync(uuid, text, text, uuid) to service_role;
