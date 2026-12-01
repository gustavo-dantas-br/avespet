# Inventário estrutural — Avespet

**Branch:** `dev-redesign-avespet`  
**Fonte:** schema e código versionados; nenhuma consulta ao Supabase nesta conferência.  
**Execução SQL:** não autorizada.

## Contagens

- 49 tabelas públicas, nomes únicos.
- 49 índices explícitos, todos depois das tabelas.
- 15 FKs internas ao schema public; nenhuma referência antecipada.
- 88 policies preservadas e auditadas individualmente.
- RLS habilitado em 49/49 tabelas.
- Nenhuma policy usa pseudo-role `PUBLIC`.
- 14 tabelas sem policies permanecem fechadas para anon/authenticated.
- Quatro identity columns alinhadas às migrations.
- 63 funções e 14 triggers inventariados em `04_functions_triggers.sql`; mais quatro helpers/RPCs SECURITY DEFINER definidos em `03_security_rls.sql`.

## Matriz e privacidade

A matriz completa está em [POLICY_AUDIT.md](./POLICY_AUDIT.md). A vitrine de anúncios não lê `anuncios.data` diretamente: a RPC allowlist retorna sete campos e o SELECT anon na tabela está revogado. O perfil comercial é projetado por RPC; WhatsApp depende de consentimento.

## Papéis

`is_admin_or_master()` reconhece identidades em `admins` ou `master_admins` nas policies comuns. A UI Master valida sua autorização por Edge Function. Triggers de notificação legados ainda podem direcionar alertas somente a `admins`.

## Sequences

Identity columns: `email_reengagement_delivery.id`, `master_audit_log.id`, `master_support_events.id`, `campaign_order_events.id`. As quatro migrations de origem também usam GENERATED ALWAYS AS IDENTITY. O schema-base anterior tinha bigint NOT NULL sem default/identity. Grants USAGE são restritos a service_role.

## IA

Seed: `INSERT ... ON CONFLICT (id) DO NOTHING`. Banco vazio cria singleton com `liberacao_temporaria=false`; linha existente é preservada, inclusive se já estiver liberada.

## Reservas

`reservas_aves` e `reserva_pagamentos` aparecem em 01 e 02; as definições e sete índices são duplicados. Executar somente o schema-base.

## Limites

Não houve execução em banco vazio, teste JWT, advisor, consulta a owners/default ACLs, validação Data API ou teste de Storage. O formulário anônimo de campanhas não tem rate limit/CAPTCHA identificado. Não declarar pacote pronto para aplicação.
