-- Dados fictícios do projeto local. O pgcrypto vem com o Supabase local.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated',
  email, extensions.crypt('AvespetLocal123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', display_name),
  now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('10000000-0000-4000-8000-000000000001', 'criador@example.test', 'Criador de exemplo'),
  ('10000000-0000-4000-8000-000000000002', 'master@example.test', 'Master de exemplo')
) as account(id, email, display_name)
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email),
  'email', now(), now()
from auth.users
where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')
on conflict (provider_id, provider) do nothing;

insert into public.master_admins (user_id)
values ('10000000-0000-4000-8000-000000000002')
on conflict (user_id) do nothing;

insert into public.perfil_criador (user_id, data)
values ('10000000-0000-4000-8000-000000000001',
  '{"nomeCompleto":"Criador de exemplo","nomeCriatorio":"Criatório Ipê","cidade":"São Paulo","uf":"SP"}')
on conflict (user_id) do nothing;

insert into public.aves (id, user_id, data)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
    '{"nome":"Pipoca","especie":"Calopsita","sexo":"Fêmea","anilha":"DEV-001","nascimento":"2026-01-10","status":"No plantel"}'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
    '{"nome":"Sol","especie":"Calopsita","sexo":"Macho","anilha":"DEV-002","nascimento":"2026-02-15","status":"No plantel"}')
on conflict (id) do nothing;

insert into public.clientes (id, user_id, data)
values ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '{"nome":"Cliente de exemplo","email":"cliente@example.test"}')
on conflict (id) do nothing;

insert into public.reservas_aves (id, user_id, cliente_id, ave_id, valor_total, observacoes)
values ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002',
  120, 'Reserva fictícia para desenvolvimento')
on conflict (id) do nothing;
