-- AVESPET DEV: definições SQL obtidas via pg_get_functiondef/pg_get_triggerdef.
-- NÃO EXECUTAR sem autorização expressa posterior.
-- Funções catalogadas: 63; SECURITY DEFINER: 47.
-- Triggers públicos: 14.
-- Revisar search_path, EXECUTE grants, dependências, chamadas externas e URLs antes da execução.

CREATE OR REPLACE FUNCTION avespet_infra.collect()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  insert into avespet_infra.samples(database_bytes,storage_bytes,files_total,users_total,users_signed_in_30d)
  select pg_catalog.pg_database_size(pg_catalog.current_database()),
    (select coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end),0) from storage.objects),
    (select count(*) from storage.objects),
    (select count(*) from auth.users),
    (select count(*) from auth.users where last_sign_in_at >= now()-interval '30 days');
  delete from avespet_infra.samples where collected_at < now()-interval '180 days';
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION avespet_infra.dispatch_tick()
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 token text;
 request_id bigint;
begin
 if not exists(select 1 from avespet_infra.dispatch_config where enabled and recipient is not null) then return null; end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='avespet_infra_scheduler' limit 1;
 if token is null then return null; end if;

 select net.http_post(
   url:='https://<DEV_PROJECT_REF>.supabase.co/functions/v1/infra-alert-dispatch',
   headers:=jsonb_build_object('Content-Type','application/json','x-avespet-scheduler',token),
   body:='{}'::jsonb,
   timeout_milliseconds:=45000
 ) into request_id;

 perform net.http_post(
   url:='https://<DEV_PROJECT_REF>.supabase.co/functions/v1/infra-alert-dispatch',
   headers:=jsonb_build_object('Content-Type','application/json','x-avespet-scheduler',token),
   body:=jsonb_build_object('action','dispatch_master_emails'),
   timeout_milliseconds:=45000
 );

 return request_id;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION avespet_infra.evaluate_alerts()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s avespet_infra.samples%rowtype; m record; old_level int; new_level int;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(73919214) then return; end if;
 select * into s from avespet_infra.samples order by collected_at desc limit 1;
 if not found or s.collected_at < now()-interval '7 hours' then return; end if;
 for m in select * from (values ('database',s.database_bytes::numeric/500000000*100),('storage',s.storage_bytes::numeric/1000000000*100)) as x(metric,pct) loop
   select level into old_level from avespet_infra.alert_state where metric=m.metric;
   old_level:=coalesce(old_level,0);
   new_level:=case when m.pct>=90 then 3 when m.pct>=70 then 2 when m.pct>=50 then 1 else 0 end;
   -- Two percentage points of hysteresis on the way down.
   if new_level<old_level and m.pct >= (case old_level when 3 then 88 when 2 then 68 else 48 end) then new_level:=old_level; end if;
   if new_level<>old_level then
     update avespet_infra.alert_outbox set status='superseded' where metric=m.metric and status='pending';
     if new_level>old_level or new_level=0 then
       insert into avespet_infra.alert_outbox(metric,level,pct) values(m.metric,new_level,round(m.pct,2));
     end if;
   end if;
   insert into avespet_infra.alert_state(metric,level) values(m.metric,new_level)
   on conflict(metric) do update set level=excluded.level;
 end loop;
 -- A network timeout is ambiguous; never silently retry old attempts.
 update avespet_infra.alert_outbox set status='uncertain' where status='sending' and attempted_at<now()-interval '15 minutes';
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION avespet_infra.health_collect()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update avespet_infra.health_checks h set
 completed_at=r.created,status_code=r.status_code,
 elapsed_ms=greatest(0,least(600000,round(extract(epoch from (r.created-h.requested_at))*1000)))::integer,
 outcome=case when coalesce(r.timed_out,false) or r.error_msg is not null then 'failed'
 when h.target='site' and r.status_code=200 and r.content like '%Avespet%' then 'ok'
 when h.target in ('auth_gateway','rest_gateway') and r.status_code=401 then 'ok'
 else 'failed' end
 from net._http_response r where h.request_id=r.id and h.outcome='pending';
 update avespet_infra.health_checks set outcome='unknown',completed_at=now() where outcome='pending' and requested_at<now()-interval '5 minutes';
 delete from avespet_infra.health_checks where requested_at<now()-interval '90 days';
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION avespet_infra.health_enqueue()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not pg_try_advisory_xact_lock(78163203) then return; end if;
 if exists(select 1 from avespet_infra.health_checks where requested_at>now()-interval '10 minutes') then return; end if;
 insert into avespet_infra.health_checks(target,request_id) values
 ('site',net.http_get(url:='https://www.avespet.com.br/',timeout_milliseconds:=8000)),
 ('auth_gateway',net.http_get(url:='https://<DEV_PROJECT_REF>.supabase.co/auth/v1/health',timeout_milliseconds:=8000)),
 ('rest_gateway',net.http_get(url:='https://<DEV_PROJECT_REF>.supabase.co/rest/v1/',timeout_milliseconds:=8000));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION avespet_private.sync_perfil_comercial()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare contato text := regexp_replace(coalesce(new.data->>'whatsappComercial',''), '[^0-9]', '', 'g');
