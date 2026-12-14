-- As Edge Functions consultam estas tabelas após validar a sessão e o papel Master.
grant select on public.admins, public.master_admins, public.aves, public.anuncios,
  public.anuncios_aves_perdidas, public.visitas_diarias, public.perfil_criador_privado,
  public.reservas_aves, public.clientes to service_role;
grant select, insert, update on public.perfil_criador to service_role;

create or replace function public.mark_app_visit()
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Autenticação obrigatória'; end if;
  insert into public.email_user_activity (user_id, last_seen_at) values (uid, now())
  on conflict (user_id) do update set last_seen_at = greatest(public.email_user_activity.last_seen_at, now());
end;
$$;
revoke all on function public.mark_app_visit() from public, anon;
grant execute on function public.mark_app_visit() to authenticated;

create or replace function public.set_email_news_opt_in(wants_emails boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or wants_emails is null then
    raise exception 'Sessão e escolha explícita são obrigatórias';
  end if;

  insert into public.email_news_preferences (user_id, opted_in, consented_at, opted_out_at)
  values (uid, wants_emails, case when wants_emails then now() end, case when not wants_emails then now() end)
  on conflict (user_id) do update set
    opted_in = excluded.opted_in,
    consented_at = coalesce(excluded.consented_at, public.email_news_preferences.consented_at),
    opted_out_at = excluded.opted_out_at,
    updated_at = now();
  return wants_emails;
end;
$$;
revoke all on function public.set_email_news_opt_in(boolean) from public, anon;
grant execute on function public.set_email_news_opt_in(boolean) to authenticated;
