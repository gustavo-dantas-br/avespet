-- AVESPET DEV: snapshot das 88 políticas RLS extraídas individualmente dos catálogos.
-- Aplicar somente após 01_schema_base.sql no projeto avespet-dev.
-- RLS habilitado em todas as 49 tabelas public. Tabelas sem policy ficam fechadas
-- para anon/authenticated por padrão; não criar policies genéricas para elas.
-- As 88 policies são mantidas; checks administrativos legados aceitam admins OU master_admins.
-- GRANTs CRUD mínimos para os papéis de aplicação efetivamente abrangidos pelas policies.
-- Quando uma policy usa PUBLIC, o GRANT é limitado a anon e authenticated (não a PUBLIC).
-- GRANTs explícitos e pontuais são concedidos a service_role somente nas tabelas internas listadas ao final.

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_tarefas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artigos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aves_perdidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avespet_ia_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avespet_ia_consumo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_news_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_reengagement_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_reengagement_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_user_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_support_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_support_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mutacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perdidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfil_criador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfil_criador_privado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_feature_rollout ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reunion_editorial_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitas_diarias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achados_anilha ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ave_cuidados_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ave_perdida_reencontros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aves_perdidas_emails_aprovacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfis_comerciais_publicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservas_aves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solicitacoes_campanhas_aves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_order_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserva_pagamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_order_events ENABLE ROW LEVEL SECURITY;

-- Policies (88 definições originais)

-- Helpers de autorização e projeções públicas. SECURITY DEFINER com search_path vazio;
-- retornam apenas booleanos/campos explicitamente permitidos.
CREATE OR REPLACE FUNCTION public.is_admin_or_master()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT
    EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.master_admins m WHERE m.user_id = (SELECT auth.uid()));
$fn$;
REVOKE ALL ON FUNCTION public.is_admin_or_master() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_master() TO authenticated;

CREATE OR REPLACE FUNCTION public.tem_anuncio_publicado(p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.anuncios a
    WHERE a.user_id = p_user_id AND a.ativo IS TRUE AND a.status = 'aprovado'
  );
$fn$;
REVOKE ALL ON FUNCTION public.tem_anuncio_publicado(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tem_anuncio_publicado(uuid) TO anon, authenticated;

-- Vitrine: nunca devolve o JSONB integral. Campos livres/identificadores privados
-- ficam fora da projeção; contato comercial vem da RPC de perfil com consentimento.
CREATE OR REPLACE FUNCTION public.listar_anuncios_publicos()
RETURNS TABLE (
  id uuid, user_id uuid, ativo boolean, status text,
  visualizacoes integer, cliques integer, data jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT
    a.id, a.user_id, a.ativo, a.status, a.visualizacoes, a.cliques,
    pg_catalog.jsonb_build_object(
      'nomeAve', a.data -> 'nomeAve',
      'especie', a.data -> 'especie',
      'corMutacao', a.data -> 'corMutacao',
      'sexo', a.data -> 'sexo',
      'nascimento', a.data -> 'nascimento',
      'foto', a.data -> 'foto',
      'preco', a.data -> 'preco'
    ) AS data
  FROM public.anuncios a
  WHERE a.ativo IS TRUE AND a.status = 'aprovado'
  ORDER BY a.criado_em DESC;
$fn$;
REVOKE ALL ON FUNCTION public.listar_anuncios_publicos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.listar_anuncios_publicos() TO anon, authenticated;

-- Perfil público com WhatsApp somente mediante consentimento comercial explícito.
-- Não há fallback para o telefone pessoal legado.
CREATE OR REPLACE FUNCTION public.listar_perfis_comerciais_publicos()
RETURNS TABLE (
  user_id uuid, nome_criatorio text, cidade text, uf text, logo_url text, whatsapp text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT
    p.user_id,
    COALESCE(p.data ->> 'nomeCriatorio', ''),
    COALESCE(p.data ->> 'cidade', ''),
    COALESCE(p.data ->> 'uf', ''),
    COALESCE(p.data ->> 'logoUrl', ''),
    CASE
      WHEN p.data -> 'autorizaWhatsappComercial' = 'true'::jsonb
       AND pg_catalog.regexp_replace(COALESCE(p.data ->> 'whatsappComercial', ''), '[^0-9]', '', 'g')
           ~ '^(55)?[1-9][0-9]9?[0-9]{8}$'
      THEN pg_catalog.regexp_replace(COALESCE(p.data ->> 'whatsappComercial', ''), '[^0-9]', '', 'g')
      ELSE ''
    END
  FROM public.perfil_criador p
  WHERE public.tem_anuncio_publicado(p.user_id);
$fn$;
REVOKE ALL ON FUNCTION public.listar_perfis_comerciais_publicos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.listar_perfis_comerciais_publicos() TO anon, authenticated;

CREATE POLICY "admin atualiza status dos achados" ON public.achados_anilha AS PERMISSIVE FOR UPDATE TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "admin ve os achados" ON public.achados_anilha AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "admin ve a propria linha" ON public.admins AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY agenda_tarefas_delete_owner ON public.agenda_tarefas AS PERMISSIVE FOR DELETE TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY agenda_tarefas_insert_owner ON public.agenda_tarefas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY agenda_tarefas_select_owner ON public.agenda_tarefas AS PERMISSIVE FOR SELECT TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY agenda_tarefas_update_owner ON public.agenda_tarefas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id))
WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "admin aprova ou rejeita qualquer anuncio" ON public.anuncios AS PERMISSIVE FOR UPDATE TO authenticated
USING ((public.is_admin_or_master()))
WITH CHECK ((public.is_admin_or_master()));

CREATE POLICY "admin ve todos os anuncios" ON public.anuncios AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

-- A vitrine pública usa a RPC allowlist; acesso direto ao JSONB é negado.
CREATE POLICY "qualquer um pode ver anuncios aprovados" ON public.anuncios AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (false);

CREATE POLICY "usuario gerencia seus proprios anuncios" ON public.anuncios AS PERMISSIVE FOR ALL TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "admin consulta todos anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "admin modera anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((public.is_admin_or_master()))
WITH CHECK ((public.is_admin_or_master()));

CREATE POLICY "tutor atualiza sua ave perdida para revisao" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR UPDATE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text]))))
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pendente'::text)));

