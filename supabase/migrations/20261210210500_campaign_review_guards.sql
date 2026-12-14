begin;

create function public.require_campaign_workflow() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.direct_checkout and auth.role() = 'authenticated' then
    raise exception 'Gerencie este pedido na Central comercial.';
  end if;
  return new;
end;
$$;
revoke all on function public.require_campaign_workflow() from public, anon, authenticated;
create trigger require_campaign_workflow before update of status, valor on public.solicitacoes_campanhas_aves
  for each row execute function public.require_campaign_workflow();

create function public.reconcile_failed_campaign_refund(p_order uuid, p_environment text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.solicitacoes_campanhas_aves
    where id = p_order and direct_checkout and status = 'paga' for update;
  if not found then return false; end if;
  perform 1 from public.campaign_payments where order_id = p_order and environment = p_environment
    and financial_status in ('paid','disputed') for update;
  if not found then return false; end if;
  update public.campaign_order_operations set refund_state = 'failed', refund_url = null, updated_at = now()
    where order_id = p_order and refund_state = 'requested' and updated_at < now() - interval '2 minutes';
  if not found then return false; end if;
  update public.campaign_payments set financial_status = 'paid', updated_at = now()
    where order_id = p_order and environment = p_environment and financial_status = 'disputed';
  insert into public.campaign_order_events(order_id,event_type,details)
    values (p_order,'campaign_refund_denied','{}');
  return true;
end;
$$;
revoke all on function public.reconcile_failed_campaign_refund(uuid,text) from public, anon, authenticated;
grant execute on function public.reconcile_failed_campaign_refund(uuid,text) to service_role;

commit;
