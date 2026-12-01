# Auditoria estática das 88 policies e matriz de acesso

**Branch:** `dev-redesign-avespet`  
**Escopo:** leitura dos arquivos do repositório; nenhuma consulta ou escrita em Supabase.  
**Data:** 01/12/2026.

## Resultado executivo

- 88/88 policies analisadas individualmente; todas são `AS PERMISSIVE`.
- 49/49 tabelas com RLS habilitado no script.
- Nenhuma policy permanece com destinatário pseudo-role `PUBLIC`; destinatários são explícitos (`anon`, `authenticated`).
- A exposição ampla anterior foi corrigida: perfil privado deixou de ser legível publicamente; tabela legada `aves_perdidas` passou a ser restrita ao titular autenticado.
- Policies de UPDATE sem `WITH CHECK` explícito: 9. No PostgreSQL, quando `WITH CHECK` é omitido para UPDATE, a expressão `USING` também é aplicada como verificação pós-alteração; registrar explicitamente continua recomendado.
- Pontos que permanecem em atenção: inserção pública de pedidos de campanha, conteúdo JSON público de anúncios, e compatibilidade do papel legado `admins` com membros Master.

## Matriz por tabela, role e operação

Legenda: S=SELECT, I=INSERT, U=UPDATE, D=DELETE; —=sem concessão explícita. A matriz combina policies e GRANTs finais do script. O acesso efetivo depende também das condições RLS. Para tabelas internas, `service_role` tem somente os privilégios explícitos listados; a role possui bypass RLS no modelo Supabase, portanto seu uso deve ficar restrito ao backend confiável.

| Tabela | RLS | Policies | anon | authenticated | service_role explícito |
|---|---:|---:|---|---|---|
| `admins` | ON | 1 | — | S | — |
| `agenda_tarefas` | ON | 4 | — | SIUD | — |
| `anuncios` | ON | 4 | S | SIUD | — |
| `anuncios_aves_perdidas` | ON | 5 | — | SIU | — |
| `artigos` | ON | 3 | S | SIUD | — |
| `aves` | ON | 5 | — | SIUD | — |
| `aves_perdidas` | ON | 2 | — | SI | — |
| `avespet_ia_config` | ON | 0 | — | — | S |
| `avespet_ia_consumo` | ON | 0 | — | — | — |
| `campaign_packages` | ON | 1 | S | S | — |
| `clientes` | ON | 4 | — | SIUD | — |
| `creator_entitlement_overrides` | ON | 0 | — | — | SIUD |
| `despesas` | ON | 4 | — | SIUD | — |
| `email_news_preferences` | ON | 1 | — | S | — |
| `email_reengagement_delivery` | ON | 0 | — | — | SIU |
| `email_reengagement_settings` | ON | 0 | — | — | SU |
| `email_user_activity` | ON | 0 | — | — | S |
| `fornecedores` | ON | 4 | — | SIUD | — |
| `indicacoes` | ON | 4 | — | SIUD | — |
| `master_admins` | ON | 1 | — | S | — |
| `master_audit_log` | ON | 0 | — | — | I |
| `master_notifications` | ON | 0 | — | — | SIU |
| `master_support_cases` | ON | 0 | — | — | SIU |
| `master_support_events` | ON | 0 | — | — | SI |
| `mutacoes` | ON | 4 | — | SIUD | — |
| `notificacoes` | ON | 2 | — | SU | — |
| `perdidas` | ON | 1 | — | SIUD | — |
| `perfil_criador` | ON | 4 | — | SIU | — |
| `perfil_criador_privado` | ON | 4 | — | SIU | — |
| `platform_feature_rollout` | ON | 0 | — | — | — |
| `platform_plans` | ON | 1 | — | S | — |
| `posturas` | ON | 4 | — | SIUD | — |
| `push_subscriptions` | ON | 4 | — | SIUD | — |
| `reunion_editorial_stories` | ON | 4 | S | SIU | — |
| `support_tickets` | ON | 1 | — | S | — |
| `visitas_diarias` | ON | 1 | — | S | — |
| `achados_anilha` | ON | 2 | — | SU | — |
| `ave_cuidados_registros` | ON | 4 | — | SIUD | — |
| `ave_perdida_reencontros` | ON | 1 | — | S | — |
| `aves_perdidas_emails_aprovacao` | ON | 0 | — | — | SIU |
| `creator_subscriptions` | ON | 1 | — | S | — |
| `perfis_comerciais_publicos` | ON | 1 | S | S | — |
| `reservas_aves` | ON | 1 | — | SIUD | — |
| `solicitacoes_campanhas_aves` | ON | 2 | I | SIUD | — |
| `support_ticket_messages` | ON | 1 | — | S | — |
| `campaign_order_operations` | ON | 0 | — | — | SIU |
| `platform_payment_records` | ON | 1 | — | S | — |
| `reserva_pagamentos` | ON | 1 | — | SIUD | — |
| `campaign_order_events` | ON | 0 | — | — | SI |

