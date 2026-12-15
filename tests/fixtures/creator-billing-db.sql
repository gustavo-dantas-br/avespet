create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table public.aves (id uuid primary key default gen_random_uuid(), user_id uuid not null, data jsonb);
create table public.admins (user_id uuid primary key);
create table public.master_admins (user_id uuid primary key);
create table public.asaas_customers (user_id uuid,environment text,asaas_customer_id text);
create table public.master_audit_log (actor_user_id uuid, action text, resource_type text, resource_id uuid, metadata jsonb);
