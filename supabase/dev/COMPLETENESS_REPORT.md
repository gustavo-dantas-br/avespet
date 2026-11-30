# Relatório de completude — Supabase DEV

## Snapshot e revisão estática

- 49 tabelas `public`, ordenadas por dependências.
- 49 índices após as tabelas.
- 15 FKs internas verificadas; zero referências antecipadas e zero ciclos.
- 88 policies preservadas sem simplificação ou remoção.
- RLS habilitado em 49/49 tabelas; nenhuma exceção.
- GRANTs CRUD mínimos por role/tabela; policies `TO PUBLIC` traduzidas para grants a `anon` e `authenticated`, sem grant a `PUBLIC` ou `service_role`.
- 14 tabelas sem policy permanecem sem grants de aplicação.
- 63 funções inventariadas; 47 SECURITY DEFINER.
- 14 triggers inventariados.
- Reservas e pagamentos incluídos no schema-base.

## Arquivos fora da primeira etapa

Funções, triggers, schemas de infraestrutura, cron, pg_net, Vault, secrets, webhooks, push, e-mail, health checks e integrações externas. `02_reservas_aves_e_pagamentos.sql` é complementar e não deve ser executado após o schema-base.

## Status

Pacote revisado estaticamente na branch `dev-redesign-avespet`. **Nenhum SQL foi executado em qualquer projeto Supabase.** A instalação, validação em banco vazio, advisors e teste Preview continuam pendentes de nova avaliação e autorização separada.
