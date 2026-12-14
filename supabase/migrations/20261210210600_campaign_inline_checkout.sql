begin;

alter table public.campaign_payments add column card_attempt_id uuid;

create function public.claim_campaign_card_attempt(p_order uuid, p_user uuid, p_environment text, p_attempt uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare request public.solicitacoes_campanhas_aves%rowtype;
begin
  select * into request from public.solicitacoes_campanhas_aves
    where id = p_order and customer_user_id = p_user and status = 'aguardando_pagamento' for update;
  if not found then return false; end if;
  perform 1 from public.anuncios_aves_perdidas where id = request.anuncio_id and user_id = p_user
    and (status = 'aprovado' or (request.direct_checkout and status = 'pendente')) for share;
  if not found then return false; end if;
  update public.campaign_payments set card_attempt_id = p_attempt
    where order_id = p_order and environment = p_environment and method = 'CREDIT_CARD'
      and issuance = 'issued' and financial_status = 'pending' and card_attempt_id is null;
  return found;
end;
$$;

revoke all on function public.claim_campaign_card_attempt(uuid,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.claim_campaign_card_attempt(uuid,uuid,text,uuid) to service_role;

commit;
