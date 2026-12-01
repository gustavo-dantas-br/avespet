# Auditoria estática final das 88 policies e matriz de acesso

**Branch:** `dev-redesign-avespet`  
**Revisão do código:** commit-base `210f19228121d9a1cc885eb842966eb9133f9ef1` até a revisão de 01/12/2026.  
**Escopo:** arquivos do GitHub e migrations versionadas; nenhum acesso ao Supabase foi feito nesta conferência.

## Resultado executivo

- 88/88 policies presentes; nenhum nome de policy removido.
- 49/49 tabelas públicas presentes; nenhum nome de tabela removido.
- RLS ON em todas as 49 tabelas.
- Nenhuma policy usa o pseudo-role PostgreSQL `PUBLIC`.
- Policies de administração compartilhada usam `public.is_admin_or_master()`, que aceita `admins` OU `master_admins`.
- A leitura direta pública de `anuncios` foi bloqueada; a vitrine usa RPC com allowlist de campos.
- O perfil comercial público usa RPC separada; WhatsApp só é retornado mediante consentimento explícito.
- A inserção anônima de solicitações de campanha continua aberta com validações de conteúdo, mas sem rate limit/CAPTCHA no banco ou no fluxo direto identificado.
- Nove policies UPDATE omitem WITH CHECK explícito; o PostgreSQL aplica USING como verificação implícita para UPDATE. A explicitação futura é recomendada.
- Nenhum SQL foi executado e nenhuma policy foi testada com JWT real.

## Privacidade da vitrine pública de anúncios

A policy `qualquer um pode ver anuncios aprovados` permanece na contagem de 88, mas seu predicado atual é `USING (false)`. O GRANT de SELECT em `public.anuncios` para anon foi revogado. Portanto, anon não deve consultar diretamente o JSONB integral.

A RPC `public.listar_anuncios_publicos()` é `SECURITY DEFINER`, declara `SET search_path = ''`, filtra `ativo IS TRUE` e `status = 'aprovado'`, e constrói `data` exclusivamente com estas sete chaves:
- `nomeAve`
- `especie`
- `corMutacao`
- `sexo`
- `nascimento`
- `foto`
- `preco`

Ela não copia o JSONB integral, texto livre, telefone, WhatsApp, e-mail, endereço, anilha, dados de tutor ou campos extras do anúncio. O frontend `src/lib/db.js` foi atualizado para chamar essa RPC em vez de fazer SELECT direto.

**Metadados ainda retornados fora de `data`:** `id`, `user_id`, `ativo`, `status`, `visualizacoes` e `cliques`. `user_id` é UUID estável e permite associação com o perfil público; não é contato pessoal, mas é identificador pseudônimo exposto e deve ser considerado na avaliação de privacidade. `foto` é o campo de mídia destinado à vitrine; a autorização/acessibilidade do arquivo de Storage não foi testada.

## Perfil comercial público

A RPC `listar_perfis_comerciais_publicos()` retorna apenas `user_id`, nome do criatório, cidade, UF, logo e WhatsApp comercial. O WhatsApp só é retornado se `autorizaWhatsappComercial = true` e o campo `whatsappComercial` passar pela normalização/validação. Não existe fallback para o telefone pessoal legado `whatsapp`.

Isso é uma alteração intencional de privacidade: criadores sem consentimento comercial explícito podem deixar de exibir WhatsApp na vitrine, sem que o telefone pessoal seja exposto. A função só considera perfis de criadores com anúncio ativo e aprovado.

## Compatibilidade entre admins e master_admins

A função `public.is_admin_or_master()` é `STABLE SECURITY DEFINER`, usa `SET search_path = ''` e compara `auth.uid()` com ambas as tabelas:
- `public.admins`: papel administrativo legado.
- `public.master_admins`: autorização independente do painel Master.

As policies administrativas comuns migradas para esse helper reconhecem qualquer um dos dois grupos. Um usuário apenas em `master_admins` não precisa ser inserido em `admins` para passar nessas policies. Policies explicitamente Master (editorial e suporte) consultam `master_admins` diretamente. A policy de leitura da tabela `admins` continua permitindo somente que cada admin leia sua própria linha; a policy de `master_admins` faz o mesmo para cada Master.

As policies de notificações e perfil também contemplam ambos os papéis. A aplicação mantém os painéis separados: `checkIsAdmin()` consulta o papel legado; `checkIsMaster()` chama a Edge Function `master-check-access`, que valida `master_admins`. Portanto, o painel Master não depende de pertencer a `admins`.

