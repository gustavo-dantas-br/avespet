# Revisão do schema-base — branch dev-redesign-avespet

## Resultado da revisão estática

O snapshot contém 49 tabelas `public`, incluindo `aves`, `reservas_aves` e `reserva_pagamentos`. A ordem foi corrigida para criar tabelas antes dos índices e respeitar as dependências internas de FKs.

## Correções e controles

1. 49 tabelas ordenadas topologicamente; nenhuma dependência cíclica interna detectada.
2. 15 FKs internas a `public` verificadas; zero referências a tabelas ainda não criadas.
3. 49 índices movidos para depois de todas as tabelas e declarados com `IF NOT EXISTS`.
4. 88 policies originais preservadas sem remoção ou simplificação.
5. RLS habilitado em todas as 49 tabelas. Nenhuma tabela foi isentada: todas contêm ou podem conter dados privados, operacionais, administrativos ou configurações sensíveis.
6. As 14 tabelas sem policy permanecem bloqueadas para `anon`/`authenticated`; não foram inventadas policies para desbloqueá-las.
7. GRANTs limitados a SELECT/INSERT/UPDATE/DELETE, por role e tabela, conforme operações das policies. Quando a policy usa `TO PUBLIC`, os GRANTs são atribuídos somente a `anon` e `authenticated`, não ao pseudo-role PUBLIC. Sem GRANT explícito para `service_role`.

## Limitações e riscos restantes

- Validação estática não substitui execução e teste em banco vazio; nenhum SQL foi executado.
- Policies preservadas podem conter condições amplas ou legadas. Sua segurança efetiva requer revisão semântica individual de `USING` e `WITH CHECK`, além de teste por role.
- Grants globais/default privileges, ownership, sequences, extensões e objetos gerenciados pelo Supabase precisam revisão.
- 63 funções, 47 SECURITY DEFINER e 14 triggers exigem análise individual separada.
- Schemas de infraestrutura, cron, pg_net, Vault, secrets e integrações externas permanecem fora do escopo.
- O snapshot não substitui o histórico original de migrations.

## Segurança

Nenhuma policy foi removida, fundida ou generalizada. Nenhum dado de negócio foi consultado ou exportado. Não há DROP, TRUNCATE ou DELETE nos scripts centrais.
