# Lacunas e riscos — revisão estática final

## Corrigido na branch

1. RLS nas 49 tabelas.
2. Destinatários `TO PUBLIC` removidos; papéis explícitos.
3. Policy pública de perfil completo restrita a titular/admin autenticado.
4. Tabela legada `aves_perdidas` restrita a titular autenticado.
5. GRANTs anon/authenticated recalculados por operação/policy.
6. GRANTs service_role pontuais para 12 tabelas internas com uso identificado; nenhuma concessão genérica.
7. Quatro colunas bigint corrigidas para identity; sequences com USAGE restrito.
8. Seed idempotente da configuração de IA criado, mantendo o recurso fechado.

## Atenção

- Nove policies UPDATE não declaram WITH CHECK; PostgreSQL usa USING como verificação padrão, mas explicitar melhora legibilidade.
- Todas as 88 policies são PERMISSIVE; políticas simultâneas são combinadas por OR.
- Inserção anônima de solicitação de campanha tem validações de conteúdo/tamanho, mas RLS não implementa rate limit/captcha.
- JSON `anuncios.data` é público para anúncios ativos/aprovados; verificar ausência de telefone/e-mail/endereço privado.
- Algumas policies administrativas verificam `admins`, enquanto outras áreas usam `master_admins`; confirmar que o conjunto de contas Master está mapeado.
- `reservas_aves` e `reserva_pagamentos` aparecem nos scripts 01 e 02 com diferenças; 02 não deve ser executado.
- `email_reengagement_settings` não tem seed no schema-base; a configuração depende de Vault e cron, adiados.
- Owners/default ACLs/role inheritance não são declarados nos scripts.

## Bloqueado

- Aplicação do SQL sem consulta aos catálogos de owners, default privileges, memberships e ACLs efetivas.
- Instalação de funções/triggers: 47 SECURITY DEFINER e 14 triggers precisam auditoria própria de search_path, EXECUTE, autorização e dependências.
- Extensões/schemas opcionais (pgcrypto, Vault, net, pg_cron, storage) não são instalados nesta etapa.
- Testes JWT/Data API/advisors não foram executados.

Consulte `POLICY_AUDIT.md` para as 88 expressões USING/WITH CHECK, destinatários e matriz de acesso.
