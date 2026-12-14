insert into public.campaign_packages(code, name, duration_days, radius_km, price_cents, media_cents,
  reach_label, description, is_published, sort_order)
values
  ('destaque', 'Destaque Avespet', 7, 0, 2990, 0, 'Destaque no site Avespet', 'Destaque na vitrine de buscas por sete dias.', true, 1),
  ('bairro', 'Alerta Local', 3, 5, 11990, 6000, 'Até 5 km', 'Divulgação regional no Facebook e Instagram.', true, 2),
  ('cidade', 'Alerta Regional', 7, 10, 22990, 14000, 'Até 10 km', 'Divulgação regional no Facebook e Instagram.', true, 3),
  ('regional', 'Busca Intensiva', 10, 15, 39990, 27000, 'Até 15 km', 'Divulgação ampliada no Facebook e Instagram.', true, 4)
on conflict (code) do nothing;

insert into public.anuncios_aves_perdidas(id, user_id, status, data)
values ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'aprovado',
  '{"nomeAve":"Pipoca (teste)","especie":"Calopsita","cidade":"São Paulo","uf":"SP","descricao":"Anúncio fictício para validar campanhas no Sandbox."}')
on conflict (id) do nothing;
