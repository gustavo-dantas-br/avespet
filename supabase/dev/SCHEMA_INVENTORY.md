# Inventário estrutural — Avespet

**Branch:** `dev-redesign-avespet`  
**Projeto-alvo futuro:** `avespet-dev` (`tmwzpwcrcnmmfpocoaqt`). Nenhuma execução SQL está autorizada por este inventário.  
**Fonte:** snapshot estrutural e revisão estática de repositório; nenhum dado de negócio foi consultado/exportado.

## Contagens verificadas

- 49 tabelas públicas, nomes únicos.
- 49 índices explícitos, todos depois das tabelas.
- 15 FKs internas ao schema public; nenhuma referência antecipada e nenhum ciclo identificado.
- 88 policies, todas auditadas individualmente em [POLICY_AUDIT.md](./POLICY_AUDIT.md).
- RLS habilitado nas 49/49 tabelas.
- Zero policy com destinatário pseudo-role `PUBLIC`; os papéis são explícitos.
- 14 tabelas sem policies; permanecem fechadas a anon/authenticated.
- Quatro colunas ID corrigidas para identity e quatro sequences com USAGE concedido apenas a service_role.
- 63 funções (47 SECURITY DEFINER) e 14 triggers inventariados em arquivo separado, fora da primeira etapa.

## Matriz de acesso

A matriz completa por tabela, papel e operação está em [POLICY_AUDIT.md](./POLICY_AUDIT.md). Resumo: anon tem SELECT em anúncios aprovados, artigos publicados, pacotes publicados, stories publicados e projeção comercial sanitizada; anon tem INSERT apenas no formulário de solicitação de campanha. authenticated tem as permissões de proprietário/admin previstas pelas policies. service_role recebe privilégios específicos nas tabelas internas, não um GRANT ALL genérico.

## RLS e tabelas sem policies

Todas as 49 tabelas ficam com RLS. As 14 sem policies são tabelas internas/operacionais e não recebem GRANT para anon ou authenticated. Acesso de backend é concedido somente onde o código/migrations indicam uso. `platform_feature_rollout` não tem uso encontrado e fica sem grants.

## Owners, ACLs e roles

Os arquivos não definem owners nem ALTER DEFAULT PRIVILEGES. O owner será o papel executor do DDL; privilégios padrão e memberships/herança de roles dependem dos catálogos do banco e permanecem bloqueadores para uma futura execução. Ver [POLICY_AUDIT.md](./POLICY_AUDIT.md).

## Sequences e extensões

Identity columns: `email_reengagement_delivery.id`, `master_audit_log.id`, `master_support_events.id`, `campaign_order_events.id`. Não há SERIAL ou CREATE SEQUENCE explícito. Nenhum CREATE EXTENSION está nos scripts centrais. pgcrypto/Vault/net/pg_cron/storage são dependências de funções e infraestrutura adiadas.

## Reservas

`reservas_aves` e `reserva_pagamentos` aparecem em `01_schema_base.sql` e também em `02_reservas_aves_e_pagamentos.sql`, com duplicidade textual; as diferenças observadas são aliases de tipo equivalentes (`timestamptz`/`timestamp with time zone`), qualificação `public` e formatação. As 7 definições de índice do arquivo 02 já existem no 01. Não foi identificada divergência semântica no DDL das duas tabelas.. Executar somente o schema-base; o arquivo 02 é referência complementar, não uma segunda etapa.

## Limites

DDL, ACLs e policies foram avaliados estaticamente. Não houve execução em banco vazio, teste JWT, advisor, consulta a owners/default ACLs ou validação Data API. Não declarar pacote pronto para aplicação até resolver os bloqueadores do relatório de auditoria.
