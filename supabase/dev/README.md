# Supabase de desenvolvimento — Avespet

**Ambiente-alvo futuro:** `avespet-dev` (ref `tmwzpwcrcnmmfpocoaqt`, região `sa-east-1`).
**Branch:** `dev-redesign-avespet`.

## Estado do pacote (estático; ainda não aplicado)

- 49 tabelas `public`, ordenadas por dependências de FKs.
- 49 índices criados após todas as tabelas.
- 88 policies originais preservadas.
- RLS habilitado para as 49 tabelas, sem exceções.
- GRANTs CRUD específicos por tabela e role; policies destinadas a `PUBLIC` não resultam em GRANT a `PUBLIC`, mas em privilégios limitados a `anon` e `authenticated`.
- 14 tabelas sem policies não recebem GRANTs de aplicação e permanecem fechadas.
- 63 funções e 14 triggers inventariados em arquivo separado; não fazem parte da primeira instalação.

## Arquivos e ordem conceitual

1. `00_preflight_base.sql` — somente leitura.
2. `01_schema_base.sql` — 49 tabelas em ordem topológica e 49 índices após as relações.
3. `03_security_rls.sql` — RLS, 88 policies e GRANTs mínimos.
4. `02_reservas_aves_e_pagamentos.sql` — documentação redundante; não executar, pois as duas tabelas e índices já estão em `01_schema_base.sql`.
5. `04_functions_triggers.sql` — inventário não executável nesta fase; depende de revisão específica.

## Princípios de segurança

- Nenhuma execução SQL está autorizada por este pacote.
- Nunca apontar scripts para produção.
- Não copiar usuários, registros, contatos, fotos, tokens ou outros dados reais.
- Não criar policies genéricas para tabelas sem policy no snapshot.
- Não conceder privilégios a `PUBLIC` quando `anon` e `authenticated` são os papéis de aplicação necessários.
- Não conceder GRANT explícito a `service_role`; não ampliar privilégios além de CRUD.
- Não instalar schemas de infraestrutura, cron, pg_net, Vault, webhooks, push, e-mail ou chamadas externas.
- Não fazer deploy, merge, alterar `main` ou variáveis da Vercel.

## Recuperação e validação futura

Os scripts não contêm DROP, TRUNCATE ou DELETE. Uma eventual execução futura exigirá autorização separada, preflight, aplicação por etapas e inspeção do estado real após cada etapa. Se houver falha, interromper; não tentar rollback destrutivo automático.

## Critérios para uma futura avaliação

Conferir 49 tabelas, 49 índices, constraints/FKs, 49 flags RLS, 88 policies, ACLs por role, advisors e comportamento real da Data API. A conclusão só poderá ser declarada após validação em ambiente isolado.
