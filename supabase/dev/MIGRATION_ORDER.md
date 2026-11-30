# Ordem de reconstrução — pendente de aprovação de execução

Este documento orienta a revisão; **nenhum SQL foi executado**.

1. Confirmar schemas gerenciados Supabase e extensões necessárias no projeto dev.
2. Aplicar tabelas-base em ordem topológica: `auth.users` é gerenciado; tabelas referenciadas como `aves`, `clientes`, `posturas`, `admins`, `master_admins` devem preceder dependentes.
3. Criar `reservas_aves` antes de `reserva_pagamentos`; criar `anuncios_aves_perdidas` antes de `achados_anilha`, `ave_perdida_reencontros` e tabelas de aprovação.
4. Aplicar constraints e índices após as tabelas-alvo. Rever FKs com dependências circulares e índices parciais.
5. Aplicar RLS e políticas, depois GRANTs/ACLs cuidadosamente revisados.
6. Criar funções auxiliares antes das funções consumidoras; criar triggers somente depois das funções.
7. Manter infraestrutura `avespet_infra`, pg_cron, pg_net, Vault, dispatch, push e e-mail desativados até revisão e configuração exclusiva de DEV.
8. Não aplicar scripts `supabase/infra` nem migrations com URL hardcoded para produção.

## Divergências/dependências conhecidas nas migrations

- `202611110002_admin_notification_alerts.sql` faz backfill em `notificacoes` antes da criação da tabela em `20261111_central_notificacoes.sql`.
- `202611110004_push_notification_dispatch.sql` instala trigger sobre `notificacoes` antes de a tabela existir na ordem lexical atual.
- `20261118_master_confirmar_reencontro.sql` altera `ave_perdida_reencontros` antes da criação em `20261118_reencontros_depoimentos.sql`.
- Há migrations com convenções de timestamp diferentes; ordem lexical não deve ser considerada fonte confiável.
- O repositório não possui um schema-base canônico histórico completo. `supabase/schema.sql` é legado e não representa o estado de produção.
- A consulta anterior reportou 74 migrations, mas a lista nominal enumerada contém 75 entradas; a contagem final precisa ser reconciliada com o histórico de migrações antes de automação.

## Infraestrutura bloqueada

Migrations e scripts infra têm endpoints explícitos do projeto de produção (push dispatch, e-mail de reengajamento, health checks, dispatch config). Não executar nem copiar esses endpoints para DEV. O host foi neutralizado apenas no snapshot de funções; outros scripts de infra ainda precisam parametrização antes de qualquer uso.