## Revisão individual das policies

### 01. "admin atualiza status dos achados" — `achados_anilha`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Administração validada por public.admins; confirmar se todos os usuários Master também pertencem a admins ou se o acesso Master é via backend.

### 02. "admin ve os achados" — `achados_anilha`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Administração validada por public.admins; confirmar se todos os usuários Master também pertencem a admins ou se o acesso Master é via backend.

### 03. "admin ve a propria linha" — `admins`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 04. agenda_tarefas_delete_owner — `agenda_tarefas`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 05. agenda_tarefas_insert_owner — `agenda_tarefas`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(( SELECT auth.uid() AS uid) = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 06. agenda_tarefas_select_owner — `agenda_tarefas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 07. agenda_tarefas_update_owner — `agenda_tarefas`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** `(( SELECT auth.uid() AS uid) = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 08. "admin aprova ou rejeita qualquer anuncio" — `anuncios`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 09. "admin ve todos os anuncios" — `anuncios`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 10. "qualquer um pode ver anuncios aprovados" — `anuncios`
- **Operação / destinatário:** SELECT / `anon, authenticated` (PERMISSIVE)
- **USING:** `((ativo = true) AND (status = 'aprovado'::text))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Leitura pública de anúncios aprovados; revisar campos contidos no JSON data para evitar dados pessoais não destinados à vitrine.

### 11. "usuario gerencia seus proprios anuncios" — `anuncios`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 12. "admin consulta todos anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Moderação validada por public.admins; confirmar compatibilidade com membros apenas de master_admins.

### 13. "admin modera anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = auth.uid())))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = auth.uid())))`
- **Avaliação:** **ATENÇÃO** — Moderação validada por public.admins; confirmar compatibilidade com membros apenas de master_admins.

### 14. "tutor atualiza sua ave perdida para revisao" — `anuncios_aves_perdidas`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text])))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pendente'::text))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 15. "usuario autenticado cadastra seu anuncio pendente" — `anuncios_aves_perdidas`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id) AND (status = 'pendente'::text))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 16. "usuario consulta seus proprios anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 17. "admin escreve artigos" — `artigos`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 18. "admin le todos os artigos" — `artigos`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 19. "qualquer um le artigos publicados" — `artigos`
- **Operação / destinatário:** SELECT / `anon, authenticated` (PERMISSIVE)
- **USING:** `(publicado = true)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Leitura pública limitada a publicado=true.

### 20. ave_cuidados_delete — `ave_cuidados_registros`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 21. ave_cuidados_insert — `ave_cuidados_registros`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 22. ave_cuidados_select — `ave_cuidados_registros`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 23. ave_cuidados_update — `ave_cuidados_registros`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 24. "tutor consulta seu reencontro" — `ave_perdida_reencontros`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(user_id = ( SELECT auth.uid() AS uid))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 25. "admin ve todas as aves" — `aves`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = ( SELECT auth.uid() AS uid))))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Leitura administrativa valida public.admins; confirmar se Master tem também papel admins.

### 26. "usuario atualiza suas proprias aves" — `aves`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 27. "usuario insere suas proprias aves" — `aves`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 28. "usuario remove suas proprias aves" — `aves`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 29. "usuario ve suas proprias aves" — `aves`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 30. "Permitir inserção de aves perdidas" — `aves_perdidas`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() IS NOT NULL) AND (auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 31. "Permitir leitura pública de aves perdidas" — `aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `auth.uid() = user_id`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 32. "catalogo publicado somente leitura" — `campaign_packages`
- **Operação / destinatário:** SELECT / `anon, authenticated` (PERMISSIVE)
- **USING:** `is_published`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Leitura pública limitada a is_published.