**Ressalvas de integração:** funções/triggers legados de notificação ainda possuem trechos que percorrem `public.admins` para destinatários. Isso pode significar que um usuário Master-only não receba alguns alertas legados destinados aos admins, embora tenha acesso RLS aos dados. Não foi alterado nesta fase. A lista de usuários e a promoção Master são geridas pela camada Master/Edge Function; não há sincronização automática entre as duas tabelas.

## Identidade automática das quatro colunas bigint

No schema-base anterior, as quatro colunas eram `bigint NOT NULL`, sem default ou identity, apesar de suas migrations de origem declararem identity. A revisão passou a usar `bigint GENERATED ALWAYS AS IDENTITY NOT NULL`, reproduzindo o contrato das migrations e criando a sequence associada.

| Tabela/coluna | Definição anterior no schema-base | Migration de origem | Definição de referência |
|---|---|---|---|
| email_reengagement_delivery.id | bigint NOT NULL | 20261117_email_reengagement_5days.sql | bigint GENERATED ALWAYS AS IDENTITY |
| master_audit_log.id | bigint NOT NULL | 20261111150300_master_audit_log.sql | bigint GENERATED ALWAYS AS IDENTITY |
| master_support_events.id | bigint NOT NULL | 20261117_master_support_events_lost_birds.sql | bigint GENERATED ALWAYS AS IDENTITY |
| campaign_order_events.id | bigint NOT NULL | 20261120170554_campaign_order_operations.sql | bigint GENERATED ALWAYS AS IDENTITY |

A mudança evita inserts que precisem inventar IDs manualmente e alinha o schema-base ao histórico versionado. `GENERATED ALWAYS` impede que o cliente forneça um ID arbitrário sem a cláusula especial do PostgreSQL. O script concede `USAGE` nas quatro sequences somente a `service_role`. A compatibilidade real deve ser validada em banco vazio antes de qualquer aplicação.

## Seed de avespet_ia_config

O schema declara `liberacao_temporaria BOOLEAN NOT NULL DEFAULT false`. O seed executa somente:
`INSERT INTO public.avespet_ia_config (id) VALUES (true) ON CONFLICT (id) DO NOTHING;`

Em um banco DEV vazio, cria a linha singleton com `liberacao_temporaria=false` e limites padrão. Em banco que já tenha a linha `id=true`, não atualiza nem sobrescreve qualquer valor. Consequência importante: o seed não re-desativa uma configuração que já esteja habilitada; isso é intencional para não sobrescrever configuração existente. Como o estado do banco não foi consultado, só é possível afirmar que o seed é seguro/idempotente, não que uma linha preexistente esteja atualmente desativada.

## Inserção anônima de solicitacoes_campanhas_aves

A policy permite INSERT para `anon, authenticated`, mas exige:
- status inicial `solicitada`;
- `valor IS NULL` e `observacoes_admin = ''`;
- limites de tamanho para nome, WhatsApp, cidade, UF, área, descrição e e-mail.

Essas validações limitam formato e impedem forjar campos administrativos, mas **não impedem spam, automação, repetição de solicitações ou abuso distribuído**. RLS não é rate limit e não prova a origem da requisição.

**Proteção planejada antes de expor amplamente:** mover a submissão anônima para Edge Function/RPC server-side; validar CAPTCHA/Turnstile; aplicar rate limit por IP e janela temporal, deduplicação e limites por contato; registrar tentativas suspeitas; manter validação server-side; só então revogar INSERT anônimo direto na tabela. Nada disso foi implementado nesta revisão, para não interromper o formulário atual sem substituto.

## Matriz de acesso por tabela, papel e operação

Legenda: S=SELECT, I=INSERT, U=UPDATE, D=DELETE. A matriz combina destinatários das policies com GRANTs explícitos. RLS ainda restringe linhas e colunas; a role service_role é privilegiada e deve ser usada apenas em backend confiável.

| Tabela | RLS | Policies | anon | authenticated | service_role |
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
| `master_audit_log` | ON | 0 | — | — | SI |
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

## Owners, privilégios padrão e herança

Os scripts não declaram `ALTER OWNER` nem `ALTER DEFAULT PRIVILEGES`. Owners efetivos, memberships, herança, BYPASSRLS e ACLs padrão não podem ser provados pelo Git. Continuam bloqueadores para qualquer futura execução até que sejam verificados por uma autorização separada. Nenhuma consulta ao banco foi feita nesta conferência.

