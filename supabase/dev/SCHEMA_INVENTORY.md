# Inventário estrutural — Avespet

**Fonte:** metadados estruturais consultados em 30/11/2026. Nenhuma linha de negócio foi consultada ou exportada.
**Branch de preparação:** `dev-redesign-avespet`.
**Projeto-alvo futuro:** `avespet-dev` (`tmwzpwcrcnmmfpocoaqt`). Este inventário não autoriza execução SQL.

## Contagens verificadas

- 49 tabelas no schema `public`.
- 49 índices explícitos no snapshot, todos posicionados após as tabelas.
- 15 FKs internas a `public` identificadas no DDL; todas apontam para tabelas criadas antes da tabela dependente.
- 88 policies RLS preservadas individualmente.
- RLS habilitado para as 49 tabelas; nenhuma exceção.
- 40 combinações de GRANT por role/tabela na primeira revisão; após restrição de `PUBLIC` para roles da aplicação, a contagem final deve ser conferida no script.
- 63 funções/procedures nos schemas `public`, `avespet_infra`, `avespet_private`; 47 SECURITY DEFINER.
- 14 triggers públicos inventariados.

## Matriz de RLS e permissões por tabela

Todas as 49 tabelas recebem RLS. Não há exceções: tabelas de dados de criadores, aves, clientes, pagamentos, perfis, notificações, configuração de IA, administração, auditoria, suporte, campanhas e comunicações podem conter dados privados, operacionais ou privilegiados. Mesmo tabelas de catálogo/conteúdo público ficam com RLS para que a exposição seja definida por policies explícitas, não por ausência de controle.

| Tabela | RLS | Policies | Papéis com GRANT | Operações concedidas |
|---|---:|---:|---|---|
| `admins` | ON | 1 | anon, authenticated | SELECT |
| `agenda_tarefas` | ON | 4 | authenticated | DELETE, INSERT, SELECT, UPDATE |
| `anuncios` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `anuncios_aves_perdidas` | ON | 5 | authenticated | INSERT, SELECT, UPDATE |
| `artigos` | ON | 3 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `aves` | ON | 5 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `aves_perdidas` | ON | 2 | anon, authenticated | INSERT, SELECT |
| `avespet_ia_config` | ON | 0 | nenhum | nenhuma |
| `avespet_ia_consumo` | ON | 0 | nenhum | nenhuma |
| `campaign_packages` | ON | 1 | anon, authenticated | SELECT |
| `clientes` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `creator_entitlement_overrides` | ON | 0 | nenhum | nenhuma |
| `despesas` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `email_news_preferences` | ON | 1 | authenticated | SELECT |
| `email_reengagement_delivery` | ON | 0 | nenhum | nenhuma |
| `email_reengagement_settings` | ON | 0 | nenhum | nenhuma |
| `email_user_activity` | ON | 0 | nenhum | nenhuma |
| `fornecedores` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `indicacoes` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `master_admins` | ON | 1 | authenticated | SELECT |
| `master_audit_log` | ON | 0 | nenhum | nenhuma |
| `master_notifications` | ON | 0 | nenhum | nenhuma |
| `master_support_cases` | ON | 0 | nenhum | nenhuma |
| `master_support_events` | ON | 0 | nenhum | nenhuma |
| `mutacoes` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `notificacoes` | ON | 2 | authenticated | SELECT, UPDATE |
| `perdidas` | ON | 1 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `perfil_criador` | ON | 4 | anon, authenticated | INSERT, SELECT, UPDATE |
| `perfil_criador_privado` | ON | 4 | authenticated | INSERT, SELECT, UPDATE |
| `platform_feature_rollout` | ON | 0 | nenhum | nenhuma |
| `platform_plans` | ON | 1 | authenticated | SELECT |
| `posturas` | ON | 4 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `push_subscriptions` | ON | 4 | authenticated | DELETE, INSERT, SELECT, UPDATE |
| `reunion_editorial_stories` | ON | 4 | anon, authenticated | INSERT, SELECT, UPDATE |
| `support_tickets` | ON | 1 | authenticated | SELECT |
| `visitas_diarias` | ON | 1 | anon, authenticated | SELECT |
| `achados_anilha` | ON | 2 | anon, authenticated | SELECT, UPDATE |
| `ave_cuidados_registros` | ON | 4 | authenticated | DELETE, INSERT, SELECT, UPDATE |
| `ave_perdida_reencontros` | ON | 1 | authenticated | SELECT |
| `aves_perdidas_emails_aprovacao` | ON | 0 | nenhum | nenhuma |
| `creator_subscriptions` | ON | 1 | anon, authenticated | SELECT |
| `perfis_comerciais_publicos` | ON | 1 | anon, authenticated | SELECT |
| `reservas_aves` | ON | 1 | authenticated | DELETE, INSERT, SELECT, UPDATE |
| `solicitacoes_campanhas_aves` | ON | 2 | anon, authenticated | DELETE, INSERT, SELECT, UPDATE |
| `support_ticket_messages` | ON | 1 | authenticated | SELECT |
| `campaign_order_operations` | ON | 0 | nenhum | nenhuma |
| `platform_payment_records` | ON | 1 | anon, authenticated | SELECT |
| `reserva_pagamentos` | ON | 1 | authenticated | DELETE, INSERT, SELECT, UPDATE |
| `campaign_order_events` | ON | 0 | nenhum | nenhuma |

**Leitura da matriz:** papéis e operações indicam GRANTs do script, não garantem por si só acesso efetivo. O acesso exige também que uma policy aplicável permita a operação e que suas condições `USING`/`WITH CHECK` sejam satisfeitas. As 14 tabelas com zero policies não recebem GRANTs para `anon` ou `authenticated` e permanecem inacessíveis por esses papéis.

## Divergência de reservas

As tabelas `public.reservas_aves` e `public.reserva_pagamentos` existem no snapshot estrutural e foram incorporadas a `01_schema_base.sql`. O arquivo `02_reservas_aves_e_pagamentos.sql` permanece como evidência/documentação complementar; não deve ser executado após o schema-base porque repetiria objetos.

## Dependências e limites

- `auth.users` e schemas gerenciados são dependências fornecidas pelo Supabase.
- As 10 tabelas `avespet_infra` e os serviços opcionais não fazem parte desta primeira instalação.
- O DDL foi revisado estaticamente; ainda não foi executado nem validado em banco vazio.
- Owners, privilégios globais/default privileges, sequences, extensões, buckets/storage, cron, secrets e policies fora de `public` exigem revisão própria.
- `04_functions_triggers.sql` é inventário separado, não script de primeira etapa.
