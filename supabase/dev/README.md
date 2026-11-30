# Supabase de desenvolvimento — Avespet

**Ambiente-alvo exclusivo:** projeto `avespet-dev` (ref `tmwzpwcrcnmmfpocoaqt`, região `sa-east-1`).
**Branch de trabalho:** `dev-redesign-avespet`.

## Estado da preparação

O pacote contém um snapshot de DDL obtido de metadados estruturais, sem exportação de linhas de negócio:

- 49 tabelas do schema `public`, com colunas, defaults, constraints e FKs.
- 49 índices não implícitos.
- 88 policies RLS recuperadas individualmente.
- RLS habilitado para todas as 49 tabelas; 14 tabelas sem policy permanecem fechadas a `anon` e `authenticated`.
- GRANTs limitados às operações e roles indicadas nas policies existentes.
- 63 funções e 14 triggers documentados em arquivo separado, mas **não fazem parte desta instalação inicial**.

## Ordem de aplicação

1. `01_schema_base.sql` — tabelas ordenadas topologicamente pelas FKs e índices depois das tabelas.
2. `03_security_rls.sql` — RLS em todas as tabelas, policies e ACLs.
3. Verificação por catálogos, advisors e teste da Data API.
4. `02_reservas_aves_e_pagamentos.sql` é documentação redundante: ambas as tabelas e os sete índices já estão incluídos em `01_schema_base.sql`. Não executar em sequência.
5. `04_functions_triggers.sql` fica adiado para revisão individual de dependências, SECURITY DEFINER, grants e destinos externos.

## Limites de segurança

- Nunca apontar scripts para produção.
- Não copiar usuários, registros, contatos, fotos, tokens ou outros dados reais.
- Não executar scripts de `supabase/infra`.
- Não ativar cron, pg_net, Vault, webhooks, push, e-mails ou chamadas externas nesta fase.
- Não criar policies genéricas para tabelas que não possuem policy no snapshot.
- Não conceder acesso a `service_role` via scripts deste pacote.
- Não fazer deploy, merge ou alterações na Vercel Production.

## Rollback e recuperação

A instalação é aditiva: cria relações, índices, policies, RLS e grants no projeto DEV vazio. Não há DROP, TRUNCATE ou DELETE nos scripts. Se uma etapa falhar, parar e diagnosticar; não tentar compensar com comandos destrutivos. Em projeto DEV recém-criado, a recuperação preferencial é corrigir o script e reaplicar apenas comandos idempotentes, preservando o histórico de migrations e verificando o estado real antes de qualquer repetição.

## Critérios de validação

- 49 tabelas e 49 índices esperados.
- RLS habilitado nas 49 tabelas.
- 88 policies instaladas.
- GRANTs correspondentes às policies, sem grants amplos adicionais.
- Nenhuma função/trigger/integração externa instalada nesta etapa.
- Login e leitura do painel do criador testados no Preview conectado ao DEV.