## Extensões, funções e triggers

O arquivo `04_functions_triggers.sql` inventaria 63 funções (47 SECURITY DEFINER) e 14 triggers do snapshot original. O arquivo `03_security_rls.sql` agora acrescenta quatro helpers/RPCs SECURITY DEFINER (`is_admin_or_master`, `tem_anuncio_publicado`, `listar_anuncios_publicos`, `listar_perfis_comerciais_publicos`) com `search_path = ''`. Essas quatro funções precisam ser incluídas na revisão de permissões/owners antes de execução. As rotinas de infraestrutura, Vault, cron, net e storage continuam fora do escopo.

## Resultado das 88 policies

### 01. "admin atualiza status dos achados" — `achados_anilha`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 02. "admin ve os achados" — `achados_anilha`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 03. "admin ve a propria linha" — `admins`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — O papel legado admins só lê sua própria linha; Master-only é reconhecido nas policies compartilhadas via is_admin_or_master(), sem exigir inserção em admins.

### 04. agenda_tarefas_delete_owner — `agenda_tarefas`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 05. agenda_tarefas_insert_owner — `agenda_tarefas`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(( SELECT auth.uid() AS uid) = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 06. agenda_tarefas_select_owner — `agenda_tarefas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 07. agenda_tarefas_update_owner — `agenda_tarefas`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** `(( SELECT auth.uid() AS uid) = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 08. "admin aprova ou rejeita qualquer anuncio" — `anuncios`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** `(public.is_admin_or_master())`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 09. "admin ve todos os anuncios" — `anuncios`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 10. "qualquer um pode ver anuncios aprovados" — `anuncios`
- **Operação / destinatário:** SELECT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** `false`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO COM RESTRIÇÃO** — A policy permanece por compatibilidade, mas USING(false) impede leitura direta. A vitrine pública usa a RPC allowlist listar_anuncios_publicos().

