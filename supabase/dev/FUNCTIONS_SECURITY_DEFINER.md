# Funções SECURITY DEFINER — inventário e dependências

Fonte: catálogo PostgreSQL do projeto de produção, consulta somente leitura em 30/11/2026. O snapshot SQL em `04_functions_triggers.sql` contém as 63 definições completas recuperadas por `pg_get_functiondef`; não foram reconstruídas a partir de suposições ou copiadas de linhas de negócio.

## Completude

- 63 funções/procedures no escopo `public`, `avespet_infra`, `avespet_private`.
- 47 marcadas `SECURITY DEFINER`; 16 não marcadas.
- As 63 definições SQL foram recuperadas integralmente do catálogo. Portanto, **63/63 têm corpo SQL recuperável**. Isso não significa que suas dependências externas, secrets, grants ou ambiente estejam prontos para execução.
- A maioria tem `search_path = ''`; `public.master_notifications_infra_alerts()` usa `pg_catalog, avespet_infra`. A configuração deve ser preservada e revisada, não simplificada.
- ACLs/EXECUTE são registradas no catálogo, mas a aplicação em ambiente limpo depende da ordem de grants e roles do Supabase.
- O catálogo `pg_depend` não fornece dependências completas para corpos PL/pgSQL. O mapeamento abaixo é leitura estática dos corpos e deve ser tratado como dependência explícita identificada, não como prova de ausência de outras dependências dinâmicas.

## SECURITY DEFINER — 47 identificadas

| Função | Dependências identificadas no corpo |
|---|---|
| avespet_private.sync_perfil_comercial() | public.perfis_comerciais_publicos; trigger de perfil |
| public.avespet_ia_reservar(uuid, boolean) | avespet_ia_config; avespet_ia_consumo; avespet_ia_tem_acesso(); pg_advisory_xact_lock |
| public.buscar_anuncio_perdido_por_anilha(text) | anuncios_aves_perdidas |
| public.buscar_ave_perdida_publica(uuid) | anuncios_aves_perdidas |
| public.buscar_perdida_por_anilha(text) | perdidas |
| public.confirmar_reencontro_ave_perdida(...) | anuncios_aves_perdidas; ave_perdida_reencontros |
| public.encaminhar_notificacao_push() | notificacoes; push_subscriptions; secrets/VAPID e extensão de rede conforme corpo |
| public.enqueue_master_email_from_notification() | notificacoes; master_email_outbox |
| public.incrementar_clique_anuncio(uuid) | anuncios |
| public.incrementar_visualizacao_anuncio(uuid) | anuncios |
| public.listar_aves_perdidas_publicas() | anuncios_aves_perdidas; ave_perdida_reencontros |
| public.mark_app_visit() | email_user_activity |
| public.master_confirmar_reencontro_ave_perdida(...) | master_admins; anuncios_aves_perdidas; ave_perdida_reencontros |
| public.master_email_claim(integer) | master_email_outbox |
| public.master_email_finish(...) | master_email_outbox |
| public.master_growth_campaigns(...) | master_admins; master_audit_log; avespet_infra.growth_campaigns |
| public.master_growth_leads(...) | master_admins; master_audit_log; avespet_infra.growth_leads |
| public.master_growth_summary(uuid) | aves; perfil_criador; creator_subscriptions; platform_plans; creator_entitlement_overrides; campaign_order_operations; solicitacoes_campanhas_aves; email_user_activity; visitas_diarias; master_admins |
| public.master_infra_alert_settings(...) | master_admins; master_audit_log; avespet_infra.alert_outbox; avespet_infra.dispatch_config |
| public.master_infra_budget(...) | master_admins; master_audit_log; avespet_infra.monthly_budget |
| public.master_infra_claim_alert() | avespet_infra.alert_outbox |
| public.master_infra_dispatch_config(text) | master_admins; avespet_infra.dispatch_config |
| public.master_infra_email_summary(uuid) | master_admins; aves_perdidas_emails_aprovacao; email_reengagement_delivery; avespet_infra.alert_outbox |
| public.master_infra_finish_alert(...) | avespet_infra.alert_outbox |
| public.master_infra_health_summary(uuid) | master_admins; avespet_infra.health_checks |
| public.master_infra_ia_record(...) | avespet_infra.ia_daily |
| public.master_infra_ia_summary(uuid) | master_admins; avespet_ia_config; avespet_ia_consumo; avespet_infra.ia_daily |
| public.master_infra_monthly_report(...) | master_admins; avespet_infra.alert_outbox; avespet_infra.monthly_budget; avespet_infra.health_checks; avespet_infra.ia_daily; avespet_infra.samples; avespet_ia_consumo; aves_perdidas_emails_aprovacao; email_reengagement_delivery; visitas_diarias |
| public.master_infra_snapshot(boolean) | avespet_infra.samples; avespet_infra.collect() |
| public.master_infra_traffic_summary(uuid) | master_admins; visitas_diarias |
| public.master_notifications_infra_alerts() | avespet_infra.alert_outbox |
| public.notificar_achado_anilha() | admins; notificacoes |
| public.notificar_eventos_anuncios() | admins; notificacoes |
| public.notificar_novo_anuncio_ave_perdida() | admins; notificacoes |
| public.notificar_status_anuncio_ave_perdida() | notificacoes |
| public.proteger_status_anuncio() | admins |
| public.record_lost_bird_support_event() | master_support_events |
| public.registrar_achado_anilha(...) | aves; achados_anilha |
| public.registrar_avistamento_vinculado(...) | anuncios_aves_perdidas; achados_anilha |
| public.registrar_visita(text) | artigos; visitas_diarias |
| public.set_email_news_opt_in(boolean) | auth.uid(); email_news_preferences |
| public.support_ticket_after_message() | support_tickets; support_ticket_messages; master_admins; notificacoes |
| public.support_ticket_create(...) | auth.uid()/auth.jwt(); support_tickets; support_ticket_messages |
| public.support_ticket_mark_read(uuid) | auth.uid(); master_admins; support_tickets |
| public.support_ticket_send_message(...) | auth.uid(); master_admins; support_tickets; support_ticket_messages |
| public.support_ticket_set_status(...) | auth.uid(); master_admins; support_tickets |
| public.vincular_achados_anilha_ao_anuncio_aprovado() | anuncios_aves_perdidas; achados_anilha |

