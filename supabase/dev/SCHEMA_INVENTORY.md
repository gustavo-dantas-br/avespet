# Inventário estrutural — Avespet

**Fonte:** metadados do Supabase produção, consultados em 30/11/2026 em modo exclusivamente leitura. Nenhuma linha de negócio foi consultada ou exportada.

## Divergência resolvida: reservas

As tabelas `public.reservas_aves` e `public.reserva_pagamentos` **existem no banco de produção**. A ausência delas em alguns arquivos/migrations do repositório não significa que não existam: o inventário anterior do repositório estava incompleto. O catálogo confirmou colunas, PKs, FKs, checks, índices, RLS e políticas. `reserva_pagamentos.reserva_id` referencia `reservas_aves.id`; reservas referenciam `aves`, `clientes`, `posturas` e `auth.users`. Ver `02_reservas_aves_e_pagamentos.sql`.

## Contagens verificadas

- 49 tabelas no schema `public`.
- 10 tabelas no schema `avespet_infra` (inventário anterior; infra separada do schema de aplicação).
- 88 políticas RLS em `public`, documentadas individualmente em `03_security_rls.sql`.
- 63 funções/procedures no escopo `public`, `avespet_infra`, `avespet_private`; 47 SECURITY DEFINER. Definições completas recuperadas no catálogo e incluídas em `04_functions_triggers.sql`.
- 14 triggers públicos, reproduzidos no arquivo de funções/triggers.

## Tabelas public

Núcleo e manejo: `aves`, `perfil_criador`, `perfil_criador_privado`, `perfis_comerciais_publicos`, `mutacoes`, `posturas`, `ave_cuidados_registros`, `despesas`, `clientes`, `fornecedores`, `indicacoes`, `agenda_tarefas`.

Anúncios e perdidas: `anuncios`, `perdidas`, `achados_anilha`, `aves_perdidas`, `anuncios_aves_perdidas`, `aves_perdidas_emails_aprovacao`, `ave_perdida_reencontros`.

Conteúdo: `artigos`, `visitas_diarias`, `reunion_editorial_stories`.

Campanhas: `campaign_packages`, `campaign_order_events`, `campaign_order_operations`, `solicitacoes_campanhas_aves`.

Assinaturas: `platform_plans`, `creator_subscriptions`, `platform_payment_records`, `creator_entitlement_overrides`, `platform_feature_rollout`.

IA: `avespet_ia_config`, `avespet_ia_consumo`.

Master: `admins`, `master_admins`, `master_audit_log`, `master_notifications`, `master_support_cases`, `master_support_events`.

Comunicação: `notificacoes`, `push_subscriptions`, `email_news_preferences`, `email_reengagement_delivery`, `email_reengagement_settings`, `email_user_activity`.

Suporte: `support_tickets`, `support_ticket_messages`.

## Dependências estruturais e limitações

- O schema `auth`, `storage`, extensões e schemas gerenciados do Supabase não são recriados manualmente por este snapshot.
- As 10 tabelas `avespet_infra` são parte do catálogo e dependem de extensões/serviços opcionais. Não foram incluídas como ativação automática nesta fase.
- O snapshot DDL precisa de revisão de ordenação para FKs que apontam para tabelas criadas depois; não foi executado nem validado num banco vazio.
- Sequências/identities, grants globais, owners, comentários, policies em schemas fora de public, buckets/storage, cron jobs e configurações de extensões precisam validação própria antes de execução.
- `04_functions_triggers.sql` contém 63 corpos completos, mas endpoints de produção foram substituídos por placeholder `<DEV_PROJECT_REF>`; arquivo é registro de auditoria, não script pronto para rodar.
