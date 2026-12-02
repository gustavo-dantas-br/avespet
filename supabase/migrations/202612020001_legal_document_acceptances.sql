-- Histórico de aceite jurídico no cadastro do Avespet.
-- O aceite é criado pelo trigger de auth.users, usando metadados enviados
-- no ato da criação da conta e timestamp gerado pelo banco.
-- Não armazena IP, user-agent ou dados extras desnecessários.

create table if not exists public.legal_document_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null, -- desvincula o titular quando a conta é eliminada
  terms_version text not null,
  privacy_version text not null,
  accepted_at timestamptz not null default now(),
  source text not null default 'signup',
  constraint legal_acceptance_terms_version_check
    check (terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  constraint legal_acceptance_privacy_version_check
    check (privacy_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  constraint legal_acceptance_source_check
    check (source in ('signup', 'reauthorization'))
);

create index if not exists legal_document_acceptances_user_time_idx
  on public.legal_document_acceptances(user_id, accepted_at desc);

alter table public.legal_document_acceptances enable row level security;

drop policy if exists "user reads own legal acceptances" on public.legal_document_acceptances;
create policy "user reads own legal acceptances"
  on public.legal_document_acceptances
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.legal_document_acceptances from anon, authenticated;
grant select on public.legal_document_acceptances to authenticated;

create or replace function public.record_signup_legal_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terms text := new.raw_user_meta_data ->> 'avespet_terms_version';
  v_privacy text := new.raw_user_meta_data ->> 'avespet_privacy_version';
begin
  -- Convites administrativos não representam cadastro público e não devem
  -- falhar por ausência de checkbox; o convidado deverá aceitar os documentos
  -- ao concluir seu primeiro acesso, conforme fluxo próprio.
  if new.invited_at is not null then
    return new;
  end if;

  if v_terms is null or v_privacy is null
     or v_terms !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}

  insert into public.legal_document_acceptances (
    user_id, terms_version, privacy_version, source
  ) values (
    new.id, v_terms, v_privacy, 'signup'
  );

  return new;
end;
$$;

revoke all on function public.record_signup_legal_acceptance() from public, anon, authenticated;

drop trigger if exists trg_record_signup_legal_acceptance on auth.users;
create trigger trg_record_signup_legal_acceptance
  after insert on auth.users
  for each row execute function public.record_signup_legal_acceptance();

-- A trilha é append-only para os papéis usados pela aplicação.
create or replace function public.prevent_legal_acceptance_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  -- Permite somente a desvinculação automática do titular pela FK ON DELETE SET NULL.
  -- As versões, o timestamp e o evento permanecem imutáveis.
  if tg_op = 'UPDATE'
     and old.user_id is not null
     and new.user_id is null
     and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then
    return new;
  end if;

  raise exception 'O histórico de aceite jurídico não pode ser alterado ou removido.';
end;
$;

revoke all on function public.prevent_legal_acceptance_mutation() from public, anon, authenticated;

drop trigger if exists trg_legal_acceptance_immutable on public.legal_document_acceptances;
create trigger trg_legal_acceptance_immutable
  before update or delete on public.legal_document_acceptances
  for each row execute function public.prevent_legal_acceptance_mutation();

     or v_privacy !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}

  insert into public.legal_document_acceptances (
    user_id, terms_version, privacy_version, source
  ) values (
    new.id, v_terms, v_privacy, 'signup'
  );

  return new;
end;
$$;

revoke all on function public.record_signup_legal_acceptance() from public, anon, authenticated;

drop trigger if exists trg_record_signup_legal_acceptance on auth.users;
create trigger trg_record_signup_legal_acceptance
  after insert on auth.users
  for each row execute function public.record_signup_legal_acceptance();
 then
    raise exception 'Aceite dos documentos jurídicos obrigatório para criar conta.';
  end if;

  insert into public.legal_document_acceptances (
    user_id, terms_version, privacy_version, source
  ) values (
    new.id, v_terms, v_privacy, 'signup'
  );

  return new;
end;
$$;

revoke all on function public.record_signup_legal_acceptance() from public, anon, authenticated;

drop trigger if exists trg_record_signup_legal_acceptance on auth.users;
create trigger trg_record_signup_legal_acceptance
  after insert on auth.users
  for each row execute function public.record_signup_legal_acceptance();