## Dependências transversais e riscos

1. **Autenticação/autorização:** várias funções usam `auth.uid()`, `auth.jwt()`, `auth.users`, `admins` ou `master_admins`. As tabelas de autorização precisam existir antes de conceder EXECUTE.
2. **Infraestrutura:** funções `master_infra_*`, `master_growth_*`, `master_email_*`, `encaminhar_notificacao_push` dependem do schema `avespet_infra`, Vault, pg_net, outbox e secrets. Não são necessárias para iniciar o redesign visual e não devem ser ativadas em lote.
3. **Chamadas externas:** foram encontrados endpoints Supabase de produção nas funções de infraestrutura. No arquivo versionado, o host foi substituído por `<DEV_PROJECT_REF>` como proteção; o SQL é deliberadamente não executável até parametrização segura.
4. **SECURITY DEFINER:** manter `search_path` fechado e schema-qualificar objetos. Validar ACLs e grants individualmente; não conceder EXECUTE a `anon` por conveniência. Funções públicas de consulta/registro precisam revisão de rate-limit, exposição e validação.
5. **Triggers:** funções trigger só fazem sentido depois das tabelas, funções auxiliares e policies correspondentes. Os 14 gatilhos estão listados em `04_functions_triggers.sql`.
6. **Limite da análise de dependências:** SQL dinâmico, chamadas indiretas via RPC, referências a extensões e dependências em Edge Functions não são plenamente inferíveis apenas por regex/catálogo. Revisão manual de cada corpo continua obrigatória antes de qualquer execução.
