-- AVESPET DEV: snapshot das políticas RLS do schema public.
-- NÃO EXECUTAR sem autorização expressa posterior.
-- Políticas extraídas individualmente do catálogo pg_policies: 88.
-- As policies são permissive conforme catálogo. Revisar GRANTs, roles e comportamento anon.

ALTER TABLE public.achados_anilha ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin atualiza status dos achados" ON public.achados_anilha AS PERMISSIVE FOR UPDATE TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.achados_anilha ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin ve os achados" ON public.achados_anilha AS PERMISSIVE FOR SELECT TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin ve a propria linha" ON public.admins AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.agenda_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY agenda_tarefas_delete_owner ON public.agenda_tarefas AS PERMISSIVE FOR DELETE TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

ALTER TABLE public.agenda_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY agenda_tarefas_insert_owner ON public.agenda_tarefas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

ALTER TABLE public.agenda_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY agenda_tarefas_select_owner ON public.agenda_tarefas AS PERMISSIVE FOR SELECT TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

ALTER TABLE public.agenda_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY agenda_tarefas_update_owner ON public.agenda_tarefas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id))
WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin aprova ou rejeita qualquer anuncio" ON public.anuncios AS PERMISSIVE FOR UPDATE TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin ve todos os anuncios" ON public.anuncios AS PERMISSIVE FOR SELECT TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qualquer um pode ver anuncios aprovados" ON public.anuncios AS PERMISSIVE FOR SELECT TO public
USING (((ativo = true) AND (status = 'aprovado'::text)));

ALTER TABLE public.anuncios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario gerencia seus proprios anuncios" ON public.anuncios AS PERMISSIVE FOR ALL TO public
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin consulta todos anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))));

ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin modera anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR UPDATE TO authenticated
USING ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))));

ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tutor atualiza sua ave perdida para revisao" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR UPDATE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text]))))
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pendente'::text)));

ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario autenticado cadastra seu anuncio pendente" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id) AND (status = 'pendente'::text)));

ALTER TABLE public.anuncios_aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario consulta seus proprios anuncios de aves perdidas" ON public.anuncios_aves_perdidas AS PERMISSIVE FOR SELECT TO authenticated
USING (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id)));

ALTER TABLE public.artigos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin escreve artigos" ON public.artigos AS PERMISSIVE FOR ALL TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.artigos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin le todos os artigos" ON public.artigos AS PERMISSIVE FOR SELECT TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.artigos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qualquer um le artigos publicados" ON public.artigos AS PERMISSIVE FOR SELECT TO public
USING ((publicado = true));

ALTER TABLE public.ave_cuidados_registros ENABLE ROW LEVEL SECURITY;
CREATE POLICY ave_cuidados_delete ON public.ave_cuidados_registros AS PERMISSIVE FOR DELETE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

ALTER TABLE public.ave_cuidados_registros ENABLE ROW LEVEL SECURITY;
CREATE POLICY ave_cuidados_insert ON public.ave_cuidados_registros AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

ALTER TABLE public.ave_cuidados_registros ENABLE ROW LEVEL SECURITY;
CREATE POLICY ave_cuidados_select ON public.ave_cuidados_registros AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

ALTER TABLE public.ave_cuidados_registros ENABLE ROW LEVEL SECURITY;
CREATE POLICY ave_cuidados_update ON public.ave_cuidados_registros AS PERMISSIVE FOR UPDATE TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))))
WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

