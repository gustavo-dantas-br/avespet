# Lacunas do schema-base — auditoria da branch dev-redesign-avespet

## Conclusão

Não foi possível produzir com segurança um schema-base integral e fiel usando apenas as definições SQL versionadas encontradas no repositório. Este documento registra o bloqueio em vez de fabricar estruturas que poderiam divergir da aplicação em produção.

## Evidências encontradas

1. `supabase/schema.sql` é insuficiente como baseline: cria apenas `aves` e `despesas`.
2. `supabase/schema_fase_conteudo.sql` declara depender de `admins` e menciona `schema_fase_aprovacoes.sql`, mas esse arquivo não foi encontrado na pasta `supabase`.
3. As migrations incrementais referenciam tabelas centrais preexistentes, incluindo `aves`, `admins`, `anuncios`, `perdidas`, `achados_anilha`, `perfil_criador` e outras.
4. O código de funcionalidades também pressupõe estruturas não definidas no schema legado.
5. Há migrations cuja ordem nominal não garante dependências satisfeitas. Exemplos identificados na revisão:
   - `202611110002_admin_notification_alerts.sql` e `202611110004_push_notification_dispatch.sql` referenciam `notificacoes` antes da migration que cria essa tabela.
   - `20261118_master_confirmar_reencontro.sql` depende de `ave_perdida_reencontros`, criada em `20261118_reencontros_depoimentos.sql`.
6. Alguns scripts contêm destinos HTTP fixos do projeto de produção; não devem ser instalados em desenvolvimento sem correção e revisão.

## Objetos que exigem definição canônica

A lista abaixo é um conjunto inicial de dependências observadas, não uma afirmação de que seja a lista completa:

- `aves`
- `despesas`
- `admins`
- `master_admins`
- `perfil_criador`
- `perfil_criador_privado`
- `anuncios`
- `perdidas`
- `achados_anilha`
- `notificacoes`
- `reservas_aves`
- `reserva_pagamentos`
- `artigos`
- `visitas_diarias`

Para cada tabela é necessário confirmar colunas, tipos, defaults, chaves, FKs, constraints, índices, triggers, RLS e grants.

## Próximo insumo necessário

É necessário obter uma fonte canônica e autorizada do schema atual (por exemplo, um dump somente de DDL sem dados, ou os arquivos originais completos de criação das tabelas) e compará-la com o código versionado.

Não copiar dados de produção. Não exportar linhas de usuários. Se for necessário consultar metadados de produção para recuperar DDL, solicitar autorização específica antes de fazê-lo.

## Não executar ainda

Nenhum arquivo desta pasta instala tabelas ou altera o banco. Não executar migrations, schemas legados, scripts de infraestrutura, seeds ou Edge Functions até que as lacunas acima sejam resolvidas e exista autorização específica para a instalação em `avespet-dev`.