### 11. "usuario gerencia seus proprios anuncios" — `anuncios`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 12. "admin consulta todos anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 13. "admin modera anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** `(public.is_admin_or_master())`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 14. "tutor atualiza sua ave perdida para revisao" — `anuncios_aves_perdidas`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text])))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pendente'::text))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 15. "usuario autenticado cadastra seu anuncio pendente" — `anuncios_aves_perdidas`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id) AND (status = 'pendente'::text))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 16. "usuario consulta seus proprios anuncios de aves perdidas" — `anuncios_aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT auth.uid() AS uid) = user_id))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 17. "admin escreve artigos" — `artigos`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** `(public.is_admin_or_master())`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 18. "admin le todos os artigos" — `artigos`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 19. "qualquer um le artigos publicados" — `artigos`
- **Operação / destinatário:** SELECT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** `(publicado = true)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 20. ave_cuidados_delete — `ave_cuidados_registros`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 21. ave_cuidados_insert — `ave_cuidados_registros`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 22. ave_cuidados_select — `ave_cuidados_registros`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 23. ave_cuidados_update — `ave_cuidados_registros`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = ave_cuidados_registros.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 24. "tutor consulta seu reencontro" — `ave_perdida_reencontros`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(user_id = ( SELECT auth.uid() AS uid))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 25. "admin ve todas as aves" — `aves`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 26. "usuario atualiza suas proprias aves" — `aves`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 27. "usuario insere suas proprias aves" — `aves`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 28. "usuario remove suas proprias aves" — `aves`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 29. "usuario ve suas proprias aves" — `aves`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 30. "Permitir inserção de aves perdidas" — `aves_perdidas`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() IS NOT NULL) AND (auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 31. "Permitir leitura pública de aves perdidas" — `aves_perdidas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `auth.uid() = user_id`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 32. "catalogo publicado somente leitura" — `campaign_packages`
- **Operação / destinatário:** SELECT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** `is_published`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 33. "usuario atualiza seus proprios clientes" — `clientes`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 34. "usuario insere seus proprios clientes" — `clientes`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 35. "usuario remove seus proprios clientes" — `clientes`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 36. "usuario ve seus proprios clientes" — `clientes`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 37. "criador consulta propria assinatura" — `creator_subscriptions`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 38. "usuario atualiza suas proprias despesas" — `despesas`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 39. "usuario insere suas proprias despesas" — `despesas`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 40. "usuario remove suas proprias despesas" — `despesas`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 41. "usuario ve suas proprias despesas" — `despesas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 42. email_news_preferences_own_select — `email_news_preferences`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 43. "usuario atualiza seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 44. "usuario insere seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 45. "usuario remove seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 46. "usuario ve seus proprios fornecedores" — `fornecedores`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 47. "usuario atualiza suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 48. "usuario insere suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 49. "usuario remove suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 50. "usuario ve suas proprias indicacoes" — `indicacoes`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 51. "master consulta sua propria permissao" — `master_admins`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(user_id = ( SELECT auth.uid() AS uid))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Cada usuário autenticado só lê a própria linha em master_admins; não concede gestão de acessos.

### 52. "usuario atualiza suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 53. "usuario insere suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 54. "usuario remove suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 55. "usuario ve suas proprias mutacoes" — `mutacoes`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 56. notificacoes_select_proprias — `notificacoes`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 57. notificacoes_update_proprias — `notificacoes`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** `((user_id = ( SELECT auth.uid() AS uid)) AND ((audience = 'cliente'::text) OR ((audience = 'admin'::text) AND ((EXISTS ( SELECT 1    FROM admins a   WHERE (a.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 58. "usuario gerencia seus proprios registros de perdida" — `perdidas`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 59. "qualquer um pode ver o perfil publico" — `perfil_criador`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id) OR EXISTS (SELECT 1 FROM admins a WHERE a.user_id = auth.uid()) OR EXISTS (SELECT 1 FROM master_admins m WHERE m.user_id = auth.uid())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 60. "usuario atualiza seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 61. "usuario insere seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 62. "usuario ve seu proprio perfil" — `perfil_criador`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 63. "admin consulta dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 64. "criador atualiza seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 65. "criador cadastra seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 66. "criador ve seus dados privados" — `perfil_criador_privado`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 67. "vitrine somente vendedor aprovado" — `perfis_comerciais_publicos`
- **Operação / destinatário:** SELECT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** `public.tem_anuncio_publicado(user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 68. "criador consulta proprios pagamentos" — `platform_payment_records`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 69. "planos ativos visiveis" — `platform_plans`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(is_active = true)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 70. "usuario atualiza suas proprias posturas" — `posturas`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 71. "usuario insere suas proprias posturas" — `posturas`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 72. "usuario remove suas proprias posturas" — `posturas`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 73. "usuario ve suas proprias posturas" — `posturas`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 74. "Users can read own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 75. "Users can register own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 76. "Users can revoke own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** DELETE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 77. "Users can update own push subscriptions" — `push_subscriptions`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(auth.uid() = user_id)`
- **WITH CHECK:** `(auth.uid() = user_id)`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 78. "criador gerencia pagamentos de suas reservas" — `reserva_pagamentos`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1    FROM reservas_aves r   WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid))))))`
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1    FROM reservas_aves r   WHERE ((r.id = reserva_pagamentos.reserva_id) AND (r.user_id = ( SELECT auth.uid() AS uid))))))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 79. "criador gerencia suas reservas" — `reservas_aves`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `(( SELECT auth.uid() AS uid) = user_id)`
- **WITH CHECK:** `((( SELECT auth.uid() AS uid) = user_id) AND ((cliente_id IS NULL) OR (EXISTS ( SELECT 1    FROM clientes c   WHERE ((c.id = reservas_aves.cliente_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))) AND ((ave_id IS NULL) OR (EXISTS ( SELECT 1    FROM aves a   WHERE ((a.id = reservas_aves.ave_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))) AND ((postura_id IS NULL) OR (EXISTS ( SELECT 1    FROM posturas p   WHERE ((p.id = reservas_aves.postura_id) AND (p.user_id = ( SELECT auth.uid() AS uid)))))))`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 80. editorial_master_insert — `reunion_editorial_stories`
- **Operação / destinatário:** INSERT / `authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **Avaliação:** **APROVADO** — A autorização Master é conferida diretamente por master_admins; o escopo de leitura/alteração é limitado ao conteúdo editorial ou aos chamados.

### 81. editorial_master_read — `reunion_editorial_stories`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — A autorização Master é conferida diretamente por master_admins; o escopo de leitura/alteração é limitado ao conteúdo editorial ou aos chamados.

### 82. editorial_master_update — `reunion_editorial_stories`
- **Operação / destinatário:** UPDATE / `authenticated` (AS PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **WITH CHECK:** `(EXISTS ( SELECT 1    FROM master_admins   WHERE (master_admins.user_id = ( SELECT auth.uid() AS uid))))`
- **Avaliação:** **APROVADO** — A autorização Master é conferida diretamente por master_admins; o escopo de leitura/alteração é limitado ao conteúdo editorial ou aos chamados.

### 83. editorial_public_read — `reunion_editorial_stories`
- **Operação / destinatário:** SELECT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** `((state = 'scheduled'::text) AND (publish_at <= now()))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 84. "admins gerenciam campanhas" — `solicitacoes_campanhas_aves`
- **Operação / destinatário:** ALL / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** `(public.is_admin_or_master())`
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

### 85. "publico solicita campanha" — `solicitacoes_campanhas_aves`
- **Operação / destinatário:** INSERT / `anon, authenticated` (AS PERMISSIVE)
- **USING:** —
- **WITH CHECK:** `((status = 'solicitada'::text) AND (valor IS NULL) AND (observacoes_admin = ''::text) AND ((char_length(TRIM(BOTH FROM nome_contato)) >= 2) AND (char_length(TRIM(BOTH FROM nome_contato)) <= 100)) AND ((char_length(TRIM(BOTH FROM whatsapp)) >= 8) AND (char_length(TRIM(BOTH FROM whatsapp)) <= 20)) AND ((char_length(TRIM(BOTH FROM cidade)) >= 2) AND (char_length(TRIM(BOTH FROM cidade)) <= 80)) AND (char_length(TRIM(BOTH FROM uf)) = 2) AND ((char_length(TRIM(BOTH FROM area_alvo)) >= 2) AND (char_length(TRIM(BOTH FROM area_alvo)) <= 240)) AND (char_length(COALESCE(descricao_ave, ''::text)) <= 1000) AND ((email IS NULL) OR (char_length(email) <= 150)))`
- **Avaliação:** **ATENÇÃO** — Campos e estado são limitados, mas a policy não implementa CAPTCHA, rate limit, deduplicação por origem ou proteção contra spam.

### 86. support_ticket_messages_read_participant — `support_ticket_messages`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(EXISTS ( SELECT 1    FROM support_tickets t   WHERE ((t.id = support_ticket_messages.ticket_id) AND ((t.user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1            FROM master_admins m           WHERE (m.user_id = ( SELECT auth.uid() AS uid))))))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — A autorização Master é conferida diretamente por master_admins; o escopo de leitura/alteração é limitado ao conteúdo editorial ou aos chamados.

### 87. support_tickets_read_participant — `support_tickets`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM master_admins m   WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — A autorização Master é conferida diretamente por master_admins; o escopo de leitura/alteração é limitado ao conteúdo editorial ou aos chamados.

### 88. "admin le as visitas" — `visitas_diarias`
- **Operação / destinatário:** SELECT / `authenticated` (AS PERMISSIVE)
- **USING:** `(public.is_admin_or_master())`
- **WITH CHECK:** —
- **Avaliação:** **APROVADO** — Predicado registrado para revisão/testes com JWT. A condição efetiva é a expressão literal abaixo.

## Riscos e pendências

- **BLOQUEADO:** owners, default ACLs, memberships/herança/BYPASSRLS e permissões efetivas requerem catálogos do banco DEV.
- **BLOQUEADO:** teste real de Data API, JWTs anon/titular/outro criador/admin/Master, advisors e aplicação em banco vazio não foi executado.
- **BLOQUEADO:** revisão integral das 63 funções originais/14 triggers permanece separada; quatro RPCs/helpers novos também precisam ser adicionados à revisão específica.
- **ATENÇÃO:** UUID `user_id` e metadados de métricas são retornados pela RPC pública de anúncios; avaliar minimização futura.
- **ATENÇÃO:** acessibilidade/privacidade dos objetos apontados por `foto` não foi testada no Storage.
- **ATENÇÃO:** Master-only não recebe necessariamente notificações de funções/triggers legados que iteram apenas `admins`; revisar destinatários numa fase própria.
- **ATENÇÃO:** formulário anônimo não possui rate limit/CAPTCHA implementado.
- **ATENÇÃO:** 9 policies UPDATE omitem WITH CHECK explícito, embora USING seja aplicado implicitamente pelo PostgreSQL.
- **ATENÇÃO:** as tabelas de reservas e seus sete índices aparecem duplicados em 01 e 02; executar somente 01.
- **ATENÇÃO:** o seed IA não altera linha preexistente; se já estiver liberada, não a desativa.

**Conclusão:** revisão estática de policies e código concluída; não equivale a aprovação para executar SQL.