### 33. "usuario atualiza seus proprios clientes" — `clientes`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 34. "usuario insere seus proprios clientes" — `clientes`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 35. "usuario remove seus proprios clientes" — `clientes`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 36. "usuario ve seus proprios clientes" — `clientes`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 37. "criador consulta propria assinatura" — `creator_subscriptions`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 38. "usuario atualiza suas proprias despesas" — `despesas`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 39. "usuario insere suas proprias despesas" — `despesas`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 40. "usuario remove suas proprias despesas" — `despesas`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 41. "usuario ve suas proprias despesas" — `despesas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 42. email_news_preferences_own_select — `email_news_preferences`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 43. "usuario atualiza seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 44. "usuario insere seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 45. "usuario remove seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 46. "usuario ve seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 47. "usuario atualiza suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 48. "usuario insere suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 49. "usuario remove suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 50. "usuario ve suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 51. "master consulta sua propria permissao" — `master_admins`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(user_id = ( SELECT auth.uid() AS uid))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 52. "usuario atualiza suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 53. "usuario insere suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 54. "usuario remove suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 55. "usuario ve suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 56. notificacoes_select_proprias — `notificacoes`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 57. notificacoes_update_proprias — `notificacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 58. "usuario gerencia seus proprios registros de perdida" — `perdidas`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 59. "qualquer um pode ver o perfil publico" — `perfil_criador`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id) OR EXISTS (SELECT 1 FROM admins a WHERE a.user_id = auth.uid()) OR EXISTS (SELECT 1 FROM master_admins m WHERE m.user_id = auth.uid())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 60. "usuario atualiza seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 61. "usuario insere seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 62. "usuario ve seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 63. "admin consulta dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Leitura administrativa validada por public.admins; confirmar compatibilidade com membros apenas de master_admins.

### 64. "criador atualiza seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 65. "criador cadastra seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 66. "criador ve seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 67. "vitrine somente vendedor aprovado" — `perfis_comerciais_publicos`
- **Operação / destinatário:** SELECT / `anon, authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM anuncios a   WHERE ((a.user_id = perfis_comerciais_publicos.user_id) AND (a.ativo = true) AND (a.status = 'aprovado'::text))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Projeção pública separada; exige anúncio ativo e aprovado. Confirmar que data contém somente campos autorizados.

### 68. "criador consulta proprios pagamentos" — `platform_payment_records`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 69. "planos ativos visiveis" — `platform_plans`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(is_active = true)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 70. "usuario atualiza suas proprias posturas" — `posturas`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **ATENÇÃO** — Não declara WITH CHECK. PostgreSQL aplica USING como WITH CHECK implícito para UPDATE; manter explícito em futura revisão para legibilidade.

### 71. "usuario insere suas proprias posturas" — `posturas`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 72. "usuario remove suas proprias posturas" — `posturas`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 73. "usuario ve suas proprias posturas" — `posturas`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 74. "Users can read own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 75. "Users can register own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 76. "Users can revoke own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** DELETE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 77. "Users can update own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 78. "criador gerencia pagamentos de suas reservas" — `reserva_pagamentos`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1    FROM reservas_aves r   WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1    FROM reservas_aves r   WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 79. "criador gerencia suas reservas" — `reservas_aves`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) = user_id) AND ((cliente_id IS NULL) OR (EXISTS ( SELECT 1    FROM clientes c   WHERE ((c.id = reservas_aves.cliente_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))) AND ((ave_id IS NULL) OR (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = reservas_aves.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))) AND ((postura_id IS NULL) OR (EXISTS ( SELECT 1    FROM posturas p   WHERE ((p.id = reservas_aves.postura_id) AND (p.user_id = ( SELECT auth.uid() AS uid)))))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 80. editorial_master_insert — `reunion_editorial_stories`
- **Operação / destinatário:** INSERT / `authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 81. editorial_master_read — `reunion_editorial_stories`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Leitura pública limitada a state=scheduled e publish_at<=now().

### 82. editorial_master_update — `reunion_editorial_stories`
- **Operação / destinatário:** UPDATE / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 83. editorial_public_read — `reunion_editorial_stories`
- **Operação / destinatário:** SELECT / `anon, authenticated` (PERMISSIVE)
- **USING:** `((state = 'scheduled'::text) AND (publish_at <= now()))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Leitura pública limitada a state=scheduled e publish_at<=now().

### 84. "admins gerenciam campanhas" — `solicitacoes_campanhas_aves`
- **Operação / destinatário:** ALL / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = auth.uid())))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = auth.uid())))`
- **Avaliação:** **ATENÇÃO** — Policy administrativa valida public.admins; confirmar inclusão dos Masters sem papel legado admins.

