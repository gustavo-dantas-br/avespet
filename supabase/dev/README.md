# Supabase de desenvolvimento — Avespet

**Branch:** `dev-redesign-avespet`.  
**Projeto-alvo futuro:** `avespet-dev`.  
**Status:** revisão estática; SQL não executado.

## Pacote

- 49 tabelas e 49 índices em ordem; 15 FKs internas sem referência antecipada.
- 88 policies preservadas em quantidade e auditadas individualmente.
- RLS em 49/49 tabelas.
- Nenhum destinatário pseudo-role `PUBLIC`; uso explícito de `anon`/ `authenticated`.
- GRANTs CRUD limitados por papel/tabela; 14 tabelas internas fechadas a roles públicas.
- Quatro identity sequences com USAGE concedido somente a service_role.
- Seed idempotente de `avespet_ia_config` incluído, mantendo IA desligada por padrão.

## Arquivos e ordem conceitual

1. `00_preflight_base.sql` — somente leitura.
2. `01_schema_base.sql` — 49 tabelas, FKs, 49 índices e seed fechado de configuração IA.
3. `03_security_rls.sql` — RLS, 88 policies e ACLs explícitas.
4. `02_reservas_aves_e_pagamentos.sql` — duplicado/complementar; NÃO executar junto com 01.
5. `04_functions_triggers.sql` — inventário de funções/triggers; NÃO executar nesta etapa.
6. `POLICY_AUDIT.md` — auditoria individual e matriz de acesso.

## Achados de segurança corrigidos

- A antiga policy pública de `perfil_criador` foi restringida a titular/admin autenticado; vitrine pública deve usar `perfis_comerciais_publicos`.
- A tabela legada `aves_perdidas` passou a aceitar leitura/inserção apenas do titular autenticado.
- Policies de proprietário/admin que estavam em `TO PUBLIC` passaram a `TO authenticated`; leituras realmente públicas usam `TO anon, authenticated`.
- GRANTs foram regenerados a partir das policies, sem privilégios anônimos para tabelas de proprietário.
- Quatro IDs bigint que estavam sem identity foram corrigidos.

## Pendências que bloqueiam execução

- Confirmar owners, default ACLs, memberships e herança de roles no banco DEV.
- Revisar 47 funções SECURITY DEFINER e 14 triggers antes de instalar.
- Validar Data API e os grants de service_role em tabelas auxiliares não revogadas explicitamente.
- Confirmar campos no JSON de anúncios públicos.
- Verificar anti-abuso/rate-limit no formulário público de campanhas.
- Reengajamento exige seed de settings/Vault e infra; não funciona somente com 01/03.

## Segurança operacional

Nenhum SQL foi executado em qualquer projeto Supabase. Não copiar dados reais. Não alterar Production, Vercel, deploy, main ou custos. Qualquer futura execução exige autorização separada e preflight no projeto correto.
