# Relatório de completude — Fase A

Data: 30/11/2026. Branch: `dev-redesign-avespet`. Fonte primária: metadados do Supabase produção obtidos sem leitura de dados de negócio.

## Resultado

| Área | Resultado | Situação |
|---|---:|---|
| Tabelas public | 49 inventariadas | Estrutura capturada |
| Tabelas avespet_infra | 10 inventariadas | Documentadas como infraestrutura opcional |
| Políticas RLS public | 88/88 | Definições individuais extraídas para SQL |
| Funções/procedures | 63/63 | Corpos completos recuperados por pg_get_functiondef |
| SECURITY DEFINER | 47/47 | Identificadas; dependências estáticas registradas parcialmente por função |
| Triggers public | 14/14 | Definições extraídas |
| Reservas | 2/2 tabelas confirmadas | Divergência resolvida |

## Classificação das funções

**Definição SQL completa recuperável:** 63/63. O catálogo retornou definição integral de cada rotina no escopo `public`, `avespet_infra` e `avespet_private`. Não foram encontradas rotinas sem corpo recuperável nesta consulta. Isso não garante que scripts/migrations correspondentes existam no repositório, nem que extensões, roles, grants, tabelas, secrets ou endpoints estejam disponíveis em DEV.

**SECURITY DEFINER:** 47/63. Cada rotina foi marcada no catálogo e as dependências explícitas identificáveis foram relacionadas em `FUNCTIONS_SECURITY_DEFINER.md`. Dependências dinâmicas/indiretas e objetos acessados sem schema explícito não podem ser provados apenas pelo catálogo/regex; requerem revisão manual linha a linha. O PostgreSQL não registra dependências completas de corpos PL/pgSQL em `pg_depend`.

## RLS — documentação individual

As 88 políticas de `public` foram extraídas de `pg_policies` com nome, tabela, comando, roles, USING e WITH CHECK. O SQL recria policy por policy. Não foram incluídos GRANTs globais ou políticas de schemas gerenciados. Ver `03_security_rls.sql`.

## Reservas — divergência

O catálogo confirma `public.reservas_aves` e `public.reserva_pagamentos`, PKs e FKs. `reserva_pagamentos.reserva_id -> reservas_aves.id ON DELETE CASCADE`; `reservas_aves` referencia `aves`, `clientes`, `posturas` e `auth.users`. A política de pagamentos exige que reserva e pagamento pertençam ao usuário autenticado. Ver `02_reservas_aves_e_pagamentos.sql`.

## Lacunas e bloqueios remanescentes

1. O snapshot de tabelas foi derivado do catálogo e requer revisão de ordenação de criação/FKs e validação sintática num ambiente descartável antes de uso. Não foi executado.
2. Dependências completas de funções PL/pgSQL não são fornecidas por `pg_depend`; a matriz é análise estática parcial e não substitui revisão manual completa.
3. As 10 tabelas `avespet_infra`, seus grants, políticas, extensões, agendamentos e secrets precisam de artefato separado e configuração DEV; não foram ativadas.
4. O SQL de funções contém endpoints que apontavam para produção. No arquivo versionado, esses hosts foram neutralizados com `<DEV_PROJECT_REF>`; o arquivo é evidência de definição, não script executável até parametrização.
5. A contagem do histórico de migrations permanece divergente: 74 reportadas versus 75 nomes listados na coleta anterior.
6. O catálogo de metadados consultado não incluiu dados de negócio, nem configurações completas de Auth/Storage, buckets, Edge Functions, cron jobs, owners e todos os grants.
7. As migrations existentes apresentam dependências fora de ordem e não formam uma cadeia reprodutível por ordenação lexical.

## Verificações desta fase

- Branch confirmada: `dev-redesign-avespet`, head inicial `055400d442386604aa669d89c740840f3d86c0c6`.
- Arquivos SQL/documentação criados exclusivamente nessa branch.
- Nenhum SQL foi executado no Supabase.
- Nenhuma alteração no projeto Supabase, Vercel, `main`, deploy ou merge.
- Nenhum registro real, usuário, ave, cliente ou arquivo foi copiado.
- Nenhum serviço ou plano foi contratado.

**Status:** documentação estrutural preparada para revisão; execução em ambiente de testes continua bloqueada até autorização expressa posterior.
