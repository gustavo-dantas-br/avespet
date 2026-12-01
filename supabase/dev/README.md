# Supabase de desenvolvimento — Avespet

**Branch:** `dev-redesign-avespet`.  
**Status:** revisão estática; SQL não executado; Supabase não consultado nesta última conferência.

## Pacote

- 49 tabelas, 49 índices e 15 FKs internas em ordem.
- 88 policies mantidas; RLS em 49/49 tabelas.
- Leitura pública de anúncios via RPC allowlist; sem SELECT anônimo direto em `anuncios`.
- Perfil comercial público via RPC, com WhatsApp apenas mediante consentimento explícito.
- Policies administrativas comuns reconhecem `admins` e `master_admins` via helper.
- Quatro identity columns alinhadas às migrations.
- Seed IA idempotente: cria a linha desativada em banco vazio e não sobrescreve configuração existente.

## Arquivos e ordem conceitual

1. `00_preflight_base.sql` — somente leitura.
2. `01_schema_base.sql` — 49 tabelas, FKs, índices e seed fechado de configuração IA.
3. `03_security_rls.sql` — RLS, 88 policies, helpers de autorização/RPCs públicas e ACLs.
4. `02_reservas_aves_e_pagamentos.sql` — duplicado/complementar; NÃO executar junto com 01.
5. `04_functions_triggers.sql` — inventário de funções/triggers; NÃO executar nesta etapa.
6. `POLICY_AUDIT.md` — auditoria individual, matriz e riscos.

## Privacidade e papéis

- A policy pública direta de `anuncios` usa `USING(false)`; anon não recebe SELECT direto. A vitrine usa `listar_anuncios_publicos()`, que retorna sete chaves explícitas.
- Perfil comercial usa `listar_perfis_comerciais_publicos()`; WhatsApp exige consentimento comercial explícito, sem fallback para telefone pessoal.
- `is_admin_or_master()` reconhece usuário em `admins` OU `master_admins`. A UI Master continua com autenticação própria via Edge Function.
- Triggers legados de notificação podem ainda endereçar apenas `admins`; revisar em etapa específica.

## Pendências que bloqueiam execução

- Owners, default ACLs, memberships, herança e BYPASSRLS precisam validação por catálogo no DEV.
- Revisar 63 funções/14 triggers originais e quatro helpers/RPCs novos.
- Implementar CAPTCHA/rate limit/deduplicação no envio anônimo de campanhas.
- Validar acesso dos arquivos de Storage usados em anúncios.
- Testar Data API e JWTs após autorização específica.
- Reengajamento exige Vault/cron/pg_net e secrets, todos adiados.

## Segurança operacional

Nenhum SQL executado. Nenhum projeto Supabase consultado ou alterado nesta conferência. Não alterar Production, Vercel, deploy, main ou custos. Qualquer execução futura exige autorização separada.