begin
  insert into public.perfis_comerciais_publicos(user_id,data)
  values(new.user_id,jsonb_build_object(
    'nomeCriatorio',coalesce(new.data->>'nomeCriatorio',''),
    'cidade',coalesce(new.data->>'cidade',''),
    'uf',coalesce(new.data->>'uf',''),
    'logoUrl',coalesce(new.data->>'logoUrl',''),
    'whatsapp',case when new.data->'autorizaWhatsappComercial' = 'true'::jsonb
      and contato ~ '^(55)?[1-9][0-9]9?[0-9]{8}$' then contato else '' end
  )) on conflict(user_id) do update set data=excluded.data;
  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.agenda_lembretes_cuidados()
 RETURNS TABLE(id uuid, ave_id uuid, tipo text, produto text, data_aplicacao date, proxima_data date)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select c.id,c.ave_id,c.tipo,c.produto,c.data_aplicacao,c.proxima_data
 from public.ave_cuidados_registros c
 where c.user_id=(select auth.uid())
 and c.proxima_data is not null
 and c.proxima_data <= (now() at time zone 'America/Sao_Paulo')::date+1
 and exists (select 1 from public.aves a where a.id=c.ave_id and a.user_id=(select auth.uid()))
 and not exists (
  select 1 from public.ave_cuidados_registros newer
  where newer.user_id=c.user_id and newer.ave_id=c.ave_id
  and newer.tipo=c.tipo and lower(btrim(newer.produto))=lower(btrim(c.produto))
  and newer.data_aplicacao <= (now() at time zone 'America/Sao_Paulo')::date
  and (newer.data_aplicacao>c.data_aplicacao
       or (newer.data_aplicacao=c.data_aplicacao and newer.created_at>c.created_at))
 )
 order by c.proxima_data,c.produto,c.ave_id limit 500;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.avespet_ia_master_configurar(p_actor uuid, p_config jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare anterior jsonb; posterior jsonb;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden'; end if;
 perform pg_catalog.pg_advisory_xact_lock(78163201);
 select pg_catalog.to_jsonb(c) into anterior from public.avespet_ia_config c where id=true;
 if anterior is null then raise exception 'Configuração ausente'; end if;
 if pg_catalog.jsonb_typeof(p_config->'liberacao_temporaria') is distinct from 'boolean' then raise exception 'Promoção inválida'; end if;
 if (p_config->>'limite_usuario_dia')::integer not between 1 and 5 or (p_config->>'limite_usuario_mes')::integer not between 1 and 30 or (p_config->>'limite_global_dia')::integer not between 1 and 20 or (p_config->>'limite_global_minuto')::integer not between 1 and 2 then raise exception 'Limite acima do teto'; end if;
 update public.avespet_ia_config set liberacao_temporaria=(p_config->>'liberacao_temporaria')::boolean,limite_usuario_dia=(p_config->>'limite_usuario_dia')::integer,limite_usuario_mes=(p_config->>'limite_usuario_mes')::integer,limite_global_dia=(p_config->>'limite_global_dia')::integer,limite_global_minuto=(p_config->>'limite_global_minuto')::integer where id=true;
 select pg_catalog.to_jsonb(c) into posterior from public.avespet_ia_config c where id=true;
 insert into public.master_audit_log(actor_user_id,action,resource_type,metadata) values(p_actor,'avespet_ia_config_updated','avespet_ia_config',pg_catalog.jsonb_build_object('anterior',anterior,'posterior',posterior));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.avespet_ia_reservar(p_usuario uuid, p_teste boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg public.avespet_ia_config%rowtype; dia text; mes text; minuto text; agora timestamp; u text;
begin
 if p_usuario is null then return 'SEM_ACESSO'; end if;
 perform pg_catalog.pg_advisory_xact_lock(78163201);
 select * into cfg from public.avespet_ia_config where id=true;
 if not found or not public.avespet_ia_tem_acesso(p_usuario,p_teste) then return 'SEM_ACESSO'; end if;
 agora := pg_catalog.timezone('America/Los_Angeles', pg_catalog.now());
 dia := 'd:' || pg_catalog.to_char(agora,'YYYY-MM-DD');
 mes := 'm:' || pg_catalog.to_char(agora,'YYYY-MM');
 minuto := 'min:' || pg_catalog.to_char(pg_catalog.timezone('UTC',pg_catalog.now()),'YYYY-MM-DD HH24:MI');
 u := 'u:' || p_usuario::text;
 if coalesce((select quantidade from public.avespet_ia_consumo where escopo=u and janela=dia),0)>=cfg.limite_usuario_dia or coalesce((select quantidade from public.avespet_ia_consumo where escopo=u and janela=mes),0)>=cfg.limite_usuario_mes then return 'LIMITE_USUARIO'; end if;
 if coalesce((select quantidade from public.avespet_ia_consumo where escopo='global' and janela=dia),0)>=cfg.limite_global_dia or coalesce((select quantidade from public.avespet_ia_consumo where escopo='global' and janela=minuto),0)>=cfg.limite_global_minuto then return 'LIMITE_GLOBAL'; end if;
 insert into public.avespet_ia_consumo(escopo,janela,quantidade) values (u,dia,1),(u,mes,1),('global',dia,1),('global',minuto,1) on conflict(escopo,janela) do update set quantidade=public.avespet_ia_consumo.quantidade+1;
 return 'OK';
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.avespet_ia_tem_acesso(p_usuario uuid, p_teste boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare especial jsonb; liberado boolean;
begin
 if p_usuario is null then return false; end if;
 select feature_overrides->'avespet_ia' into especial from public.creator_entitlement_overrides
 where user_id=p_usuario and (expires_at is null or expires_at>pg_catalog.now())
 and feature_overrides ? 'avespet_ia' order by updated_at desc limit 1;
 if especial='false'::jsonb then return false; end if;
 if especial='true'::jsonb then return true; end if;
 select liberacao_temporaria into liberado from public.avespet_ia_config where id=true;
 if not found then return false; end if;
 if liberado then return true; end if;
 return exists(select 1 from public.creator_subscriptions s join public.platform_plans p on p.id=s.plan_id
 where s.user_id=p_usuario and s.status in ('active','trialing') and s.starts_at<=pg_catalog.now()
 and (s.ends_at is null or s.ends_at>pg_catalog.now()) and s.canceled_at is null
 and p.is_active and not p.is_free and p.features->'avespet_ia'='true'::jsonb);
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.buscar_anuncio_perdido_por_anilha(p_anilha text)
 RETURNS TABLE(id uuid, status text, nome_ave text, especie text, cor_mutacao text, anilha text, foto text, nome_criatorio text, whatsapp text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    a.id,
    'perdida'::text,
    a.data ->> 'nomeAve',
    a.data ->> 'especie',
    a.data ->> 'cor',
    a.data ->> 'anilha',
    a.data ->> 'foto',
    NULL::text,
    NULL::text
  FROM public.anuncios_aves_perdidas AS a
  WHERE a.status = 'aprovado'
    AND p_anilha IS NOT NULL
    AND pg_catalog.btrim(p_anilha) <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(a.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g')
      = pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g');
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.buscar_ave_perdida_publica(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',a.id,'nomeAve',a.data->'nomeAve','especie',a.data->'especie','cor',a.data->'cor','bairro',a.data->'bairro','cidade',a.data->'cidade','uf',a.data->'uf','dataPerda',a.data->'dataPerda','foto',a.data->'foto','situacao',a.status)
 from public.anuncios_aves_perdidas a where a.id=p_id and a.status in ('aprovado','reencontrado');
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.buscar_perdida_por_anilha(p_anilha text)
 RETURNS TABLE(id uuid, status text, nome_ave text, especie text, cor_mutacao text, anilha text, foto text, nome_criatorio text, whatsapp text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    p.id,
    p.status,
    p.data ->> 'nomeAve',
    p.data ->> 'especie',
    p.data ->> 'corMutacao',
    p.data ->> 'anilha',
    p.data ->> 'foto',
    NULL::text,
    NULL::text
  FROM public.perdidas AS p
  WHERE p_anilha IS NOT NULL
    AND pg_catalog.btrim(p_anilha) <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(p.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g')
      = pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g');
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.campaign_request_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p record;
begin
  select code,name,duration_days,radius_km,price_cents into p from public.campaign_packages where code=new.pacote and is_published;
  -- Pacotes históricos continuam aceitos durante a transição. O cliente não pode forjar uma cotação.
  new.catalog_price_cents := null;
  new.catalog_snapshot := null;
  if found then
    new.catalog_price_cents := p.price_cents;
    new.catalog_snapshot := jsonb_build_object('code',p.code,'name',p.name,'duration_days',p.duration_days,'radius_km',p.radius_km,'price_cents',p.price_cents);
  elsif new.pacote = 'destaque' then
    raise exception 'Pacote indisponível';
  end if;
  return new;
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.concluir_reserva_ave(p_reserva_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_reserva public.reservas_aves%rowtype;
  v_ave_data jsonb;
  v_updated_at timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.' using errcode = '28000';
  end if;

  select *
    into v_reserva
    from public.reservas_aves
   where id = p_reserva_id
     and user_id = v_user_id
   for update;

  if not found then
    raise exception 'Reserva não encontrada ou sem permissão.' using errcode = 'P0002';
  end if;

  if v_reserva.status = 'concluida' then
    raise exception 'Esta reserva já foi concluída.' using errcode = '23505';
  end if;

  if v_reserva.status not in ('reservada', 'aguardando_sinal', 'aguardando_nascimento') then
    raise exception 'A reserva não está em um status que permita conclusão.' using errcode = '23514';
  end if;

  if v_reserva.ave_id is null then
    raise exception 'Vincule o filhote/ave à reserva antes de concluir a venda.' using errcode = '23514';
  end if;

  if v_reserva.cliente_id is null or not exists (
    select 1 from public.clientes
     where id = v_reserva.cliente_id
       and user_id = v_user_id
  ) then
    raise exception 'Vincule um cliente comprador válido antes de concluir a venda.' using errcode = '23503';
  end if;

  select data
    into v_ave_data
    from public.aves
   where id = v_reserva.ave_id
     and user_id = v_user_id
   for update;

  if not found then
    raise exception 'Ave não encontrada ou sem permissão.' using errcode = 'P0002';
  end if;

  if coalesce(v_ave_data->>'status', '') = 'Vendida' then
    raise exception 'Esta ave já está marcada como vendida.' using errcode = '23505';
  end if;

  update public.aves
     set data = v_ave_data || jsonb_build_object(
       'status', 'Vendida',
       'valorVenda', v_reserva.valor_total,
       'dataVenda', current_date::text,
       'clienteId', v_reserva.cliente_id::text
     ),
         updated_at = v_updated_at
   where id = v_reserva.ave_id
     and user_id = v_user_id;

  update public.reservas_aves
     set status = 'concluida',
         updated_at = v_updated_at
   where id = v_reserva.id
     and user_id = v_user_id;

  return jsonb_build_object(
    'reserva_id', v_reserva.id,
    'ave_id', v_reserva.ave_id,
    'cliente_id', v_reserva.cliente_id,
    'status', 'concluida',
    'valor_total', v_reserva.valor_total,
    'saldo_pendente', greatest(
      v_reserva.valor_total - coalesce((
        select sum(p.valor)
          from public.reserva_pagamentos p
         where p.reserva_id = v_reserva.id
           and p.user_id = v_user_id
           and p.status = 'recebido'
      ), 0),
      0
    )
  );
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.concluir_reserva_ave(p_reserva_id uuid, p_ave_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_reserva public.reservas_aves%ROWTYPE;
  v_ave_data jsonb;
  v_cliente_data jsonb;
  v_updated_at timestamptz := now();
  v_recebido numeric := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autenticação necessária.' USING errcode = '28000';
  END IF;

  IF p_ave_id IS NULL THEN
    RAISE EXCEPTION 'Selecione a ave que será entregue ao cliente.' USING errcode = '23502';
  END IF;

  SELECT *
    INTO v_reserva
    FROM public.reservas_aves
   WHERE id = p_reserva_id
     AND user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserva não encontrada ou sem permissão.' USING errcode = 'P0002';
  END IF;

  IF v_reserva.status = 'concluida' THEN
    RAISE EXCEPTION 'Esta reserva já foi concluída.' USING errcode = '23505';
  END IF;

  IF v_reserva.status NOT IN ('reservada', 'aguardando_sinal', 'aguardando_nascimento') THEN
    RAISE EXCEPTION 'A reserva não está em um status que permita conclusão.' USING errcode = '23514';
  END IF;

  IF v_reserva.cliente_id IS NULL THEN
    RAISE EXCEPTION 'Vincule um cliente comprador antes de concluir a venda.' USING errcode = '23503';
  END IF;

  SELECT data
    INTO v_cliente_data
    FROM public.clientes
   WHERE id = v_reserva.cliente_id
     AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente comprador não encontrado ou sem permissão.' USING errcode = '23503';
  END IF;

  SELECT data
    INTO v_ave_data
    FROM public.aves
   WHERE id = p_ave_id
     AND user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ave não encontrada ou sem permissão.' USING errcode = 'P0002';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') = 'Vendida' THEN
    RAISE EXCEPTION 'Esta ave já está marcada como vendida.' USING errcode = '23505';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') IN ('Falecida', 'Perdida') THEN
    RAISE EXCEPTION 'Esta ave não está disponível para venda.' USING errcode = '23514';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') NOT IN ('No plantel', 'A venda', 'Reservada') THEN
    RAISE EXCEPTION 'O status atual da ave não permite concluir a venda.' USING errcode = '23514';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') = 'Reservada'
     AND v_reserva.ave_id IS DISTINCT FROM p_ave_id THEN
    RAISE EXCEPTION 'Esta ave está reservada em outro vínculo e não pode ser usada nesta venda.' USING errcode = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reservas_aves r
     WHERE r.user_id = v_user_id
       AND r.ave_id = p_ave_id
       AND r.id <> v_reserva.id
       AND r.status NOT IN ('concluida', 'cancelada')
  ) THEN
    RAISE EXCEPTION 'Esta ave já está vinculada a outra reserva ativa.' USING errcode = '23505';
  END IF;

  UPDATE public.aves
     SET data = v_ave_data || jsonb_build_object(
       'status', 'Vendida',
       'valorVenda', v_reserva.valor_total,
       'dataVenda', current_date::text,
       'dataEntrega', current_date::text,
       'statusPosVenda', 'Entregue',
       'clienteId', v_reserva.cliente_id::text,
       'compradorNome', COALESCE(v_cliente_data->>'nome', ''),
       'compradorTelefone', COALESCE(v_cliente_data->>'telefone', ''),
       'compradorEndereco', COALESCE(v_cliente_data->>'endereco', '')
     ),
         updated_at = v_updated_at
   WHERE id = p_ave_id
     AND user_id = v_user_id;

  UPDATE public.reservas_aves
     SET ave_id = p_ave_id,
         status = 'concluida',
         updated_at = v_updated_at
   WHERE id = v_reserva.id
     AND user_id = v_user_id;

  SELECT COALESCE(sum(p.valor), 0)
    INTO v_recebido
    FROM public.reserva_pagamentos p
   WHERE p.reserva_id = v_reserva.id
     AND p.user_id = v_user_id
     AND p.status = 'recebido';

  RETURN jsonb_build_object(
    'reserva_id', v_reserva.id,
    'ave_id', p_ave_id,
    'cliente_id', v_reserva.cliente_id,
    'status', 'concluida',
    'status_ave', 'Vendida',
    'status_pos_venda', 'Entregue',
    'valor_total', v_reserva.valor_total,
    'saldo_pendente', greatest(v_reserva.valor_total - v_recebido, 0)
  );
END;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.confirmar_reencontro_ave_perdida(p_anuncio_id uuid, p_data_reencontro date, p_relato text DEFAULT ''::text, p_nota smallint DEFAULT NULL::smallint, p_autoriza_publicacao boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_anuncio public.anuncios_aves_perdidas%rowtype;
begin
  if v_uid is null then raise exception 'Entre na conta responsável para confirmar o reencontro.'; end if;
  if p_data_reencontro is null or p_data_reencontro > current_date or p_data_reencontro < date '2000-01-01' then
    raise exception 'Informe uma data de reencontro válida.';
  end if;
  if char_length(coalesce(p_relato,'')) > 1000 then raise exception 'O relato deve ter até 1000 caracteres.'; end if;
  if p_nota is not null and (p_nota < 1 or p_nota > 5) then raise exception 'Avaliação inválida.'; end if;
  select * into v_anuncio from public.anuncios_aves_perdidas
    where id=p_anuncio_id and user_id=v_uid for update;
  if not found then raise exception 'Anúncio não localizado na sua conta.'; end if;
  if v_anuncio.status not in ('aprovado','reencontrado') then
    raise exception 'A confirmação só está disponível para anúncios publicados.';
  end if;
  insert into public.ave_perdida_reencontros
    (anuncio_id,user_id,data_reencontro,relato,nota,autoriza_publicacao,aprovado_publicacao,aprovado_em,aprovado_por,atualizado_em)
  values (p_anuncio_id,v_uid,p_data_reencontro,coalesce(btrim(p_relato),''),p_nota,
    p_autoriza_publicacao,false,null,null,now())
  on conflict (anuncio_id) do update set
    data_reencontro=excluded.data_reencontro,relato=excluded.relato,
    nota=excluded.nota,autoriza_publicacao=excluded.autoriza_publicacao,
    aprovado_publicacao=false,aprovado_em=null,aprovado_por=null,atualizado_em=now()
  where public.ave_perdida_reencontros.user_id=v_uid;
  if v_anuncio.status='aprovado' then
    update public.anuncios_aves_perdidas set status='reencontrado'
    where id=p_anuncio_id and status='aprovado';
  end if;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.encaminhar_notificacao_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_webhook_secret text;
  v_project_url text := 'https://<DEV_PROJECT_REF>.supabase.co';
begin
  select decrypted_secret into v_webhook_secret
  from vault.decrypted_secrets
  where name = 'push_webhook_secret'
  limit 1;

  if coalesce(v_webhook_secret, '') = '' then
    raise log 'Push webhook secret is not configured; notification % was not pushed', new.id;
    return new;
  end if;

  perform net.http_post(
    url := v_project_url || '/functions/v1/send-push-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', v_webhook_secret
    ),
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', 'notificacoes',
      'schema', 'public',
      'record', to_jsonb(new),
      'old_record', null
    ),
    timeout_milliseconds := 5000
  );

  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.enqueue_master_email_from_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_source_key text;
  v_scheduler_secret text;
begin
  if new.audience <> 'admin'
     or new.tipo not in (
       'support_ticket_message',
       'anuncio_ave_perdida_pendente',
       'ave_encontrada',
       'anuncio_pendente'
     ) then
    return new;
  end if;

  v_source_key := concat_ws('|',
    new.tipo,
    coalesce(new.referencia_tipo, ''),
    coalesce(new.referencia_id::text, ''),
    to_char(new.criado_em at time zone 'UTC', 'YYYYMMDDHH24MISSUS')
  );

  insert into avespet_infra.master_email_outbox (
    source_key, notification_type, title, message, reference_type, reference_id
  ) values (
    v_source_key, new.tipo, new.titulo, new.mensagem, new.referencia_tipo, new.referencia_id
  )
  on conflict (source_key) do nothing;

  if found then
    select decrypted_secret into v_scheduler_secret
      from vault.decrypted_secrets
     where name = 'avespet_infra_scheduler'
     limit 1;

    if coalesce(v_scheduler_secret, '') <> '' then
      perform net.http_post(
        url := 'https://<DEV_PROJECT_REF>.supabase.co/functions/v1/infra-alert-dispatch',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-avespet-scheduler', v_scheduler_secret
        ),
        body := jsonb_build_object('action', 'dispatch_master_emails'),
        timeout_milliseconds := 5000
      );
    end if;
  end if;

  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.incrementar_clique_anuncio(anuncio_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  UPDATE public.anuncios
  SET cliques = cliques + 1
  WHERE id = anuncio_id
    AND ativo = true
    AND status = 'aprovado';
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.incrementar_visualizacao_anuncio(anuncio_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  UPDATE public.anuncios
  SET visualizacoes = visualizacoes + 1
  WHERE id = anuncio_id
    AND ativo = true
    AND status = 'aprovado';
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.listar_aves_perdidas_publicas()
 RETURNS TABLE(id uuid, data jsonb, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select a.id,
 pg_catalog.jsonb_build_object(
  'nomeAve',a.data->'nomeAve','especie',a.data->'especie',
  'cor',a.data->'cor','sexo',a.data->'sexo',
  'idadeAproximada',a.data->'idadeAproximada',
  'caracteristicas',a.data->'caracteristicas',
  'bairro',a.data->'bairro','cidade',a.data->'cidade',
  'uf',a.data->'uf','dataPerda',a.data->'dataPerda',
  'descricao',a.data->'descricao','foto',a.data->'foto',
  'autorizaContatoPublico',false,
  'situacao',a.status,
  'dataReencontro',case when a.status='reencontrado' then r.data_reencontro end,
  'depoimento',case when a.status='reencontrado' and r.aprovado_publicacao and r.autoriza_publicacao
    then r.relato else null end,
  'avaliacao',case when a.status='reencontrado' and r.aprovado_publicacao and r.autoriza_publicacao
    then r.nota else null end
 ) as data,a.created_at
 from public.anuncios_aves_perdidas a
 left join public.ave_perdida_reencontros r on r.anuncio_id=a.id
 where a.status in ('aprovado','reencontrado')
 order by case when a.status='aprovado' then 0 else 1 end,
          case when a.status='reencontrado' then r.data_reencontro::timestamptz else a.created_at end desc nulls last;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.mark_app_visit()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Autenticação obrigatória'; end if;
  insert into public.email_user_activity (user_id,last_seen_at)
  values (uid, now())
  on conflict (user_id) do update
    set last_seen_at = greatest(public.email_user_activity.last_seen_at, now());
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_alterar_acesso(p_actor uuid, p_target uuid, p_grant boolean, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  lock table public.master_admins in share row exclusive mode;
  if not exists(select 1 from public.master_admins where user_id=p_actor and papel='owner') then
    raise exception 'Proprietario obrigatorio';
  end if;
  if p_actor=p_target or p_target is null or p_grant is null or length(trim(coalesce(p_reason,''))) < 8 then
    raise exception 'Operacao invalida';
  end if;
  if p_grant then
    -- A chave estrangeira existente master_admins_user_id_fkey valida a conta sem SELECT em auth.users.
    insert into public.master_admins(user_id,papel) values(p_target,'master');
  else
    delete from public.master_admins where user_id=p_target and papel='master';
    if not found then raise exception 'Autorizacao inexistente ou protegida'; end if;
  end if;
  insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
  values(p_actor,case when p_grant then 'master_access_granted' else 'master_access_revoked' end,'master_access',p_target::text,jsonb_build_object('reason',left(trim(p_reason),500)));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_campaign_order_action(p_actor uuid, p_order uuid, p_action text, p_payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare o public.solicitacoes_campanhas_aves%rowtype; x public.campaign_order_operations%rowtype;
 pkg public.campaign_packages%rowtype; snap jsonb; price integer; next_status text; moment timestamptz:=now();
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Acesso negado';end if;
 select * into o from public.solicitacoes_campanhas_aves where id=p_order for update;
 if not found then raise exception 'Pedido não encontrado';end if;
 select * into x from public.campaign_order_operations where order_id=p_order for update;
 if p_action='quote' then
   if x.order_id is not null or o.status not in ('solicitada','em_orcamento','aguardando_pagamento') then raise exception 'Orçamento já registrado ou pedido indisponível';end if;
   select * into pkg from public.campaign_packages where code=o.pacote;
   if not found then raise exception 'Pacote indisponível';end if;
   price:=(p_payload->>'contracted_cents')::integer;
   if price is null or price<0 or price>10000000 then raise exception 'Preço inválido';end if;
   if pkg.media_cents>price then raise exception 'Valor contratado inferior à verba Meta';end if;
   snap:=jsonb_build_object('code',pkg.code,'name',coalesce(o.catalog_snapshot->>'name',pkg.name),'price_cents',price,'duration_days',coalesce((o.catalog_snapshot->>'duration_days')::integer,pkg.duration_days),'radius_km',coalesce((o.catalog_snapshot->>'radius_km')::integer,pkg.radius_km),'media_cents',pkg.media_cents,'media_tax_bps',pkg.media_tax_bps,'operating_cents',pkg.operating_cents,'company_tax_bps',pkg.company_tax_bps,'snapshot_at',moment,'source','catalog_at_quote');
   insert into public.campaign_order_operations(order_id,package_snapshot,contracted_cents) values(p_order,snap,price);
   next_status:='aguardando_pagamento';
 elsif x.order_id is null then raise exception 'Registre o orçamento primeiro';
 elsif p_action='pay' and o.status='aguardando_pagamento' and x.payment_confirmed_at is null then
   update public.campaign_order_operations set payment_confirmed_at=moment,updated_at=moment where order_id=p_order;
   next_status:='paga';
 elsif p_action='start' and o.status='paga' and x.payment_confirmed_at is not null and x.started_at is null then
   update public.campaign_order_operations set started_at=moment,updated_at=moment where order_id=p_order;
   next_status:='em_execucao';
 elsif p_action in ('metrics','finish') and o.status='em_execucao' and x.started_at is not null then
   update public.campaign_order_operations set actual_media_cents=(p_payload->>'actual_media_cents')::integer,
   actual_reach=(p_payload->>'actual_reach')::integer,impressions=(p_payload->>'impressions')::integer,
   recovered=(p_payload->>'recovered')::boolean,notes=coalesce(p_payload->>'notes',''),
   ended_at=case when p_action='finish' then moment else ended_at end,updated_at=moment where order_id=p_order;
   next_status:=case when p_action='finish' then 'concluida' else o.status end;
 elsif p_action='cancel' and o.status='aguardando_pagamento' and x.payment_confirmed_at is null then next_status:='cancelada';
 else raise exception 'Transição não permitida';end if;
 update public.solicitacoes_campanhas_aves set status=next_status,valor=case when p_action='quote' then price::numeric/100 else valor end,atualizado_em=moment where id=p_order;
 insert into public.campaign_order_events(order_id,actor_id,event_type,details) values(p_order,p_actor,p_action,jsonb_build_object('from',o.status,'to',next_status,'payload',p_payload));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_confirmar_reencontro_ave_perdida(p_anuncio_id uuid, p_data_reencontro date, p_observacao text, p_admin_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ad public.anuncios_aves_perdidas%rowtype;
begin
 if p_anuncio_id is null or p_admin_id is null or
    not exists (select 1 from public.master_admins where user_id=p_admin_id) then
  raise exception 'Operação administrativa não autorizada';
 end if;
 if p_data_reencontro is null or p_data_reencontro > current_date or p_data_reencontro < date '2000-01-01' then
  raise exception 'Data inválida';
 end if;
 if char_length(btrim(coalesce(p_observacao,''))) < 15 or char_length(p_observacao)>500 then
  raise exception 'Registre como e quando a confirmação foi recebida (15 a 500 caracteres)';
 end if;
 select * into v_ad from public.anuncios_aves_perdidas
 where id=p_anuncio_id and status='aprovado' and user_id is not null for update;
 if not found then raise exception 'Somente anúncios publicados com tutor vinculado podem ser confirmados'; end if;
 insert into public.ave_perdida_reencontros
  (anuncio_id,user_id,data_reencontro,relato,nota,autoriza_publicacao,
   aprovado_publicacao,origem_confirmacao,observacao_confirmacao,confirmado_por_master)
 values(p_anuncio_id,v_ad.user_id,p_data_reencontro,'',null,false,false,
   'master',btrim(p_observacao),p_admin_id)
 on conflict (anuncio_id) do nothing;
 if not found then raise exception 'Reencontro já registrado';end if;
 update public.anuncios_aves_perdidas set status='reencontrado'
 where id=p_anuncio_id and status='aprovado';
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_dashboard_stats(p_since date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select pg_catalog.jsonb_build_object(
    'counts', pg_catalog.jsonb_build_object(
      'admins', (select count(*) from public.admins),
      'perfil_criador', (select count(*) from public.perfil_criador),
      'aves', (select count(*) from public.aves),
      'anuncios', (select count(*) from public.anuncios),
      'anuncios_aves_perdidas', (select count(*) from public.anuncios_aves_perdidas)
    ),
    'visits', coalesce((
      select pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('dia', t.dia, 'total', t.total)
        order by t.dia
      )
      from (
        select dia, sum(total) as total
        from public.visitas_diarias
        where dia >= p_since
        group by dia
      ) t
    ), '[]'::jsonb),
    'adsByStatus', coalesce((
      select pg_catalog.jsonb_object_agg(s.status, s.total)
      from (
        select status, count(*) as total from public.anuncios
        where status is not null group by status
      ) s
    ), '{}'::jsonb),
    'lostAdsByStatus', coalesce((
      select pg_catalog.jsonb_object_agg(s.status, s.total)
      from (
        select status, count(*) as total from public.anuncios_aves_perdidas
        where status is not null group by status
      ) s
    ), '{}'::jsonb)
  );
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_email_claim(p_limit integer DEFAULT 10)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return query
  with candidates as (
    select o.id
    from avespet_infra.master_email_outbox o
    where o.status = 'pending'
       or (o.status = 'sending' and o.attempted_at < now() - interval '10 minutes')
    order by o.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 10), 1), 25)
  ),
  claimed as (
    update avespet_infra.master_email_outbox o
       set status = 'sending', attempted_at = now(), last_error = null
      from candidates c
     where o.id = c.id
    returning o.*
  )
  select to_jsonb(claimed) from claimed;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_email_finish(p_id uuid, p_status text, p_provider_id text DEFAULT NULL::text, p_error text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_status not in ('sent','failed','uncertain') then
    raise exception 'Invalid status';
  end if;
  update avespet_infra.master_email_outbox
     set status = p_status,
         provider_id = left(p_provider_id, 100),
         last_error = left(p_error, 500)
   where id = p_id and status = 'sending';
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_growth_campaigns(p_actor uuid, p_action text DEFAULT 'list'::text, p_payload jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r avespet_infra.growth_campaigns%rowtype;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_action in ('create','update') then
 if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Invalid payload'; end if;
 if p_action='create' then
 insert into avespet_infra.growth_campaigns(name,channel,status,starts_on,ends_on,budget_cents,spent_cents,leads,signups)
 values(btrim(p_payload->>'name'),p_payload->>'channel',p_payload->>'status',(p_payload->>'starts_on')::date,nullif(p_payload->>'ends_on','')::date,(p_payload->>'budget_cents')::bigint,(p_payload->>'spent_cents')::bigint,(p_payload->>'leads')::integer,(p_payload->>'signups')::integer) returning * into r;
 else
 update avespet_infra.growth_campaigns set name=btrim(p_payload->>'name'),channel=p_payload->>'channel',status=p_payload->>'status',starts_on=(p_payload->>'starts_on')::date,ends_on=nullif(p_payload->>'ends_on','')::date,budget_cents=(p_payload->>'budget_cents')::bigint,spent_cents=(p_payload->>'spent_cents')::bigint,leads=(p_payload->>'leads')::integer,signups=(p_payload->>'signups')::integer,updated_at=now() where id=(p_payload->>'id')::uuid returning * into r;
 if not found then raise exception 'Not found'; end if;
 end if;
 insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata) values(p_actor,'growth_campaign_'||p_action,'growth_campaign',r.id::text,jsonb_build_object('status',r.status,'budget_cents',r.budget_cents,'spent_cents',r.spent_cents,'leads',r.leads,'signups',r.signups));
 elsif p_action<>'list' then raise exception 'Invalid operation'; end if;
 return jsonb_build_object('rows',(select coalesce(jsonb_agg(to_jsonb(c) order by c.starts_on desc,c.id),'[]'::jsonb) from (select * from avespet_infra.growth_campaigns order by starts_on desc,id limit 200)c),'total',(select count(*) from avespet_infra.growth_campaigns));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_growth_leads(p_actor uuid, p_action text DEFAULT 'list'::text, p_payload jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r avespet_infra.growth_leads%rowtype; lead_id uuid; v_name text; v_contact text; v_source text; v_stage text; v_date date;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_action='create' then
  v_name:=btrim(p_payload->>'name');v_contact:=btrim(p_payload->>'contact');v_source:=p_payload->>'source';
  if v_name is null or v_contact is null then raise exception 'Invalid lead'; end if;
  if exists(select 1 from avespet_infra.growth_leads where lower(contact)=lower(v_contact)) then raise exception 'Duplicate contact'; end if;
  insert into avespet_infra.growth_leads(name,contact,source,next_contact) values(v_name,v_contact,v_source,nullif(p_payload->>'next_contact','')::date) returning * into r;
 elsif p_action='update' then
  lead_id:=(p_payload->>'id')::uuid;v_stage:=p_payload->>'stage';v_date:=nullif(p_payload->>'next_contact','')::date;
  update avespet_infra.growth_leads set stage=v_stage,next_contact=v_date,updated_at=now() where id=lead_id returning * into r;
  if not found then raise exception 'Lead not found'; end if;
 elsif p_action='delete' then
  delete from avespet_infra.growth_leads where id=(p_payload->>'id')::uuid returning * into r;
  if not found then raise exception 'Lead not found'; end if;
 elsif p_action<>'list' then raise exception 'Invalid action';
 end if;
 if p_action<>'list' then
 insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
 values(p_actor,'growth_lead_'||p_action,'growth_lead',r.id::text,jsonb_build_object('stage',r.stage));
 end if;
 return jsonb_build_object('rows',(select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc),'[]'::jsonb) from (select * from avespet_infra.growth_leads order by created_at desc limit 200) l),'total',(select count(*) from avespet_infra.growth_leads),'counts',(select coalesce(jsonb_object_agg(stage,n),'{}'::jsonb) from (select stage,count(*) n from avespet_infra.growth_leads group by stage) s),'today',(now() at time zone 'America/Sao_Paulo')::date);
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_growth_summary(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date := (now() at time zone 'America/Sao_Paulo')::date; m date:=date_trunc('month',today::timestamp)::date;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 return jsonb_build_object('generated_at',now(),'month_start',m,
 'accounts',(select count(*) from auth.users),
 'new_month',(select count(*) from auth.users where created_at>=m::timestamp at time zone 'America/Sao_Paulo'),
 'login_30d',(select count(*) from auth.users where last_sign_in_at>=now()-interval '30 days'),
 'profiles',(select count(*) from auth.users u where exists(select 1 from public.perfil_criador p where p.user_id=u.id)),
 'bird_owners',(select count(*) from auth.users u where exists(select 1 from public.aves a where a.user_id=u.id)),
 'profile_and_birds',(select count(*) from auth.users u where exists(select 1 from public.perfil_criador p where p.user_id=u.id) and exists(select 1 from public.aves a where a.user_id=u.id)),
 'views_month',(select sum(total) from public.visitas_diarias where dia between m and today),
 'views_first_day',(select min(dia) from public.visitas_diarias),
 'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',d.day_date,'signups',d.signups) order by d.day_date),'[]'::jsonb) from (select (created_at at time zone 'America/Sao_Paulo')::date as day_date,count(*) as signups from auth.users where created_at>=m::timestamp at time zone 'America/Sao_Paulo' group by 1) d),
 'sources_month',(select coalesce(jsonb_agg(jsonb_build_object('channel',s.channel,'accounts',s.n) order by s.n desc,s.channel),'[]'::jsonb) from (select case when raw_user_meta_data->>'growth_source_v1' in ('instagram','facebook','google','whatsapp','youtube','indicacao','outro') then raw_user_meta_data->>'growth_source_v1' else 'unknown' end as channel,count(*) as n from auth.users where created_at>=m::timestamp at time zone 'America/Sao_Paulo' group by 1) s),
 'cohort_funnel',(with cohort as (
 select u.id,u.email_confirmed_at is not null as confirmed,u.last_sign_in_at is not null as signed_in,
 exists(select 1 from public.perfil_criador p where p.user_id=u.id) as profile,
 exists(select 1 from public.aves a where a.user_id=u.id) as birds
 from auth.users u where u.created_at>=m::timestamp at time zone 'America/Sao_Paulo'
 ) select jsonb_build_object('accounts',count(*),'confirmed',count(*) filter(where confirmed),'signed_in',count(*) filter(where confirmed and signed_in),'profiles',count(*) filter(where confirmed and signed_in and profile),'birds',count(*) filter(where confirmed and signed_in and profile and birds)) from cohort),
 'engagement',(with base as (
 select u.id,u.email_confirmed_at,a.last_seen_at,greatest(u.last_sign_in_at,a.last_seen_at) as last_activity
 from auth.users u left join public.email_user_activity a on a.user_id=u.id
 where not exists(select 1 from public.master_admins m where m.user_id=u.id)
 ) select jsonb_build_object('accounts',count(*),'active_7d',count(*) filter(where last_activity>=now()-interval '7 days'),'active_30d',count(*) filter(where last_activity>=now()-interval '30 days'),'inactive_8_30',count(*) filter(where last_activity<now()-interval '7 days' and last_activity>=now()-interval '30 days'),'inactive_31plus',count(*) filter(where last_activity<now()-interval '30 days'),'no_activity',count(*) filter(where last_activity is null),'unconfirmed',count(*) filter(where email_confirmed_at is null),'instrumented',count(*) filter(where last_seen_at is not null)) from base),
 'subscription_overview',(with eligible as (select u.id from auth.users u where not exists(select 1 from public.master_admins m where m.user_id=u.id)), current_records as (select s.* from public.creator_subscriptions s join eligible e on e.id=s.user_id where s.status in ('active','trialing') and s.starts_at<=now() and (s.ends_at is null or s.ends_at>now()))
 select jsonb_build_object('accounts', (select count(*) from eligible),'current_accounts',(select count(distinct user_id) from current_records),'without_current_record',(select count(*) from eligible e where not exists(select 1 from current_records s where s.user_id=e.id)) ,'active_overrides',(select count(*) from public.creator_entitlement_overrides o join eligible e on e.id=o.user_id where o.expires_at is null or o.expires_at>now()),'by_status',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select s.status,count(*) n from public.creator_subscriptions s join eligible e on e.id=s.user_id group by s.status) x),'by_plan',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'name',p.name,'is_free',p.is_free,'is_active',p.is_active,'max_birds',p.max_birds,'accounts', (select count(distinct user_id) from current_records s where s.plan_id=p.id)) order by p.sort_order),'[]'::jsonb) from public.platform_plans p))),
 'finance',(select jsonb_build_object(
 'campaign_revenue_confirmed_cents',coalesce(sum(o.contracted_cents) filter(where o.payment_confirmed_at is not null),0),
 'campaign_confirmed_orders',count(*) filter(where o.payment_confirmed_at is not null),
 'campaign_confirmed_this_month_cents',coalesce(sum(o.contracted_cents) filter(where o.payment_confirmed_at >=m::timestamp at time zone 'America/Sao_Paulo'),0),
 'orders_without_confirmation',count(*) filter(where o.payment_confirmed_at is null),
 'request_count',(select count(*) from public.solicitacoes_campanhas_aves),
 'requests_without_value',(select count(*) from public.solicitacoes_campanhas_aves where catalog_price_cents is null and valor is null),
 'subscription_mrr_cents',null,
 'subscription_mrr_reason','Não há faturas nem confirmação de recebimentos recorrentes integradas',
 'subscription_payments_integrated',false,
 'campaign_payments_manually_confirmed',true
 ) from public.campaign_order_operations o),
 'subscription_records',(select count(*) from public.creator_subscriptions),
 'paid_plan_records',(select count(*) from public.creator_subscriptions s join public.platform_plans p on p.id=s.plan_id where not p.is_free),
 'plans',(select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name,'is_free',is_free,'is_active',is_active) order by sort_order),'[]'::jsonb) from public.platform_plans));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_alert_settings(p_actor uuid, p_recipient text DEFAULT NULL::text, p_enabled boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg avespet_infra.dispatch_config%rowtype;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_recipient is not null or p_enabled is not null then
  if p_recipient is null or p_enabled is null or length(p_recipient)>254 or p_recipient !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$' then raise exception 'Invalid configuration'; end if;
  update avespet_infra.dispatch_config set recipient=lower(trim(p_recipient)),enabled=p_enabled where singleton;
  insert into public.master_audit_log(actor_user_id,action,resource_type,metadata)
  values(p_actor,'infra_alert_settings_updated','platform',jsonb_build_object('enabled',p_enabled));
 end if;
 select * into cfg from avespet_infra.dispatch_config where singleton;
 return jsonb_build_object('enabled',cfg.enabled,'recipient',cfg.recipient,'recent',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select metric,level,pct,status,created_at from avespet_infra.alert_outbox order by created_at desc limit 20) x),'[]'::jsonb));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_budget(p_actor uuid, p_save jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m date:=date_trunc('month',now() at time zone 'America/Sao_Paulo')::date;
 v avespet_infra.monthly_budget%rowtype; k text; f jsonb; c jsonb; b bigint; total_f bigint; total_c bigint;
 keys text[]:=array['supabase','vercel','gemini','resend','other'];
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_save is not null then
  if jsonb_typeof(p_save) is distinct from 'object' or p_save->>'month_start' is distinct from m::text then raise exception 'Invalid month'; end if;
  if jsonb_typeof(p_save->'budget_cents') is distinct from 'number' or (p_save->>'budget_cents') !~ '^[0-9]{1,9}$' then raise exception 'Invalid budget'; end if;
  b:=(p_save->>'budget_cents')::bigint;
  if b<1 or b>100000000 then raise exception 'Invalid budget'; end if;
  f:=p_save->'forecasts';c:=p_save->'confirmed';
  if jsonb_typeof(f) is distinct from 'object' or jsonb_typeof(c) is distinct from 'object' then raise exception 'Invalid entries'; end if;
  if (select count(*) from jsonb_object_keys(f))<>5 or (select count(*) from jsonb_object_keys(c))<>5 then raise exception 'Invalid entries'; end if;
  foreach k in array keys loop
   if not (f?k and c?k) then raise exception 'Missing entry'; end if;
   if f->k<>'null'::jsonb and (jsonb_typeof(f->k)<>'number' or (f->>k)!~'^[0-9]{1,8}$') then raise exception 'Invalid forecast'; end if;
   if c->k<>'null'::jsonb and (jsonb_typeof(c->k)<>'number' or (c->>k)!~'^[0-9]{1,8}$') then raise exception 'Invalid confirmed cost'; end if;
  end loop;
  insert into avespet_infra.monthly_budget(month_start,budget_cents,forecasts,confirmed)
  values(m,b,f,c) on conflict(month_start) do update set budget_cents=excluded.budget_cents,forecasts=excluded.forecasts,confirmed=excluded.confirmed,updated_at=now();
  insert into public.master_audit_log(actor_user_id,action,resource_type,resource_id,metadata)
  values(p_actor,'infra_budget_saved','infra_budget',m::text,jsonb_build_object('budget_cents',b,'forecasts',f,'confirmed',c));
 end if;
 select * into v from avespet_infra.monthly_budget where month_start=m;
 if not found then return jsonb_build_object('month_start',m,'configured',false); end if;
 select sum(value::bigint) into total_f from jsonb_each_text(v.forecasts) where value is not null;
 select sum(value::bigint) into total_c from jsonb_each_text(v.confirmed) where value is not null;
 return to_jsonb(v)||jsonb_build_object('configured',true,'forecast_total_cents',total_f,'confirmed_total_cents',total_c,
 'forecast_complete',(select count(value)=5 from jsonb_each_text(v.forecasts)),
 'confirmed_complete',(select count(value)=5 from jsonb_each_text(v.confirmed)));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_claim_alert()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare item avespet_infra.alert_outbox%rowtype;
begin
 select * into item from avespet_infra.alert_outbox where status='pending' order by created_at for update skip locked limit 1;
 if not found then return null; end if;
 update avespet_infra.alert_outbox set status='sending',attempted_at=now() where id=item.id;
 return to_jsonb(item);
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_dispatch_config(p_digest text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'enabled', cfg.enabled,
    'recipient', cfg.recipient,
    'recipients', coalesce((
      select jsonb_agg(r.email order by r.email)
      from (
        select distinct lower(btrim(u.email)) as email
        from public.master_admins m
        join auth.users u on u.id = m.user_id
        where u.email is not null
          and btrim(u.email) <> ''
          and u.email ~ '^[^[:space:]@,;]+@[^[:space:]@,;]+[.][^[:space:]@,;]+$'
      ) r
    ), '[]'::jsonb)
  )
  from avespet_infra.dispatch_config cfg
  where cfg.singleton
    and cfg.scheduler_sha256 = p_digest
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_email_summary(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; month_start timestamptz := date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'; day_start timestamptz := date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 with events as (
 select 'approval'::text as category,status,provider_id,created_at,sent_at as accepted_at from public.aves_perdidas_emails_aprovacao
 union all select 'reengagement',status,provider_id,created_at,sent_at from public.email_reengagement_delivery
 union all select 'infra',status,provider_id,created_at,attempted_at from avespet_infra.alert_outbox
 ), accepted as (
 select distinct on(provider_id) provider_id,category,accepted_at from events
 where status='sent' and provider_id is not null and provider_id<>'' and accepted_at is not null
 order by provider_id,accepted_at,category
 ), categories as (select unnest(array['approval','reengagement','infra']) as category)
 select jsonb_build_object('zone','America/Sao_Paulo','scope','partial_local_records',
 'accepted_today',(select count(*) from accepted where accepted_at>=day_start),
 'accepted_month',(select count(*) from accepted where accepted_at>=month_start),
 'failed_month',(select count(*) from events where status='failed' and created_at>=month_start),
 'uncertain_month',(select count(*) from events where status='uncertain' and created_at>=month_start),
 'categories',(select jsonb_agg(jsonb_build_object('category',c.category,'accepted_month',(select count(*) from accepted a where a.category=c.category and a.accepted_at>=month_start),'failed_month',(select count(*) from events e where e.category=c.category and e.status='failed' and e.created_at>=month_start)) order by c.category) from categories c),
 'daily',(select coalesce(jsonb_agg(to_jsonb(d) order by d.day_date),'[]'::jsonb) from (select (accepted_at at time zone 'America/Sao_Paulo')::date as day_date,count(*) as accepted from accepted where accepted_at>=day_start-interval '29 days' group by 1) d)) into result;
 return result;
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_finish_alert(p_id uuid, p_status text, p_provider_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_status not in ('sent','failed','uncertain') then raise exception 'Invalid status'; end if;
 update avespet_infra.alert_outbox set status=p_status,provider_id=left(p_provider_id,100) where id=p_id and status='sending';
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_health_summary(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 return jsonb_build_object('collected_at',now(),'interval_minutes',15,'scope','internal_http_probes','targets',(
 select jsonb_agg(jsonb_build_object('target',t.target,'latest',(select to_jsonb(h)-'request_id'-'id' from avespet_infra.health_checks h where h.target=t.target and h.outcome<>'pending' order by h.requested_at desc limit 1),
 'checks_24h',(select count(*) from avespet_infra.health_checks h where h.target=t.target and h.requested_at>=now()-interval '24 hours' and h.outcome in ('ok','failed')),
 'ok_24h',(select count(*) from avespet_infra.health_checks h where h.target=t.target and h.requested_at>=now()-interval '24 hours' and h.outcome='ok'),
 'unknown_24h',(select count(*) from avespet_infra.health_checks h where h.target=t.target and h.requested_at>=now()-interval '24 hours' and h.outcome in ('unknown','pending')),
 'avg_ms_24h',(select round(avg(elapsed_ms)) from avespet_infra.health_checks h where h.target=t.target and h.requested_at>=now()-interval '24 hours' and h.outcome='ok'),
 'recent',(select coalesce(jsonb_agg(to_jsonb(r)-'request_id'-'id' order by r.requested_at desc),'[]'::jsonb) from (select * from avespet_infra.health_checks h where h.target=t.target and h.outcome<>'pending' order by requested_at desc limit 12) r)
 ) order by t.target) from (values ('site'),('auth_gateway'),('rest_gateway')) t(target)));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_ia_record(p_model text, p_outcome text, p_input integer DEFAULT NULL::integer, p_output integer DEFAULT NULL::integer, p_thinking integer DEFAULT NULL::integer, p_total integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if length(p_model)>100 or p_model is null or p_model !~ '^[a-zA-Z0-9._-]+$' then raise exception 'Invalid model'; end if;
 if least(p_input,p_output,p_thinking,p_total)<0 or greatest(p_input,p_output,p_thinking,p_total)>10000000 then raise exception 'Invalid token count'; end if;
 insert into avespet_infra.ia_daily(day,model,outcome,calls,metered_calls,input_tokens,output_tokens,thinking_tokens,total_tokens)
 values((now() at time zone 'America/Los_Angeles')::date,p_model,p_outcome,1,case when p_total is not null then 1 else 0 end,coalesce(p_input,0),coalesce(p_output,0),coalesce(p_thinking,0),coalesce(p_total,0))
 on conflict(day,model,outcome) do update set calls=ia_daily.calls+1,metered_calls=ia_daily.metered_calls+excluded.metered_calls,input_tokens=ia_daily.input_tokens+excluded.input_tokens,output_tokens=ia_daily.output_tokens+excluded.output_tokens,thinking_tokens=ia_daily.thinking_tokens+excluded.thinking_tokens,total_tokens=ia_daily.total_tokens+excluded.total_tokens;
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_ia_summary(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date :=(now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 return jsonb_build_object('day',today,'zone','America/Los_Angeles',
 'reserved_today',coalesce((select quantidade from public.avespet_ia_consumo where escopo='global' and janela='d:'||today::text),0),
 'reserved_month',coalesce((select sum(quantidade) from public.avespet_ia_consumo where escopo='global' and janela like 'd:'||to_char(today,'YYYY-MM')||'-%'),0),
 'limit_today',(select limite_global_dia from public.avespet_ia_config where id),
 'limit_minute',(select limite_global_minuto from public.avespet_ia_config where id),
 'first_day',(select min(day) from avespet_infra.ia_daily),
 'rows',coalesce((select jsonb_agg(to_jsonb(d) order by d.day desc) from avespet_infra.ia_daily d where d.day>=today-30),'[]'::jsonb));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_monthly_report(p_actor uuid, p_month date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare current_month date:=date_trunc('month',now() at time zone 'America/Sao_Paulo')::date;
 m date:=coalesce(p_month,current_month); next_month date; start_br timestamptz; end_br timestamptz;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 if extract(day from m)<>1 or m>current_month or m<current_month-interval '23 months' then raise exception 'Invalid month'; end if;
 next_month:=(m+interval '1 month')::date;
 start_br:=m::timestamp at time zone 'America/Sao_Paulo'; end_br:=next_month::timestamp at time zone 'America/Sao_Paulo';
 return jsonb_build_object('month_start',m,'current_month',current_month,'generated_at',now(),
 'snapshot',(select to_jsonb(s) from avespet_infra.samples s where collected_at>=start_br and collected_at<end_br order by collected_at desc limit 1),
 'snapshot_first',(select to_jsonb(s) from avespet_infra.samples s where collected_at>=start_br and collected_at<end_br order by collected_at limit 1),
 'sample_count',(select count(*) from avespet_infra.samples where collected_at>=start_br and collected_at<end_br),
 'new_accounts_currently_present',(select count(*) from auth.users where created_at>=start_br and created_at<end_br),
 'traffic',(select jsonb_build_object('views',sum(total),'days',count(distinct dia),'routes',count(distinct caminho),'first_day',min(dia),'last_day',max(dia)) from public.visitas_diarias where dia>=m and dia<next_month),
 'ia',(select jsonb_build_object('first_day',min(day),'last_day',max(day),'responses',sum(calls) filter(where outcome='success'),'provider_calls',sum(calls) filter(where outcome in ('success','empty','provider_error','provider_limit','network')),'metered_calls',sum(metered_calls),'tokens_total',case when sum(metered_calls)>0 then sum(total_tokens) end,'failures',sum(calls) filter(where outcome in ('empty','provider_error','provider_limit','network'))) from avespet_infra.ia_daily where day>=m and day<next_month),
 'ia_reserved',(select sum(quantidade) from public.avespet_ia_consumo where escopo='global' and janela like 'd:'||to_char(m,'YYYY-MM')||'-%'),
 'email',(with events as (
 select status,provider_id,created_at,sent_at as accepted_at from public.aves_perdidas_emails_aprovacao
 union all select status,provider_id,created_at,sent_at from public.email_reengagement_delivery
 union all select status,provider_id,created_at,attempted_at from avespet_infra.alert_outbox
 ), accepted as (select distinct on(provider_id) provider_id,accepted_at from events where status='sent' and provider_id is not null and provider_id<>'' and accepted_at is not null order by provider_id,accepted_at)
 select jsonb_build_object('accepted',(select count(*) from accepted where accepted_at>=start_br and accepted_at<end_br),'failed',(select count(*) from events where status='failed' and created_at>=start_br and created_at<end_br))),
 'health',(select coalesce(jsonb_agg(to_jsonb(h) order by h.target),'[]'::jsonb) from (select target,count(*) filter(where outcome in ('ok','failed')) as measured,count(*) filter(where outcome='ok') as successful,count(*) filter(where outcome in ('unknown','pending')) as unknown,min(requested_at) as first_probe,max(requested_at) as last_probe from avespet_infra.health_checks where requested_at>=start_br and requested_at<end_br group by target) h),
 'budget',(select to_jsonb(b)||jsonb_build_object('forecast_total_cents',(select sum(value::bigint) from jsonb_each_text(b.forecasts) where value is not null),'confirmed_total_cents',(select sum(value::bigint) from jsonb_each_text(b.confirmed) where value is not null),'forecast_complete',(select count(value)=5 from jsonb_each_text(b.forecasts)),'confirmed_complete',(select count(value)=5 from jsonb_each_text(b.confirmed))) from avespet_infra.monthly_budget b where b.month_start=m));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_snapshot(p_refresh boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_refresh and not exists(select 1 from avespet_infra.samples where collected_at > now()-interval '5 minutes') then
    if pg_catalog.pg_try_advisory_xact_lock(73919213) then
      if not exists(select 1 from avespet_infra.samples where collected_at > now()-interval '5 minutes') then
        perform avespet_infra.collect();
      end if;
    end if;
  end if;
  return jsonb_build_object('latest',(select to_jsonb(s) from avespet_infra.samples s order by collected_at desc limit 1),
    'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.collected_at) from (
      select distinct on ((collected_at at time zone 'America/Sao_Paulo')::date) *
      from avespet_infra.samples where collected_at >= now()-interval '30 days'
      order by (collected_at at time zone 'America/Sao_Paulo')::date, collected_at desc
    ) h),'[]'::jsonb));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_infra_traffic_summary(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date := (now() at time zone 'America/Sao_Paulo')::date; month_start date := date_trunc('month',today::timestamp)::date;
begin
 if not exists(select 1 from public.master_admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501'; end if;
 return jsonb_build_object(
 'zone','America/Sao_Paulo','scope','instrumented_pageviews','day',today,
 'first_day',(select min(dia) from public.visitas_diarias),
 'today',coalesce((select sum(total) from public.visitas_diarias where dia=today),0),
 'month',coalesce((select sum(total) from public.visitas_diarias where dia between month_start and today),0),
 'last_30_days',coalesce((select sum(total) from public.visitas_diarias where dia between today-29 and today),0),
 'routes',coalesce((select count(distinct caminho) from public.visitas_diarias where dia between month_start and today),0),
 'top_routes',coalesce((select jsonb_agg(to_jsonb(r) order by r.views desc,r.route) from (select caminho as route,sum(total) as views from public.visitas_diarias where dia between month_start and today group by caminho order by views desc,caminho limit 10) r),'[]'::jsonb),
 'daily',coalesce((select jsonb_agg(to_jsonb(d) order by d.day_date) from (select dia as day_date,sum(total) as views from public.visitas_diarias where dia between today-29 and today group by dia) d),'[]'::jsonb));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.master_notifications_infra_alerts()
 RETURNS TABLE(id uuid, metric text, level integer, pct numeric, status text, created_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'avespet_infra'
AS $function$
  select a.id, a.metric, a.level, a.pct, a.status, a.created_at
  from avespet_infra.alert_outbox a
  where a.status in ('pending','failed','uncertain')
    and a.created_at >= now() - interval '30 days'
  order by a.created_at desc
  limit 100;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.notificar_achado_anilha()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin record;
  v_mensagem_admin text;
begin
  v_mensagem_admin :=
    'Anilha ' || coalesce(nullif(new.anilha_buscada, ''), '(não informada)') ||
    '. Pessoa que encontrou: ' || coalesce(nullif(new.nome_encontrador, ''), '(não informado)') ||
    '. Abra Achados por Anilha para consultar os contatos e possíveis titulares.';

  if tg_op = 'INSERT' then
    for v_admin in select user_id from public.admins loop
      insert into public.notificacoes(user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
      values(v_admin.user_id,'admin','ave_encontrada','Nova ave encontrada',v_mensagem_admin,
        'achado_anilha',new.id,'achado-admin:'||new.id::text||':'||v_admin.user_id::text)
      on conflict (chave_evento) do nothing;
    end loop;
  elsif tg_op = 'UPDATE' and new.owner_user_id is distinct from old.owner_user_id and new.owner_user_id is not null then
    for v_admin in select user_id from public.admins loop
      insert into public.notificacoes(user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
      values(v_admin.user_id,'admin','possivel_titular_localizado','Possível titular localizado',v_mensagem_admin,
        'achado_anilha',new.id,'achado-admin-titular:'||new.id::text||':'||new.owner_user_id::text||':'||v_admin.user_id::text)
      on conflict (chave_evento) do nothing;
    end loop;
  end if;

  if new.owner_user_id is not null
     and (tg_op = 'INSERT' or new.owner_user_id is distinct from old.owner_user_id) then
    insert into public.notificacoes(user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
    values(new.owner_user_id,'cliente','ave_identificada','Possível identificação da sua ave',
      'Recebemos um registro de ave encontrada com a anilha informada no seu anúncio. A equipe Avespet fará a intermediação.',
      'achado_anilha',new.id,'achado-cliente:'||new.id::text||':'||new.owner_user_id::text)
    on conflict (chave_evento) do nothing;
  end if;
  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.notificar_eventos_anuncios()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin record;
  v_nome text;
  v_mensagem text;
begin
  v_nome := coalesce(nullif(new.data->>'nomeAve',''), 'Ave sem nome');
  if new.status = 'pendente'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    v_mensagem := 'O criador enviou o anúncio de ' || v_nome || ' e ele aguarda sua aprovação.';
    for v_admin in select user_id from public.admins loop
      insert into public.notificacoes
        (user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
      values
        (v_admin.user_id,'admin','anuncio_pendente','Anúncio aguardando aprovação',
         v_mensagem,'anuncio',new.id,'anuncio-admin:'||new.id::text||':'||v_admin.user_id::text)
      on conflict (chave_evento) do nothing;
    end loop;
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('aprovado','rejeitado') then
    insert into public.notificacoes
      (user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
    values
      (new.user_id,'cliente',
       case when new.status = 'aprovado' then 'anuncio_aprovado' else 'anuncio_rejeitado' end,
       case when new.status = 'aprovado' then 'Seu anúncio foi aprovado' else 'Seu anúncio não foi aprovado' end,
       case when new.status = 'aprovado'
         then 'Seu anúncio de ' || v_nome || ' foi aprovado e já pode aparecer na vitrine.'
         else 'Seu anúncio de ' || v_nome || ' foi rejeitado. Acesse seus anúncios para conferir e ajustar as informações.'
       end,
       'anuncio',new.id,'anuncio-criador:'||new.id::text||':'||new.status)
    on conflict (chave_evento) do nothing;
  end if;
  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.notificar_novo_anuncio_ave_perdida()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_admin record;
begin
  if new.status = 'pendente' and
     (tg_op = 'INSERT' or old.status is distinct from new.status) then
    for v_admin in select user_id from public.admins loop
      insert into public.notificacoes
        (user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
      values
        (v_admin.user_id,'admin','anuncio_ave_perdida_pendente','Novo anúncio de ave perdida',
         'Um anúncio de ave perdida foi enviado e aguarda análise da administração.',
         'anuncio_ave_perdida',new.id,
         'anuncio-pendente-admin:'||new.id::text||':'||v_admin.user_id::text)
      on conflict (chave_evento) do nothing;
    end loop;
  end if;
  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.notificar_status_anuncio_ave_perdida()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_titulo text;v_mensagem text;
begin
 if new.user_id is null or new.status is not distinct from old.status then return new;end if;
 if new.status='aprovado' then
   v_titulo:='Seu anúncio foi aprovado';v_mensagem:='Seu anúncio de ave perdida foi aprovado e já pode ser consultado na plataforma.';
 elsif new.status='rejeitado' then
   v_titulo:='Seu anúncio precisa de ajustes';v_mensagem:='A administração analisou seu anúncio. Entre na sua conta para verificar a atualização.';
 elsif new.status='encerrado' then
   v_titulo:='Anúncio encerrado';v_mensagem:='O status do seu anúncio de ave perdida foi atualizado pela administração.';
 elsif new.status='reencontrado' then
   v_titulo:='Que alegria! Sua ave foi reencontrada 💚';
   v_mensagem:='O reencontro foi registrado com sucesso. Seu anúncio seguirá visível na seção de aves perdidas, identificado como reencontrado.';
 else return new; end if;
 insert into public.notificacoes(user_id,audience,tipo,titulo,mensagem,referencia_tipo,referencia_id,chave_evento)
 values(new.user_id,'cliente','status_anuncio_ave_perdida',v_titulo,v_mensagem,
 'anuncio_ave_perdida',new.id,'anuncio-status:'||new.id::text||':'||new.status)
 on conflict(chave_evento) do nothing;
 return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.platform_feature_access(p_user uuid, p_feature text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare enforced boolean; special jsonb; plan_features jsonb; plan_name text;
begin
 if p_user is null then return pg_catalog.jsonb_build_object('allowed',false,'reason','unauthenticated'); end if;
 if p_feature in ('basic_profile','basic_bird_management','basic_ads','lost_bird_reporting') then
  return pg_catalog.jsonb_build_object('allowed',true,'reason','basic');
 end if;
 if p_feature='avespet_ia' then return pg_catalog.jsonb_build_object('allowed',public.avespet_ia_tem_acesso(p_user,false),'reason','ia_policy'); end if;
 select enforcement_enabled into enforced from public.platform_feature_rollout where feature_key=p_feature;
 if not found then return pg_catalog.jsonb_build_object('allowed',false,'reason','unknown_feature'); end if;
 if not enforced then return pg_catalog.jsonb_build_object('allowed',true,'reason','launch'); end if;
 select feature_overrides->p_feature into special from public.creator_entitlement_overrides
 where user_id=p_user and (expires_at is null or expires_at>pg_catalog.now())
 and feature_overrides ? p_feature order by updated_at desc limit 1;
 if special in ('true'::jsonb,'false'::jsonb) then
  return pg_catalog.jsonb_build_object('allowed',special='true'::jsonb,'reason','override');
 end if;
 select p.features,p.name into plan_features,plan_name from public.creator_subscriptions s
 join public.platform_plans p on p.id=s.plan_id
 where s.user_id=p_user and s.status in ('active','trialing') and s.starts_at<=pg_catalog.now()
 and (s.ends_at is null or s.ends_at>pg_catalog.now()) and s.canceled_at is null and p.is_active
 order by s.starts_at desc,s.created_at desc,s.id desc limit 1;
 if not found then select features,name into plan_features,plan_name from public.platform_plans where code='free' and is_active and is_free; end if;
 return pg_catalog.jsonb_build_object('allowed',coalesce(plan_features->p_feature='true'::jsonb,false),'reason','plan','plan',plan_name);
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.proteger_proprietario_master()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.papel = 'owner' then
    if tg_op = 'DELETE' then raise exception 'Proprietario protegido'; end if;
    if new.papel is distinct from old.papel or new.user_id is distinct from old.user_id then
      raise exception 'Proprietario protegido';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.proteger_status_anuncio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.admins WHERE user_id = auth.uid()
  ) THEN
    IF TG_OP = 'INSERT' AND NEW.user_id = auth.uid() THEN
      NEW.status := 'aprovado';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pendente';
  ELSE
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.record_lost_bird_support_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_type text;v_summary text;
begin
 if TG_OP='INSERT' then
   v_type:='created'; v_summary:='Anúncio cadastrado';
 elsif new.status is distinct from old.status then
   v_type:='moderated';
   v_summary:=case new.status
    when 'aprovado' then 'Anúncio aprovado'
    when 'pendente' then 'Anúncio enviado para análise'
    when 'rejeitado' then 'Anúncio não aprovado'
    when 'encerrado' then 'Busca encerrada'
    when 'reencontrado' then 'Reencontro confirmado pelo tutor'
    else 'Situação do anúncio atualizada' end;
 elsif new.data is distinct from old.data then
   v_type:='ad_updated';v_summary:='Informações da ave atualizadas';
 else return new; end if;
 insert into public.master_support_events(source,source_id,event_type,summary,actor_user_id,details)
 values ('perdida',new.id,v_type,v_summary,(select auth.uid()),
   pg_catalog.jsonb_build_object('status',new.status));
 return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.registrar_achado_anilha(p_anilha text, p_nome text, p_telefone text, p_mensagem text, p_endereco text DEFAULT ''::text, p_foto text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_anilha text := pg_catalog.btrim(COALESCE(p_anilha, ''));
  v_nome text := pg_catalog.btrim(COALESCE(p_nome, ''));
  v_telefone text := pg_catalog.btrim(COALESCE(p_telefone, ''));
  v_mensagem text := pg_catalog.btrim(COALESCE(p_mensagem, ''));
  v_endereco text := pg_catalog.btrim(COALESCE(p_endereco, ''));
  v_foto text := COALESCE(p_foto, '');
  v_owner uuid;
  v_nome_ave text;
BEGIN
  IF pg_catalog.char_length(v_anilha) > 100 THEN
    RAISE EXCEPTION 'Anilha inválida.';
  END IF;
  IF v_nome = '' OR pg_catalog.char_length(v_nome) > 120 THEN
    RAISE EXCEPTION 'Nome inválido.';
  END IF;
  IF v_telefone = '' OR pg_catalog.char_length(v_telefone) > 30 THEN
    RAISE EXCEPTION 'Telefone inválido.';
  END IF;
  IF pg_catalog.char_length(v_mensagem) > 2000 THEN
    RAISE EXCEPTION 'Mensagem muito longa.';
  END IF;
  IF pg_catalog.char_length(v_endereco) > 500 THEN
    RAISE EXCEPTION 'Endereço muito longo.';
  END IF;
  IF pg_catalog.char_length(v_foto) > 1000000 THEN
    RAISE EXCEPTION 'Imagem muito grande.';
  END IF;

  IF v_anilha <> '' THEN
    SELECT a.user_id, a.data ->> 'nome'
      INTO v_owner, v_nome_ave
    FROM public.aves AS a
    WHERE pg_catalog.strpos(
      pg_catalog.lower(COALESCE(a.data ->> 'anilha', '')),
      pg_catalog.lower(v_anilha)
    ) > 0
    LIMIT 1;
  END IF;

  INSERT INTO public.achados_anilha (
    anilha_buscada,
    nome_encontrador,
    telefone_encontrador,
    mensagem,
    endereco,
    foto,
    owner_user_id,
    ave_nome
  )
  VALUES (
    CASE WHEN v_anilha = '' THEN 'SEM ANILHA' ELSE v_anilha END,
    v_nome,
    v_telefone,
    v_mensagem,
    NULLIF(v_endereco, ''),
    NULLIF(v_foto, ''),
    v_owner,
    v_nome_ave
  );
END;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.registrar_avistamento_vinculado(p_id uuid, p_nome text, p_telefone text, p_local text, p_mensagem text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.anuncios_aves_perdidas%rowtype; n text:=btrim(coalesce(p_nome,'')); t text:=btrim(coalesce(p_telefone,'')); l text:=btrim(coalesce(p_local,'')); m text:=btrim(coalesce(p_mensagem,''));
begin
 if char_length(n) not between 2 and 120 or char_length(t) not between 8 and 30 or char_length(regexp_replace(t,'[^0-9]','','g')) not between 8 and 15 or char_length(l) not between 3 and 500 or char_length(m)>1800 then raise exception 'Revise os dados do avistamento.';end if;
 select * into a from public.anuncios_aves_perdidas where id=p_id and status='aprovado' for share;
 if not found then raise exception 'Busca indisponível ou encerrada.';end if;
 -- Limita repetição imediata por telefone e anúncio; não retorna dados do responsável.
 perform pg_advisory_xact_lock(hashtextextended(p_id::text||regexp_replace(t,'[^0-9]','','g'),0));
 if exists(select 1 from public.achados_anilha h where h.anuncio_perdido_id=p_id and regexp_replace(h.telefone_encontrador,'[^0-9]','','g')=regexp_replace(t,'[^0-9]','','g') and h.criado_em>now()-interval '2 minutes') then raise exception 'Aviso recente já registrado. Aguarde antes de reenviar.';end if;
 insert into public.achados_anilha(anuncio_perdido_id,anilha_buscada,nome_encontrador,telefone_encontrador,mensagem,endereco,owner_user_id,ave_nome)
 values(p_id,'AVISTAMENTO',n,t,'Avistamento vinculado à busca '||p_id::text||E'\n'||m,l,a.user_id,coalesce(a.data->>'nomeAve',a.data->>'especie','Ave perdida'));
end $function$


-- ========================================

CREATE OR REPLACE FUNCTION public.registrar_visita(p_caminho text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caminho text := pg_catalog.left(COALESCE(p_caminho, ''), 200);
BEGIN
  IF v_caminho NOT IN ('/', '/guias', '/videos', '/aves-a-venda', '/achei-uma-ave')
     AND NOT EXISTS (
       SELECT 1
       FROM public.artigos AS a
       WHERE a.publicado
         AND '/guias/' || a.slug = v_caminho
     ) THEN
    RETURN;
  END IF;

  INSERT INTO public.visitas_diarias (dia, caminho, total)
  VALUES (
    (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date,
    v_caminho,
    1
  )
  ON CONFLICT (dia, caminho)
  DO UPDATE SET total = public.visitas_diarias.total + 1;
END;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.set_email_news_opt_in(wants_emails boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  if uid is null or wants_emails is null then
    raise exception 'Sessão e escolha explícita são obrigatórias';
  end if;
  insert into public.email_news_preferences
    (user_id,opted_in,consented_at,opted_out_at,consent_source)
  values
    (uid,wants_emails,case when wants_emails then now() else null end,
     case when wants_emails then null else now() end,'perfil_criador')
  on conflict (user_id) do update set
    opted_in = excluded.opted_in,
    consented_at = case when excluded.opted_in then now() else public.email_news_preferences.consented_at end,
    opted_out_at = case when excluded.opted_in then null else now() end,
    consent_source = 'perfil_criador',updated_at = now();
  return wants_emails;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.support_ticket_after_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ticket public.support_tickets%rowtype;
  v_master record;
  v_first_message boolean;
  v_event_key text;
begin
  update public.support_tickets
  set last_message_at = new.created_at,
      last_message_by = case when new.author_type = 'support' then 'suporte' else 'criador' end,
      creator_unread = (new.author_type = 'support'),
      support_unread = (new.author_type = 'creator'),
      status = case when new.author_type = 'support' then 'aguardando_criador' else 'aberto' end,
      updated_at = now()
  where id = new.ticket_id
  returning * into v_ticket;

  select count(*) = 1 into v_first_message
  from public.support_ticket_messages
  where ticket_id = new.ticket_id;

  if new.author_type = 'creator' then
    for v_master in select user_id from public.master_admins loop
      v_event_key := 'support-chat:admin:' || v_ticket.id::text || ':' || v_master.user_id::text;
      insert into public.notificacoes(
        user_id, audience, tipo, titulo, mensagem,
        referencia_tipo, referencia_id, chave_evento
      ) values (
        v_master.user_id, 'admin', 'support_ticket_message',
        case when v_first_message then 'Novo chamado aberto pelo criador' else 'Nova mensagem no suporte' end,
        case when v_first_message
          then 'Um criador abriu o chamado ' || v_ticket.protocol || '. Acesse a Central de Atendimento para responder.'
          else 'O criador enviou uma nova mensagem no chamado ' || v_ticket.protocol || '.'
        end,
        'support_ticket', v_ticket.id, v_event_key
      )
      on conflict (chave_evento) do update set
        tipo = excluded.tipo, titulo = excluded.titulo, mensagem = excluded.mensagem,
        referencia_tipo = excluded.referencia_tipo, referencia_id = excluded.referencia_id,
        criado_em = now(), lida_em = null, arquivada_em = null;
    end loop;
  elsif new.body <> 'Olá! Seja bem-vindo(a) ao suporte Avespet. Recebemos sua mensagem e nossa equipe responderá assim que possível. Enquanto isso, pode enviar suas dúvidas ou acrescentar mais detalhes por aqui. Estamos à disposição!' then
    v_event_key := 'support-chat:cliente:' || v_ticket.id::text || ':' || v_ticket.user_id::text;
    insert into public.notificacoes(
      user_id, audience, tipo, titulo, mensagem,
      referencia_tipo, referencia_id, chave_evento
    ) values (
      v_ticket.user_id, 'cliente', 'support_ticket_reply',
      'O suporte respondeu seu chamado',
      'A equipe Avespet respondeu ao chamado ' || v_ticket.protocol || '.',
      'support_ticket', v_ticket.id, v_event_key
    )
    on conflict (chave_evento) do update set
      tipo = excluded.tipo, titulo = excluded.titulo, mensagem = excluded.mensagem,
      referencia_tipo = excluded.referencia_tipo, referencia_id = excluded.referencia_id,
      criado_em = now(), lida_em = null, arquivada_em = null;
  end if;
  return new;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.support_ticket_create(p_subject text, p_category text, p_body text, p_creator_name text DEFAULT ''::text, p_creator_email text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_ticket_id uuid;
  v_claims jsonb := auth.jwt();
  v_creator_name text;
  v_creator_email text;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if char_length(trim(coalesce(p_subject,''))) < 4 or char_length(trim(coalesce(p_subject,''))) > 120 then
    raise exception 'Informe um assunto entre 4 e 120 caracteres.';
  end if;
  if p_category not in ('tecnico','financeiro','cadastro','anuncios','outro') then
    raise exception 'Categoria inválida.';
  end if;
  if char_length(trim(coalesce(p_body,''))) < 5 or char_length(trim(coalesce(p_body,''))) > 5000 then
    raise exception 'A mensagem deve ter entre 5 e 5.000 caracteres.';
  end if;

  v_creator_name := left(trim(coalesce(
    v_claims -> 'user_metadata' ->> 'full_name',
    v_claims -> 'user_metadata' ->> 'name',
    ''
  )),120);
  v_creator_email := left(trim(coalesce(v_claims ->> 'email','')),254);

  insert into public.support_tickets(user_id,creator_name,creator_email,subject,category)
  values (v_user,v_creator_name,v_creator_email,trim(p_subject),p_category)
  returning id into v_ticket_id;

  insert into public.support_ticket_messages(ticket_id,author_user_id,author_type,body)
  values (v_ticket_id,v_user,'creator',trim(p_body));

  -- Saudação automática registrada como mensagem da equipe, sem usuário fictício.
  insert into public.support_ticket_messages(ticket_id,author_user_id,author_type,body)
  values (
    v_ticket_id,
    v_user,
    'support',
    'Olá! Seja bem-vindo(a) ao suporte Avespet. Recebemos sua mensagem e nossa equipe responderá assim que possível. Enquanto isso, pode enviar suas dúvidas ou acrescentar mais detalhes por aqui. Estamos à disposição!'
  );

  -- A saudação não deve tirar o chamado da fila de novos atendimentos.
  update public.support_tickets
  set status = 'aberto',
      last_message_by = 'suporte',
      creator_unread = false,
      support_unread = true,
      updated_at = now()
  where id = v_ticket_id;

  return v_ticket_id;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.support_ticket_mark_read(p_ticket_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select user_id into v_owner from public.support_tickets where id = p_ticket_id;
  if not found then raise exception 'Chamado não encontrado.'; end if;

  if v_owner = v_user then
    update public.support_tickets set creator_unread = false where id = p_ticket_id;
  elsif exists (select 1 from public.master_admins m where m.user_id = v_user) then
    update public.support_tickets set support_unread = false where id = p_ticket_id;
  else
    raise exception 'Você não tem acesso a este chamado.';
  end if;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.support_ticket_send_message(p_ticket_id uuid, p_body text, p_as_support boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_ticket public.support_tickets%rowtype;
  v_author_type text;
  v_message_id uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if char_length(trim(coalesce(p_body,''))) < 1 or char_length(trim(coalesce(p_body,''))) > 5000 then
    raise exception 'A mensagem deve ter entre 1 e 5.000 caracteres.';
  end if;

  select * into v_ticket from public.support_tickets where id = p_ticket_id for update;
  if not found then raise exception 'Chamado não encontrado.'; end if;

  if coalesce(p_as_support, false) then
    if not exists (select 1 from public.master_admins m where m.user_id = v_user) then
      raise exception 'Somente a equipe Master pode responder como suporte.';
    end if;
    v_author_type := 'support';
  else
    if v_ticket.user_id <> v_user then
      raise exception 'Somente o criador responsável pode responder como criador.';
    end if;
    v_author_type := 'creator';
  end if;

  insert into public.support_ticket_messages(ticket_id,author_user_id,author_type,body)
  values (p_ticket_id,v_user,v_author_type,trim(p_body))
  returning id into v_message_id;
  return v_message_id;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.support_ticket_set_status(p_ticket_id uuid, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.master_admins m where m.user_id = auth.uid()
  ) then
    raise exception 'Acesso restrito ao Master.';
  end if;
  if p_status not in ('aberto','em_atendimento','aguardando_criador','resolvido') then
    raise exception 'Status inválido.';
  end if;
  update public.support_tickets set status = p_status, updated_at = now()
  where id = p_ticket_id;
  if not found then raise exception 'Chamado não encontrado.'; end if;
end;
$function$


-- ========================================

CREATE OR REPLACE FUNCTION public.vincular_achados_anilha_ao_anuncio_aprovado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_titular uuid;
  v_qtd integer;
  v_anilha text;
begin
  if new.status <> 'aprovado' or new.user_id is null then
    return new;
  end if;
  v_anilha := regexp_replace(upper(coalesce(new.data->>'anilha','')), '[^A-Z0-9]', '', 'g');
  if v_anilha = '' then return new; end if;

  select count(distinct a.user_id), min(a.user_id::text)::uuid
    into v_qtd, v_titular
  from public.anuncios_aves_perdidas a
  where a.status = 'aprovado'
    and a.user_id is not null
    and regexp_replace(upper(coalesce(a.data->>'anilha','')), '[^A-Z0-9]', '', 'g') = v_anilha;

  if v_qtd = 1 then
    update public.achados_anilha h
      set owner_user_id = v_titular,
          ave_nome = coalesce(nullif(new.data->>'nomeAve',''), nullif(new.data->>'nome',''), h.ave_nome)
    where regexp_replace(upper(coalesce(h.anilha_buscada,'')), '[^A-Z0-9]', '', 'g') = v_anilha
      and h.owner_user_id is distinct from v_titular;
  end if;
  return new;
end;
$function$


-- Triggers
-- Atenção: endpoints que apontavam para produção foram neutralizados para <DEV_PROJECT_REF>.
-- O arquivo é registro fiel com esta substituição deliberada e NÃO deve ser executado diretamente.
CREATE TRIGGER trg_notificar_achado_anilha AFTER INSERT OR UPDATE OF owner_user_id ON achados_anilha FOR EACH ROW EXECUTE FUNCTION notificar_achado_anilha();

CREATE TRIGGER trg_notificar_eventos_anuncios AFTER INSERT OR UPDATE OF status ON anuncios FOR EACH ROW EXECUTE FUNCTION notificar_eventos_anuncios();

CREATE TRIGGER trg_proteger_status_anuncio BEFORE INSERT OR UPDATE ON anuncios FOR EACH ROW EXECUTE FUNCTION proteger_status_anuncio();

CREATE TRIGGER trg_lost_bird_support_event AFTER INSERT OR UPDATE ON anuncios_aves_perdidas FOR EACH ROW EXECUTE FUNCTION record_lost_bird_support_event();

CREATE TRIGGER trg_notificar_novo_anuncio_ave_perdida AFTER INSERT OR UPDATE OF status ON anuncios_aves_perdidas FOR EACH ROW EXECUTE FUNCTION notificar_novo_anuncio_ave_perdida();

CREATE TRIGGER trg_notificar_status_anuncio_ave_perdida AFTER UPDATE OF status ON anuncios_aves_perdidas FOR EACH ROW EXECUTE FUNCTION notificar_status_anuncio_ave_perdida();

CREATE TRIGGER trg_vincular_achados_anilha_anuncio_aprovado AFTER INSERT OR UPDATE OF status, data, user_id ON anuncios_aves_perdidas FOR EACH ROW EXECUTE FUNCTION vincular_achados_anilha_ao_anuncio_aprovado();

CREATE TRIGGER proteger_proprietario_master BEFORE DELETE OR UPDATE ON master_admins FOR EACH ROW EXECUTE FUNCTION proteger_proprietario_master();

CREATE TRIGGER trg_encaminhar_notificacao_push AFTER INSERT ON notificacoes FOR EACH ROW EXECUTE FUNCTION encaminhar_notificacao_push();

CREATE TRIGGER trg_enqueue_master_email_notification_insert AFTER INSERT ON notificacoes FOR EACH ROW EXECUTE FUNCTION enqueue_master_email_from_notification();

CREATE TRIGGER trg_enqueue_master_email_notification_update AFTER UPDATE OF criado_em ON notificacoes FOR EACH ROW WHEN (new.criado_em IS DISTINCT FROM old.criado_em) EXECUTE FUNCTION enqueue_master_email_from_notification();

CREATE TRIGGER sync_perfil_comercial AFTER INSERT OR UPDATE OF data ON perfil_criador FOR EACH ROW EXECUTE FUNCTION avespet_private.sync_perfil_comercial();

CREATE TRIGGER campaign_request_snapshot_before_insert BEFORE INSERT ON solicitacoes_campanhas_aves FOR EACH ROW EXECUTE FUNCTION campaign_request_snapshot();

CREATE TRIGGER trg_support_ticket_after_message AFTER INSERT ON support_ticket_messages FOR EACH ROW EXECUTE FUNCTION support_ticket_after_message();
