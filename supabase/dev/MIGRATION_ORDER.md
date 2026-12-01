# Ordem de execução proposta — NÃO AUTORIZADA

Este arquivo é plano técnico, não permissão de executar SQL.

## Pré-condições bloqueadoras

1. Confirmar no DEV owners, ACLs padrão, memberships/herança de roles e privilégios efetivos.
2. Revisar as 47 funções SECURITY DEFINER e 14 triggers.
3. Confirmar dependências de extensões, Data API e schemas gerenciados.
4. Validar campos públicos do JSON de anúncios e controles anti-abuso do formulário de campanhas.
5. Confirmar que nenhuma outra conversa/commit alterou a branch após esta revisão.

## Sequência conceitual após eventual autorização separada

1. Preflight somente leitura.
2. `01_schema_base.sql`: 49 tabelas, 15 FKs internas, 49 índices e seed fechado IA.
3. Validar constraints, FKs, indexes, identity sequences e seed.
4. `03_security_rls.sql`: RLS 49/49, 88 policies e GRANTs específicos.
5. Validar owners, policies, ACLs, memberships, Data API e advisors.
6. Testar com JWT anon, titular, outro criador, admin e Master.
7. Testar Preview somente após aprovar a etapa de instalação.

## Não executar

- `02_reservas_aves_e_pagamentos.sql`: duplica duas tabelas/índices do schema-base.
- `04_functions_triggers.sql`: fora da primeira etapa.
- SQL de infra, Vault, cron, pg_net, push, e-mail, webhooks ou secrets.

Nenhuma execução SQL está autorizada no momento.
