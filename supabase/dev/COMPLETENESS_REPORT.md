# Relatório final de auditoria estática — Avespet

## Estado

**Revisão estática concluída na branch `dev-redesign-avespet`. Nenhum SQL executado.**

## Classificação

| Item | Status | Evidência |
|---|---|---|
| 49 tabelas e ordem | APROVADO | 49 nomes únicos; tabelas antes dos índices |
| 15 FKs internas | APROVADO | zero referências antecipadas |
| 49 índices | APROVADO | todos após tabelas |
| RLS 49/49 | APROVADO | flags presentes no script |
| Auditoria individual 88 policies | APROVADO COM ATENÇÃO | expressões e destinatários documentados em POLICY_AUDIT.md |
| Destinatários de policies | APROVADO | zero TO PUBLIC; roles explícitas |
| Perfil público | APROVADO COM ATENÇÃO | perfil completo restrito; projeção sanitizada pública |
| Tabela legada aves_perdidas | APROVADO | titular autenticado; sem anon |
| Inserção pública de campanhas | ATENÇÃO | limites de campos, mas anti-abuso precisa validação |
| JSON de anúncios públicos | ATENÇÃO | conferir conteúdo de data antes de Data API |
| Policies administrativas | ATENÇÃO | confirmar papel admins versus master_admins |
| Owners/default ACLs/herança | BLOQUEADO | requer catálogos efetivos do banco |
| Sequences identity | APROVADO ESTATICAMENTE | 4 identity e grants USAGE service_role |
| Extensões | BLOQUEADO PARA FUNÇÕES/INFRA | não são instaladas pelos scripts centrais |
| Duplicidade de reservas | ATENÇÃO | 2 tabelas e 7 índices repetidos; DDL semanticamente equivalente, 02 redundante |
| 14 tabelas sem policies | APROVADO COM ATENÇÃO | RLS ON, sem anon/auth; grants internos pontuais |
| 47 SECURITY DEFINER/14 triggers | BLOQUEADO | auditoria própria ainda necessária |
| Teste banco vazio/JWT/advisors | BLOQUEADO | nenhum SQL ou teste de banco executado |

## Correções feitas nesta revisão

- Restringidas policies de perfil completo e tabela legada de aves perdidas.
- Convertidas policies de proprietário/admin de `TO PUBLIC` para `TO authenticated`; policies realmente públicas explicitam anon/authenticated.
- Recalculados GRANTs por papel e operação.
- Acesso às 14 tabelas internas fechado por padrão, com privilégios service_role pontuais conforme uso localizado.
- Quatro colunas bigint receberam identity e grants de sequence.
- Seed idempotente de configuração IA incluído com liberação temporária false.
- Criado `POLICY_AUDIT.md` com as 88 policies e matriz 49 tabelas.

## Pendências críticas

1. Owners, default ACLs, memberships e herança só podem ser confirmados consultando catálogos no banco DEV — ainda não autorizado.
2. Funções SECURITY DEFINER e triggers precisam revisão separada.
3. Extensões/infra e seed Vault do reengajamento permanecem adiados.
4. Não executar `02_reservas_aves_e_pagamentos.sql` após `01_schema_base.sql`.

## Preservação

Nenhum SQL executado. Nenhum projeto Supabase criado ou alterado. Nenhuma variável Vercel, deploy, merge, main ou produção modificada. Nenhum dado de negócio acessado.