### 85. "publico solicita campanha" — `solicitacoes_campanhas_aves`
- **Operação / destinatário:** INSERT / `anon, authenticated` (PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((status = 'solicitada'::text) AND (valor IS NULL) AND (observacoes_admin = ''::text) AND ((char_length(TRIM(BOTH FROM nome_contato)) >= 2) AND (char_length(TRIM(BOTH FROM nome_contato)) <= 100)) AND ((char_length(TRIM(BOTH FROM whatsapp)) >= 8) AND (char_length(TRIM(BOTH FROM whatsapp)) <= 20)) AND ((char_length(TRIM(BOTH FROM cidade)) >= 2) AND (char_length(TRIM(BOTH FROM cidade)) <= 80)) AND (char_length(TRIM(BOTH FROM uf)) = 2) AND ((char_length(TRIM(BOTH FROM area_alvo)) >= 2) AND (char_length(TRIM(BOTH FROM area_alvo)) <= 240)) AND (char_length(COALESCE(descricao_ave, ''::text)) <= 1000) AND ((email IS NULL) OR (char_length(email) <= 150)))`
- **Avaliação:** **ATENÇÃO** — Formulário público com limites de tamanho e campos controlados; não foi identificada proteção anti-abuso/rate limit nesta policy.

### 86. support_ticket_messages_read_participant — `support_ticket_messages`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM support_tickets t   WHERE ((t.id = support_ticket_messages.ticket_id) AND ((t.user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1            FROM master_admins m           WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 87. support_tickets_read_participant — `support_tickets`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

### 88. "admin le as visitas" — `visitas_diarias`
- **Operação / destinatário:** SELECT / `authenticated` (PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM admins   WHERE (admins.user_id = auth.uid())))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Escopo por role e predicado revisados estaticamente; confirmar com testes de integração.

## Interpretação de políticas permissivas

Todas as 88 policies são permissivas; políticas aplicáveis à mesma operação são combinadas por OR. Isso é importante em tabelas com regras de proprietário, administrador e leitura pública. As expressões foram lidas individualmente, mas a confirmação de que os predicados de cada tabela representam o modelo de negócio exige testes com JWT de anon, titular, outro criador, admin e Master.

## Owners, privilégios padrão e herança de roles

- Os scripts não contêm `ALTER ... OWNER TO`; o owner será o papel que executar os DDLs (normalmente o papel administrativo usado pela ferramenta/migration). Não é possível confirmar o owner efetivo sem consultar os catálogos do banco.
- Não há `ALTER DEFAULT PRIVILEGES` nos arquivos revisados. Os privilégios padrão do projeto Supabase e memberships/herança das roles não podem ser determinados apenas pelo repositório.
- `service_role` não recebe acesso explícito às 14 tabelas internas em bloco; recebe somente operações específicas, e `master_audit_log` tem SELECT limitado às colunas necessárias.
- O script declara `USAGE` no schema public para anon/authenticated/service_role.
- **Bloqueio para execução:** antes de aplicar, confirmar owner, default ACLs, memberships, BYPASSRLS e privilégios herdados no ambiente DEV; evitar presumir que GRANTs padrão do projeto correspondem ao snapshot.

## Sequences e extensões

- Quatro colunas foram corrigidas para `GENERATED ALWAYS AS IDENTITY`: `email_reengagement_delivery.id`, `master_audit_log.id`, `master_support_events.id`, `campaign_order_events.id`.
- O script concede `USAGE` nas quatro sequences apenas a `service_role`; sem grants de sequence para anon/authenticated.
- Não há `CREATE SEQUENCE`, `SERIAL` nem `CREATE EXTENSION` explícitos nos arquivos centrais.
- `gen_random_uuid()` depende de suporte do PostgreSQL/Supabase alvo. Rotinas adiadas referenciam `pgcrypto` (por exemplo `gen_random_bytes`/hash), `vault`, `net`, `pg_cron` e `storage`; essas extensões/schemas não são instalados por esta primeira etapa e precisam de pré-requisitos próprios antes de funções/triggers.

## Tabelas sem policies (14)

Todas ficam com RLS ON e sem GRANT para anon/authenticated. O script revoga privilégios de PUBLIC, anon, authenticated e service_role, e depois concede somente o necessário ao backend interno quando identificado.

| Tabela | Uso identificado | Acesso de serviço previsto | Situação |
|---|---|---|---|
| avespet_ia_config | Configuração global IA, lida pela Edge Function de cobrança | SELECT | Seed idempotente incluído; IA continua fechada por padrão |
| avespet_ia_consumo | Contadores de cotas IA, acessados pela função SECURITY DEFINER | Nenhum GRANT direto | Depende da função proprietária e de sua revisão |
| creator_entitlement_overrides | Exceções de recursos/limites Master | SELECT/INSERT/UPDATE/DELETE | Previsto para Edge Function |
| email_reengagement_delivery | Histórico/idempotência de e-mails | SELECT/INSERT/UPDATE | Previsto para Edge Functions |
| email_reengagement_settings | Configuração do agendador | SELECT/UPDATE | Sem seed: exige Vault/segredo; automação não fica pronta nesta etapa |
| email_user_activity | Última atividade do usuário | SELECT | Escrita por RPC SECURITY DEFINER |
| master_audit_log | Auditoria Master | INSERT + SELECT de colunas limitadas | Sequence identity com USAGE para service_role |
| master_notifications | Central de notificações Master | SELECT/INSERT/UPDATE | Previsto para Edge Function |
| master_support_cases | Casos internos de suporte | SELECT/INSERT/UPDATE | Previsto para Edge Function |
| master_support_events | Linha do tempo de suporte | SELECT/INSERT | Sequence identity com USAGE para service_role |
| platform_feature_rollout | Feature rollout | Nenhum uso encontrado no código pesquisado | Dormante; sem grants |
| aves_perdidas_emails_aprovacao | Idempotência de e-mail de aprovação | SELECT/INSERT/UPDATE | Previsto para Edge Function |
| campaign_order_operations | Estado operacional de campanhas | SELECT/INSERT/UPDATE | Previsto para Edge Function/RPC |
| campaign_order_events | Histórico de pedidos | SELECT/INSERT | Sequence identity com USAGE para service_role |

## Funcionalidades e possíveis quebras

- IA: configuração ganha seed fechado; consumo continua restrito à função SECURITY DEFINER. A execução dessa função está fora do pacote atual.
- Master / auditoria / notificações / suporte: dependem das concessões pontuais para service_role e da presença das Edge Functions correspondentes. Se faltarem grants em tabelas auxiliares ou default ACLs, operações podem falhar.
- Reengajamento por e-mail: não pode funcionar apenas com o schema-base; exige seed da tabela de settings, Vault, pg_cron/pg_net e Edge Functions, todos adiados.
- Campanhas: operações Master dependem de `campaign_order_operations` e `campaign_order_events`; grants internos foram previstos. A instalação da função RPC e triggers permanece adiada.
- `platform_feature_rollout`: sem referência funcional localizada; pode permanecer sem grants até definição de uso.
- `aves_perdidas`: pesquisa no código não encontrou chamadas diretas `.from("aves_perdidas")`; as policies agora são restritas ao titular autenticado. A funcionalidade pública atual usa `anuncios_aves_perdidas` e RPCs de projeção.

## Riscos remanescentes

- **BLOQUEADO:** owners, default ACLs, memberships e herança de roles não são verificáveis sem catálogos do banco; não liberar execução com base apenas nesta auditoria estática.
- **BLOQUEADO:** 47 funções SECURITY DEFINER e 14 triggers não foram revalidados semanticamente nesta etapa; arquivo separado e sem execução.
- **ATENÇÃO:** policy pública de anúncios aprovados libera leitura de `anuncios.data`; confirmar que o JSON não contém telefone/e-mail/endereço privado antes de liberar a Data API.
- **ATENÇÃO:** formulário anônimo de solicitação de campanha não mostra rate limit/captcha no RLS; proteção anti-abuso deve ser verificada na camada Edge/API.
- **ATENÇÃO:** policies administrativas em algumas tabelas verificam `admins`, enquanto outras funcionalidades usam `master_admins`; confirmar mapeamento dos papéis.
- **ATENÇÃO:** 9 policies UPDATE omitem WITH CHECK explícito, embora o PostgreSQL use USING como padrão.
- **ATENÇÃO:** as duas tabelas de reservas estão duplicadas em scripts distintos com diferenças de formatação/tipos e constraints. Executar somente 01; nunca executar 02 em seguida.
- **ATENÇÃO:** dependências de extensões/infra e seeds externos permanecem fora da primeira etapa.