CREATE POLICY "usuario autenticado cadastra seu anuncio pendente" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id) AND (status = 'pendente'::text)));

CREATE POLICY "usuario consulta seus proprios anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR SELECT TO authenticated
USING (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id)));

CREATE POLICY "admin escreve artigos" ON public.artigos AS PERMISSIVE FOR ALL TO authenticated
USING ((public.is_admin_or_master()))
WITH CHECK ((public.is_admin_or_master()));

CREATE POLICY "admin le todos os artigos" ON public.artigos AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "qualquer um le artigos publicados" ON public.artigos AS PERMISSIVE FOR SELECT TO anon, authenticated
USING ((publicado = true));

CREATE POLICY ave_cuidados_delete ON public.ave_cuidados_registros AS PERMISSIVE FOR DELETE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY ave_cuidados_insert ON public.ave_cuidados_registros AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY ave_cuidados_select ON public.ave_cuidados_registros AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY ave_cuidados_update ON public.ave_cuidados_registros AS PERMISSIVE FOR UPDATE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))))
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "tutor consulta seu reencontro" ON public.ave_perdida_reencontros AS PERMISSIVE FOR SELECT TO authenticated
USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "admin ve todas as aves" ON public.aves AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "usuario atualiza suas proprias aves" ON public.aves AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere suas proprias aves" ON public.aves AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove suas proprias aves" ON public.aves AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve suas proprias aves" ON public.aves AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "Permitir inserção de aves perdidas" ON public.aves_perdidas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() IS NOT NULL) AND (auth.uid() = user_id));

CREATE POLICY "Permitir leitura pública de aves perdidas" ON public.aves_perdidas AS PERMISSIVE FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "catalogo publicado somente leitura" ON public.campaign_packages AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (is_published);

CREATE POLICY "usuario atualiza seus proprios clientes" ON public.clientes AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere seus proprios clientes" ON public.clientes AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove seus proprios clientes" ON public.clientes AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve seus proprios clientes" ON public.clientes AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "criador consulta propria assinatura" ON public.creator_subscriptions AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario atualiza suas proprias despesas" ON public.despesas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere suas proprias despesas" ON public.despesas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove suas proprias despesas" ON public.despesas AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve suas proprias despesas" ON public.despesas AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY email_news_preferences_own_select ON public.email_news_preferences AS PERMISSIVE FOR SELECT TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "usuario atualiza seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario atualiza suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "master consulta sua propria permissao" ON public.master_admins AS PERMISSIVE FOR SELECT TO authenticated
USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "usuario atualiza suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY notificacoes_select_proprias ON public.notificacoes AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))));

