# Lacunas e riscos — revisão estática final

## Corrigido na branch

1. RLS nas 49 tabelas.
2. Destinatários `TO PUBLIC` removidos; papéis explícitos.
3. Leitura direta pública de `anuncios` bloqueada; vitrine substituída por RPC com allowlist de sete campos.
4. Perfil comercial público separado por RPC; WhatsApp exige consentimento explícito e não usa fallback para telefone pessoal.
5. Policies administrativas comuns aceitam `admins` ou `master_admins` via `is_admin_or_master()`.
6. Tabela legada `aves_perdidas` restrita ao titular autenticado.
7. GRANTs por papel/operação, com privilégios pontuais para service_role.
8. Quatro colunas bigint alinhadas às migrations com identity.
9. Seed idempotente IA inserido sem sobrescrever linha existente.

## Atenção

- A RPC pública de anúncios retorna sete chaves permitidas em `data`; também retorna metadados `id`, `user_id`, status e métricas. O UUID é um identificador pseudônimo público.
- O campo `foto` depende das permissões do Storage, que não foram verificadas.
- Master-only passa nas policies comuns pelo helper, mas o painel legado continua condicionado a `admins`; a área Master usa verificação separada por Edge Function. Triggers de notificação legados ainda podem notificar apenas `admins`.
- Inserção anônima de campanha limita campos e estado, mas não tem rate limit/CAPTCHA. Planejar Edge Function, CAPTCHA/Turnstile, limite por IP/janela e deduplicação antes de revogar INSERT direto.
- Nove policies UPDATE não declaram WITH CHECK; PostgreSQL aplica USING como verificação padrão, mas explicitar melhora legibilidade.
- Todas as 88 policies são PERMISSIVE e se combinam por OR quando aplicáveis.
- Seed IA usa ON CONFLICT DO NOTHING: banco DEV vazio inicia desativado; linha preexistente é preservada, mesmo que já esteja liberada.
- `reservas_aves` e `reserva_pagamentos` e sete índices são repetidos nos scripts 01 e 02; 02 não deve ser executado.
- Owners, default ACLs, memberships e herança de roles não são declarados nos scripts.

## Bloqueado

- Aplicação SQL sem validar owners, default privileges, memberships, BYPASSRLS e ACLs efetivas no DEV.
- Testes de JWT/Data API, advisors e banco vazio não foram executados.
- As 63 funções originais/14 triggers, mais quatro helpers/RPCs novos no 03, precisam revisão específica antes de instalação.
- Extensões/schemas opcionais (pgcrypto, Vault, net, pg_cron, storage) não são instalados nesta etapa.

Consulte `POLICY_AUDIT.md` para as 88 policies, matriz, allowlist pública e justificativas.
