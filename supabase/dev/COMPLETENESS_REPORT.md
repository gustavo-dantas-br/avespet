# Relatório final de auditoria estática — Avespet

## Estado

**Revisão estática concluída na branch `dev-redesign-avespet`. Nenhum SQL executado ou banco consultado.**

## Classificação

| Item | Status | Evidência |
|---|---|---|
| 49 tabelas e ordem | APROVADO | 49 nomes únicos; tabelas antes dos índices |
| 15 FKs internas | APROVADO | zero referências antecipadas |
| 49 índices | APROVADO | todos após tabelas |
| RLS 49/49 | APROVADO | flags presentes no script |
| 88 policies preservadas | APROVADO | mesmos nomes em relação ao baseline estático |
| Privacidade de anuncios.data | APROVADO ESTATICAMENTE | SELECT anon direto revogado; RPC retorna allowlist de sete chaves |
| Perfil público | APROVADO COM ATENÇÃO | RPC separada; WhatsApp somente com consentimento |
| admins/master_admins | APROVADO PARA RLS | helper reconhece ambos; notificações legadas ainda podem ser admins-only |
| Quatro identity columns | APROVADO ESTATICAMENTE | alinhadas às migrations de origem |
| Seed IA | APROVADO COM RESSALVA | insere false em banco vazio; não altera linha preexistente |
| Inserção pública de campanhas | ATENÇÃO | limites de campos, sem rate limit/CAPTCHA |
| Owners/default ACLs/herança | BLOQUEADO | requer catálogos efetivos do banco |
| Sequences identity | APROVADO ESTATICAMENTE | 4 identity e grants USAGE service_role |
| Extensões e funções/triggers | BLOQUEADO | auditoria e instalação separadas |
| Teste banco vazio/JWT/advisors | BLOQUEADO | nenhum SQL ou teste de banco executado |

## Evidências de preservação

- Comparação do baseline `210f19228121d9a1cc885eb842966eb9133f9ef1` com o HEAD: 49 tabelas antes/depois, nenhum nome removido; 88 policies antes/depois, nenhum nome removido.
- A policy de leitura pública direta de anúncios continua presente com `USING(false)`; a leitura pública foi transferida para RPC allowlist e o frontend foi atualizado para usar a RPC.
- A consulta pública de perfil foi transferida para RPC com campos explícitos. O fallback para telefone pessoal legado foi removido intencionalmente; WhatsApp comercial depende de consentimento.
- Nenhuma função, tabela ou policy foi apagada nesta revisão final. As mudanças de comportamento descritas são restrições de privacidade e autorização, com caminho público alternativo.
- Não houve teste funcional executado, então compatibilidade de ponta a ponta ainda precisa de testes no ambiente isolado após autorização futura.

## Correções de segurança já presentes na branch

- Policies administrativas comuns passaram a usar `is_admin_or_master()`.
- A RPC pública de anúncios retorna apenas sete campos allowlist.
- A RPC de perfil público só retorna WhatsApp comercial com consentimento.
- As quatro colunas bigint foram alinhadas às migrations identity.
- O seed de IA é idempotente e preserva configuração existente.

## Pendências críticas

1. Owners, default ACLs, memberships e herança só podem ser confirmados consultando catálogos do banco DEV — não autorizado.
2. Revisar funções SECURITY DEFINER/triggers e quatro novas RPCs/helpers.
3. Implementar proteção antiabuso no formulário de campanhas antes de exposição ampla.
4. Validar os objetos de Storage referidos por `foto`.
5. Testar com JWT anon, titular, outro criador, admin e Master em ambiente isolado, após autorização separada.
6. Não executar `02_reservas_aves_e_pagamentos.sql` após `01_schema_base.sql`.

## Preservação

Nenhum SQL executado. Nenhum projeto Supabase consultado ou alterado. Nenhuma variável Vercel, deploy, merge, main ou produção modificada.