CREATE POLICY notificacoes_update_proprias ON public.notificacoes AS PERMISSIVE FOR UPDATE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))))
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))));

CREATE POLICY "usuario gerencia seus proprios registros de perdida" ON public.perdidas AS PERMISSIVE FOR ALL TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "qualquer um pode ver o perfil publico" ON public.perfil_criador AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id) OR EXISTS (SELECT 1 FROM admins a WHERE a.user_id = auth.uid()) OR EXISTS (SELECT 1 FROM master_admins m WHERE m.user_id = auth.uid()));

CREATE POLICY "usuario atualiza seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario ve seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "admin consulta dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

CREATE POLICY "criador atualiza seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "criador cadastra seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "criador ve seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "vitrine somente vendedor aprovado" ON public.perfis_comerciais_publicos AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (public.tem_anuncio_publicado(user_id));

CREATE POLICY "criador consulta proprios pagamentos" ON public.platform_payment_records AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "planos ativos visiveis" ON public.platform_plans AS PERMISSIVE FOR SELECT TO authenticated
USING ((is_active = true));

CREATE POLICY "usuario atualiza suas proprias posturas" ON public.posturas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario insere suas proprias posturas" ON public.posturas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "usuario remove suas proprias posturas" ON public.posturas AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "usuario ve suas proprias posturas" ON public.posturas AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "Users can read own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "Users can register own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can revoke own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

CREATE POLICY "Users can update own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "criador gerencia pagamentos de suas reservas" ON public.reserva_pagamentos AS PERMISSIVE FOR ALL TO authenticated
USING (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM reservas_aves r
  WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid)))))))
WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM reservas_aves r
  WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "criador gerencia suas reservas" ON public.reservas_aves AS PERMISSIVE FOR ALL TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id))
WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND ((cliente_id IS NULL) OR (EXISTS ( SELECT 1
   FROM clientes c
  WHERE ((c.id = reservas_aves.cliente_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))) AND ((ave_id IS NULL) OR (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = reservas_aves.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))) AND ((postura_id IS NULL) OR (EXISTS ( SELECT 1
   FROM posturas p
  WHERE ((p.id = reservas_aves.postura_id) AND (p.user_id = ( SELECT auth.uid() AS uid))))))));

CREATE POLICY editorial_master_insert ON public.reunion_editorial_stories AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

CREATE POLICY editorial_master_read ON public.reunion_editorial_stories AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

CREATE POLICY editorial_master_update ON public.reunion_editorial_stories AS PERMISSIVE FOR UPDATE TO authenticated
USING ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

CREATE POLICY editorial_public_read ON public.reunion_editorial_stories AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (((state = 'scheduled'::text) AND (publish_at <= now())));

CREATE POLICY "admins gerenciam campanhas" ON public.solicitacoes_campanhas_aves AS PERMISSIVE FOR ALL TO authenticated
USING ((public.is_admin_or_master()))
WITH CHECK ((public.is_admin_or_master()));

CREATE POLICY "publico solicita campanha" ON public.solicitacoes_campanhas_aves AS PERMISSIVE FOR INSERT TO anon, authenticated
WITH CHECK (((status = 'solicitada'::text) AND (valor IS NULL) AND (observacoes_admin = ''::text) AND ((char_length(TRIM(BOTH FROM nome_contato)) >= 2) AND (char_length(TRIM(BOTH FROM nome_contato)) <= 100)) AND ((char_length(TRIM(BOTH FROM whatsapp)) >= 8) AND (char_length(TRIM(BOTH FROM whatsapp)) <= 20)) AND ((char_length(TRIM(BOTH FROM cidade)) >= 2) AND (char_length(TRIM(BOTH FROM cidade)) <= 80)) AND (char_length(TRIM(BOTH FROM uf)) = 2) AND ((char_length(TRIM(BOTH FROM area_alvo)) >= 2) AND (char_length(TRIM(BOTH FROM area_alvo)) <= 240)) AND (char_length(COALESCE(descricao_ave, ''::text)) <= 1000) AND ((email IS NULL) OR (char_length(email) <= 150))));

