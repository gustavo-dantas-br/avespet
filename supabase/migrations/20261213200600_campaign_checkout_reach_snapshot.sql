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
      'duration_days', pkg.duration_days, 'radius_km', pkg.radius_km, 'price_cents', pkg.price_cents,
      'reach_label', pkg.reach_label, 'reach_min', pkg.reach_min, 'reach_max', pkg.reach_max);
  elsif new.pacote = 'destaque' then
    raise exception 'Pacote indisponível.';
  end if;
  return new;
end;
$$;
