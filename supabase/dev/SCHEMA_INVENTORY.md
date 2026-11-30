# Inventário estrutural — Avespet

**Fonte:** metadados estruturais consultados em 30/11/2026. Nenhuma linha de negócio foi consultada ou exportada.
**Branch de preparação:** `dev-redesign-avespet`.
**Projeto-alvo futuro:** `avespet-dev` (`tmwzpwcrcnmmfpocoaqt`). Este inventário não autoriza execução SQL.

## Contagens verificadas

- 49 tabelas no schema `public`.
- 49 índices explícitos no snapshot, todos posicionados após as tabelas.
- 15 FKs internas a `public`; todas apontam para tabelas criadas antes da tabela dependente.
- 88 policies RLS preservadas individualmente.
- RLS habilitado para as 49 tabelas; nenhuma exceção.
- 56 combinações role/tabela com GRANTs explícitos, calculadas a partir das operações das policies; apenas SELECT, INSERT, UPDATE e DELETE.
- 63 funções/procedures nos schemas `public`, `avespet_infra`, `avespet_private`; 47 SECURITY DEFINER.
- 14 triggers públicos inventariados.

## Matriz de RLS e permissões por tabela

Todas as 49 tabelas recebem RLS. Não há exceções: tabelas de dados de criadores, aves, clientes, pagamentos, perfis, notificações, configuração de IA, administração, auditoria, suporte, campanhas e comunicações podem conter dados privados, operacionais ou privilegiados. Mesmo tabelas de catálogo/conteúdo público ficam com RLS para que a exposição seja definida por policies explícitas, não pela ausência de controle.

| Tabela | RLS | Policies | GRANTs por papel (operações) |
|---|---:|---:|---|
| `admins` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `agenda_tarefas` | ON | 4 | authenticated: SELECT/INSERT/UPDATE/DELETE |
| `anuncios` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `anuncios_aves_perdidas` | ON | 5 | authenticated: SELECT/INSERT/UPDATE |
| `artigos` | ON | 3 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `aves` | ON | 5 | authenticated: SELECT/INSERT/UPDATE/DELETE; anon: SELECT/INSERT/UPDATE/DELETE |
| `aves_perdidas` | ON | 2 | anon: SELECT/INSERT; authenticated: SELECT/INSERT |
| `avespet_ia_config` | ON | 0 | nenhum (sem policy) |
| `avespet_ia_consumo` | ON | 0 | nenhum (sem policy) |
| `campaign_packages` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `clientes` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `creator_entitlement_overrides` | ON | 0 | nenhum (sem policy) |
| `despesas` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `email_news_preferences` | ON | 1 | authenticated: SELECT |
| `email_reengagement_delivery` | ON | 0 | nenhum (sem policy) |
| `email_reengagement_settings` | ON | 0 | nenhum (sem policy) |
| `email_user_activity` | ON | 0 | nenhum (sem policy) |
| `fornecedores` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `indicacoes` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `master_admins` | ON | 1 | authenticated: SELECT |
| `master_audit_log` | ON | 0 | nenhum (sem policy) |
| `master_notifications` | ON | 0 | nenhum (sem policy) |
| `master_support_cases` | ON | 0 | nenhum (sem policy) |
| `master_support_events` | ON | 0 | nenhum (sem policy) |
| `mutacoes` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `notificacoes` | ON | 2 | authenticated: SELECT/UPDATE |
| `perdidas` | ON | 1 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `perfil_criador` | ON | 4 | anon: SELECT/INSERT/UPDATE; authenticated: SELECT/INSERT/UPDATE |
| `perfil_criador_privado` | ON | 4 | authenticated: SELECT/INSERT/UPDATE |
| `platform_feature_rollout` | ON | 0 | nenhum (sem policy) |
| `platform_plans` | ON | 1 | authenticated: SELECT |
| `posturas` | ON | 4 | anon: SELECT/INSERT/UPDATE/DELETE; authenticated: SELECT/INSERT/UPDATE/DELETE |
| `push_subscriptions` | ON | 4 | authenticated: SELECT/INSERT/UPDATE/DELETE |
| `reunion_editorial_stories` | ON | 4 | authenticated: SELECT/INSERT/UPDATE; anon: SELECT |
| `support_tickets` | ON | 1 | authenticated: SELECT |
| `visitas_diarias` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `achados_anilha` | ON | 2 | anon: SELECT/UPDATE; authenticated: SELECT/UPDATE |
| `ave_cuidados_registros` | ON | 4 | authenticated: SELECT/INSERT/UPDATE/DELETE |
| `ave_perdida_reencontros` | ON | 1 | authenticated: SELECT |
| `aves_perdidas_emails_aprovacao` | ON | 0 | nenhum (sem policy) |
| `creator_subscriptions` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `perfis_comerciais_publicos` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `reservas_aves` | ON | 1 | authenticated: SELECT/INSERT/UPDATE/DELETE |
| `solicitacoes_campanhas_aves` | ON | 2 | authenticated: SELECT/INSERT/UPDATE/DELETE; anon: INSERT |
| `support_ticket_messages` | ON | 1 | authenticated: SELECT |
| `campaign_order_operations` | ON | 0 | nenhum (sem policy) |
| `platform_payment_records` | ON | 1 | anon: SELECT; authenticated: SELECT |
| `reserva_pagamentos` | ON | 1 | authenticated: SELECT/INSERT/UPDATE/DELETE |
| `campaign_order_events` | ON | 0 | nenhum (sem policy) |

**Interpretação:** os GRANTs são apenas permissões SQL necessárias para que as roles tentem executar operações. O acesso efetivo continua condicionado às policies correspondentes e às expressões `USING`/`WITH CHECK`. As 14 tabelas com zero policies não recebem GRANTs para `anon` ou `authenticated` e permanecem fechadas para essas roles.

**Tratamento de `TO PUBLIC`:** policies originais permanecem inalteradas. Para evitar GRANT irrestrito ao pseudo-role PostgreSQL `PUBLIC`, os privilégios correspondentes são concedidos explicitamente a `anon` e `authenticated`. Isso é uma decisão de menor privilégio para o ambiente Supabase e precisa ser validada com os fluxos reais antes de qualquer execução.

## Divergência de reservas

As tabelas `public.reservas_aves` e `public.reserva_pagamentos` existem no snapshot estrutural e foram incorporadas a `01_schema_base.sql`. O arquivo `02_reservas_aves_e_pagamentos.sql` permanece como evidência/documentação complementar; não deve ser executado após o schema-base porque repetiria objetos.

## Dependências e limites

- `auth.users` e schemas gerenciados são dependências fornecidas pelo Supabase.
- As 10 tabelas `avespet_infra` e os serviços opcionais não fazem parte desta primeira instalação.
- O DDL foi revisado estaticamente; ainda não foi executado nem validado em banco vazio.
- Owners, privilégios globais/default privileges, sequences, extensões, buckets/storage, cron, secrets e policies fora de `public` exigem revisão própria.
- `04_functions_triggers.sql` é inventário separado, não script de primeira etapa.