CREATE POLICY support_ticket_messages_read_participant ON public.support_ticket_messages AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM support_tickets t
  WHERE ((t.id = support_ticket_messages.ticket_id) AND ((t.user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM master_admins m
          WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))));

CREATE POLICY support_tickets_read_participant ON public.support_tickets AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "admin le as visitas" ON public.visitas_diarias AS PERMISSIVE FOR SELECT TO authenticated
USING ((public.is_admin_or_master()));

-- ACLs explícitas: RLS controla o acesso por linha; GRANT controla acesso ao objeto.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Tabelas internas sem policies: acesso negado às roles públicas e ao service_role por padrão.
REVOKE ALL ON TABLE public.avespet_ia_config, public.avespet_ia_consumo, public.creator_entitlement_overrides, public.email_reengagement_delivery, public.email_reengagement_settings, public.email_user_activity, public.master_audit_log, public.master_notifications, public.master_support_cases, public.master_support_events, public.platform_feature_rollout, public.aves_perdidas_emails_aprovacao, public.campaign_order_operations, public.campaign_order_events FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON TABLE public.anuncios FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.artigos TO anon;
GRANT SELECT ON TABLE public.campaign_packages TO anon;
GRANT SELECT ON TABLE public.reunion_editorial_stories TO anon;
GRANT SELECT ON TABLE public.perfis_comerciais_publicos TO anon;
GRANT INSERT ON TABLE public.solicitacoes_campanhas_aves TO anon;
GRANT SELECT ON TABLE public.admins TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agenda_tarefas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.anuncios TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.anuncios_aves_perdidas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.artigos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.aves TO authenticated;
GRANT SELECT, INSERT ON TABLE public.aves_perdidas TO authenticated;
GRANT SELECT ON TABLE public.campaign_packages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clientes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.despesas TO authenticated;
GRANT SELECT ON TABLE public.email_news_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fornecedores TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.indicacoes TO authenticated;
GRANT SELECT ON TABLE public.master_admins TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mutacoes TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.notificacoes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.perdidas TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.perfil_criador TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.perfil_criador_privado TO authenticated;
GRANT SELECT ON TABLE public.platform_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.posturas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.reunion_editorial_stories TO authenticated;
GRANT SELECT ON TABLE public.support_tickets TO authenticated;
GRANT SELECT ON TABLE public.visitas_diarias TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.achados_anilha TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ave_cuidados_registros TO authenticated;
GRANT SELECT ON TABLE public.ave_perdida_reencontros TO authenticated;
GRANT SELECT ON TABLE public.creator_subscriptions TO authenticated;
GRANT SELECT ON TABLE public.perfis_comerciais_publicos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reservas_aves TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.solicitacoes_campanhas_aves TO authenticated;
GRANT SELECT ON TABLE public.support_ticket_messages TO authenticated;
GRANT SELECT ON TABLE public.platform_payment_records TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reserva_pagamentos TO authenticated;

-- Edge Functions/RPCs confiáveis: menor privilégio observado no código e nas migrations.
GRANT SELECT ON TABLE public.avespet_ia_config TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.creator_entitlement_overrides TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.email_reengagement_delivery TO service_role;
GRANT SELECT, UPDATE ON TABLE public.email_reengagement_settings TO service_role;
GRANT SELECT ON TABLE public.email_user_activity TO service_role;
GRANT INSERT ON TABLE public.master_audit_log TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.master_notifications TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.master_support_cases TO service_role;
GRANT SELECT, INSERT ON TABLE public.master_support_events TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.aves_perdidas_emails_aprovacao TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.campaign_order_operations TO service_role;
GRANT SELECT, INSERT ON TABLE public.campaign_order_events TO service_role;
GRANT SELECT (id, actor_user_id, action, created_at, resource_type, resource_id) ON TABLE public.master_audit_log TO service_role;

-- Sequences identity: acesso somente ao backend confiável.
GRANT USAGE ON SEQUENCE public.email_reengagement_delivery_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.master_audit_log_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.master_support_events_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.campaign_order_events_id_seq TO service_role;
