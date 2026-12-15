begin;

create table public.campaign_emails (
  order_id uuid not null references public.campaign_order_operations(order_id),
  kind text not null check (kind in ('payment_confirmed', 'publications_approved')),
  recipient text not null,
  campaign_name text not null,
  amount_cents integer not null check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'sending', 'failed', 'uncertain', 'sent', 'preview')),
  attempt_id uuid,
  first_attempt_at timestamptz,
  attempted_at timestamptz,
  sent_at timestamptz,
  provider_id text,
  error_code text,
  created_at timestamptz not null default now(),
  primary key (order_id, kind)
);

alter table public.campaign_emails enable row level security;
revoke all on public.campaign_emails from public, anon, authenticated, service_role;
grant select, update on public.campaign_emails to service_role;

create function public.enqueue_campaign_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare template text;
begin
  if old.status = 'aguardando_pagamento' and new.status = 'paga' then
    template := 'payment_confirmed';
  elsif old.status = 'paga' and new.status = 'em_execucao' then
    template := 'publications_approved';
  else
    return new;
  end if;

  insert into public.campaign_emails(order_id, kind, recipient, campaign_name, amount_cents)
    select new.id, template, u.email, coalesce(o.package_snapshot->>'name', 'Campanha de divulgação'), o.contracted_cents
    from auth.users u join public.campaign_order_operations o on o.order_id = new.id
    where u.id = new.customer_user_id and u.email is not null and u.email <> ''
      and u.email_confirmed_at is not null and o.payment_confirmed_at is not null
      and (template = 'payment_confirmed' or o.started_at is not null)
    on conflict (order_id, kind) do nothing;
  return new;
end;
$$;
revoke all on function public.enqueue_campaign_email() from public, anon, authenticated;
create trigger enqueue_campaign_email after update of status on public.solicitacoes_campanhas_aves
  for each row execute function public.enqueue_campaign_email();

create function public.claim_campaign_email(p_order uuid, p_kind text, p_attempt uuid)
returns setof public.campaign_emails language sql security invoker set search_path = '' as $$
  update public.campaign_emails e
  set status = 'sending', attempt_id = p_attempt, attempted_at = now(),
      first_attempt_at = coalesce(first_attempt_at, now()), error_code = null
  where e.order_id = p_order and e.kind = p_kind
    and (e.status in ('pending', 'failed', 'uncertain') or (e.status = 'sending' and e.attempted_at < now() - interval '60 seconds'))
    and (e.first_attempt_at is null or e.first_attempt_at > now() - interval '23 hours')
    and not exists (
      select 1 from public.campaign_payments payment where payment.order_id = p_order
        and payment.financial_status in ('canceled', 'refunded', 'disputed')
    )
    and (p_kind <> 'publications_approved' or not exists (
      select 1 from public.campaign_emails preceding where preceding.order_id = p_order
        and preceding.kind = 'payment_confirmed' and preceding.status not in ('sent', 'preview')
    ))
  returning e.*;
$$;
revoke all on function public.claim_campaign_email(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.claim_campaign_email(uuid, text, uuid) to service_role;

commit;