ALTER TABLE public.ave_perdida_reencontros ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tutor consulta seu reencontro" ON public.ave_perdida_reencontros AS PERMISSIVE FOR SELECT TO authenticated
USING ((user_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin ve todas as aves" ON public.aves AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = ( SELECT auth.uid() AS uid)))));

ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza suas proprias aves" ON public.aves AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere suas proprias aves" ON public.aves AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove suas proprias aves" ON public.aves AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve suas proprias aves" ON public.aves AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitir inserção de aves perdidas" ON public.aves_perdidas AS PERMISSIVE FOR INSERT TO public
WITH CHECK (true);

ALTER TABLE public.aves_perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitir leitura pública de aves perdidas" ON public.aves_perdidas AS PERMISSIVE FOR SELECT TO public
USING (true);

ALTER TABLE public.campaign_packages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "catalogo publicado somente leitura" ON public.campaign_packages AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (is_published);

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza seus proprios clientes" ON public.clientes AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere seus proprios clientes" ON public.clientes AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove seus proprios clientes" ON public.clientes AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve seus proprios clientes" ON public.clientes AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.creator_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador consulta propria assinatura" ON public.creator_subscriptions AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza suas proprias despesas" ON public.despesas AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere suas proprias despesas" ON public.despesas AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove suas proprias despesas" ON public.despesas AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve suas proprias despesas" ON public.despesas AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.email_news_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY email_news_preferences_own_select ON public.email_news_preferences AS PERMISSIVE FOR SELECT TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id));

ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve seus proprios fornecedores" ON public.fornecedores AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.indicacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.indicacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.indicacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.indicacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve suas proprias indicacoes" ON public.indicacoes AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.master_admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "master consulta sua propria permissao" ON public.master_admins AS PERMISSIVE FOR SELECT TO authenticated
USING ((user_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE public.mutacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.mutacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.mutacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.mutacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve suas proprias mutacoes" ON public.mutacoes AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY notificacoes_select_proprias ON public.notificacoes AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))));

ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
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

ALTER TABLE public.perdidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario gerencia seus proprios registros de perdida" ON public.perdidas AS PERMISSIVE FOR ALL TO public
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qualquer um pode ver o perfil publico" ON public.perfil_criador AS PERMISSIVE FOR SELECT TO public
USING (true);

ALTER TABLE public.perfil_criador ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve seu proprio perfil" ON public.perfil_criador AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador_privado ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin consulta dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

ALTER TABLE public.perfil_criador_privado ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador atualiza seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador_privado ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador cadastra seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.perfil_criador_privado ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador ve seus dados privados" ON public.perfil_criador_privado AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

ALTER TABLE public.perfis_comerciais_publicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vitrine somente vendedor aprovado" ON public.perfis_comerciais_publicos AS PERMISSIVE FOR SELECT TO anon, authenticated
USING ((EXISTS ( SELECT 1
   FROM anuncios a
  WHERE ((a.user_id = perfis_comerciais_publicos.user_id) AND (a.ativo = true) AND (a.status = 'aprovado'::text)))));

ALTER TABLE public.platform_payment_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador consulta proprios pagamentos" ON public.platform_payment_records AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "planos ativos visiveis" ON public.platform_plans AS PERMISSIVE FOR SELECT TO authenticated
USING ((is_active = true));

ALTER TABLE public.posturas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario atualiza suas proprias posturas" ON public.posturas AS PERMISSIVE FOR UPDATE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.posturas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario insere suas proprias posturas" ON public.posturas AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.posturas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario remove suas proprias posturas" ON public.posturas AS PERMISSIVE FOR DELETE TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.posturas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usuario ve suas proprias posturas" ON public.posturas AS PERMISSIVE FOR SELECT TO public
USING ((auth.uid() = user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR SELECT TO authenticated
USING ((auth.uid() = user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can register own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can revoke own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR DELETE TO authenticated
USING ((auth.uid() = user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can update own push subscriptions" ON public.push_subscriptions AS PERMISSIVE FOR UPDATE TO authenticated
USING ((auth.uid() = user_id))
WITH CHECK ((auth.uid() = user_id));

ALTER TABLE public.reserva_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador gerencia pagamentos de suas reservas" ON public.reserva_pagamentos AS PERMISSIVE FOR ALL TO authenticated
USING (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM reservas_aves r
  WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid)))))))
WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM reservas_aves r
  WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid)))))));

ALTER TABLE public.reservas_aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "criador gerencia suas reservas" ON public.reservas_aves AS PERMISSIVE FOR ALL TO authenticated
USING ((( SELECT auth.uid() AS uid) = user_id))
WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND ((cliente_id IS NULL) OR (EXISTS ( SELECT 1
   FROM clientes c
  WHERE ((c.id = reservas_aves.cliente_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))) AND ((ave_id IS NULL) OR (EXISTS ( SELECT 1
   FROM aves a
  WHERE ((a.id = reservas_aves.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))) AND ((postura_id IS NULL) OR (EXISTS ( SELECT 1
   FROM posturas p
  WHERE ((p.id = reservas_aves.postura_id) AND (p.user_id = ( SELECT auth.uid() AS uid))))))));

ALTER TABLE public.reunion_editorial_stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY editorial_master_insert ON public.reunion_editorial_stories AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

ALTER TABLE public.reunion_editorial_stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY editorial_master_read ON public.reunion_editorial_stories AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

ALTER TABLE public.reunion_editorial_stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY editorial_master_update ON public.reunion_editorial_stories AS PERMISSIVE FOR UPDATE TO authenticated
USING ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM master_admins
  WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid)))));

ALTER TABLE public.reunion_editorial_stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY editorial_public_read ON public.reunion_editorial_stories AS PERMISSIVE FOR SELECT TO anon, authenticated
USING (((state = 'scheduled'::text) AND (publish_at <= now())));

ALTER TABLE public.solicitacoes_campanhas_aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins gerenciam campanhas" ON public.solicitacoes_campanhas_aves AS PERMISSIVE FOR ALL TO authenticated
USING ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))))
WITH CHECK ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))));

ALTER TABLE public.solicitacoes_campanhas_aves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "publico solicita campanha" ON public.solicitacoes_campanhas_aves AS PERMISSIVE FOR INSERT TO anon, authenticated
WITH CHECK (((status = 'solicitada'::text) AND (valor IS NULL) AND (observacoes_admin = ''::text) AND ((char_length(TRIM(BOTH FROM nome_contato)) >= 2) AND (char_length(TRIM(BOTH FROM nome_contato)) <= 100)) AND ((char_length(TRIM(BOTH FROM whatsapp)) >= 8) AND (char_length(TRIM(BOTH FROM whatsapp)) <= 20)) AND ((char_length(TRIM(BOTH FROM cidade)) >= 2) AND (char_length(TRIM(BOTH FROM cidade)) <= 80)) AND (char_length(TRIM(BOTH FROM uf)) = 2) AND ((char_length(TRIM(BOTH FROM area_alvo)) >= 2) AND (char_length(TRIM(BOTH FROM area_alvo)) <= 240)) AND (char_length(COALESCE(descricao_ave, ''::text)) <= 1000) AND ((email IS NULL) OR (char_length(email) <= 150))));

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_ticket_messages_read_participant ON public.support_ticket_messages AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM support_tickets t
  WHERE ((t.id = support_ticket_messages.ticket_id) AND ((t.user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
           FROM master_admins m
          WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))))));

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_tickets_read_participant ON public.support_tickets AS PERMISSIVE FOR SELECT TO authenticated
USING (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM master_admins m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid))))));

ALTER TABLE public.visitas_diarias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin le as visitas" ON public.visitas_diarias AS PERMISSIVE FOR SELECT TO public
USING ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));
