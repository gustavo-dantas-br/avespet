# Ordem de instalação — Supabase DEV

**Projeto-alvo:** `avespet-dev` / `tmwzpwcrcnmmfpocoaqt`.
**Branch:** `dev-redesign-avespet`.

## Sequência aprovada

1. Pré-flight read-only: confirmar projeto, schemas, tabelas e migrations.
2. `01_schema_base.sql`: criar 49 tabelas em ordem topológica de FKs; criar os 49 índices somente depois das relações.
3. `03_security_rls.sql`: habilitar RLS em todas as 49 tabelas; instalar 88 policies; aplicar ACLs mínimas.
4. Verificar via catálogos: tabelas, índices, constraints, policies, RLS e ACLs.
5. Executar advisors de segurança e performance.
6. Testar a Data API e o painel Preview com usuário de teste exclusivo do DEV.

## Arquivos adiados

- `02_reservas_aves_e_pagamentos.sql`: redundante para a instalação, pois tabelas e índices já estão incluídos em `01_schema_base.sql`.
- `04_functions_triggers.sql`: não aplicar nesta etapa. Revisar individualmente 63 funções, incluindo 47 SECURITY DEFINER, e 14 triggers.
- `supabase/infra`: não instalar. Cron, pg_net, Vault, dispatch, push, e-mail, health checks e webhooks ficam desativados.

## Verificações de dependência

- 49 tabelas ordenadas por FKs; nenhum ciclo interno detectado.
- Sete referências antecipadas da versão anterior foram resolvidas pela ordenação.
- `auth.users` é dependência gerenciada pelo Supabase.
- Não copiar dados reais nem credenciais de produção.

## Recuperação

Scripts não contêm DROP, TRUNCATE ou DELETE. Se qualquer migração falhar, parar, ler o erro e consultar o estado real do DEV antes de corrigir. Não executar comandos destrutivos para forçar rollback. As migrations aplicadas ficam registradas no histórico do Supabase.
