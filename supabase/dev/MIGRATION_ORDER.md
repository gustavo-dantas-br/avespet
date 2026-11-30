# Ordem de instalação proposta — Supabase DEV

**Projeto-alvo futuro:** `avespet-dev` / `tmwzpwcrcnmmfpocoaqt`.
**Branch:** `dev-redesign-avespet`.
**Status:** plano técnico para avaliação; não autoriza execução SQL.

## Etapas propostas (sujeitas a autorização separada)

1. Preflight somente leitura: confirmar projeto, schemas, tabelas e migrations.
2. `01_schema_base.sql`: criar 49 tabelas em ordem topológica e depois os 49 índices.
3. Verificar tabelas, FKs, constraints e índices.
4. `03_security_rls.sql`: habilitar RLS nas 49 tabelas, aplicar as 88 policies preservadas e os GRANTs mínimos.
5. Conferir flags RLS, policies, ACLs e advisors.
6. Testar Data API e painel Preview com usuário exclusivo de DEV.

## Arquivos adiados

- `02_reservas_aves_e_pagamentos.sql`: evidência complementar redundante; não executar após `01_schema_base.sql`.
- `04_functions_triggers.sql`: não aplicar nesta etapa. Revisar individualmente 63 funções (47 SECURITY DEFINER) e 14 triggers.
- `supabase/infra`: não instalar; cron, pg_net, Vault, dispatch, push, e-mail, health checks e webhooks permanecem desligados.

## Verificações estáticas

- 49 tabelas; 49 índices.
- 15 FKs internas a `public`; zero referências antecipadas; zero ciclos detectados.
- 88 policies; RLS ON em 49/49 tabelas.
- 14 tabelas sem policy permanecem sem GRANTs de aplicação.
- `auth.users` é dependência gerenciada pelo Supabase.

## Recuperação

Os scripts centrais não contêm DROP, TRUNCATE ou DELETE. Em caso de erro numa eventual execução autorizada, interromper, inspecionar o estado real e corrigir o script antes de qualquer repetição. Não usar comandos destrutivos para forçar rollback.
