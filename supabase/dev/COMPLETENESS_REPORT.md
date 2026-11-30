# Relatório de completude — Supabase DEV

## Snapshot estrutural

- 49 tabelas `public`.
- 49 índices não implícitos.
- 88 policies RLS.
- RLS habilitado para todas as 49 tabelas no script revisado.
- 14 tabelas sem policy permanecem fechadas para `anon` e `authenticated`.
- GRANTs mínimos derivados das policies: somente operações e roles declaradas.
- 63 funções inventariadas; 47 SECURITY DEFINER.
- 14 triggers inventariados.
- Reservas e pagamentos incluídos no schema-base principal.

## Correções desta revisão

- Corrigida a ordem: tabelas antes dos índices.
- Ordenadas tabelas por dependências de FKs; nenhum ciclo interno encontrado.
- Índices marcados com `IF NOT EXISTS`.
- RLS habilitado para as 49 tabelas.
- Policies originais preservadas e grants correspondentes adicionados.
- Documentação atualizada para refletir o pacote real.

## Não incluído na instalação inicial

Funções, triggers, infraestrutura, cron, pg_net, Vault, secrets, webhooks, push, e-mail, health checks e integrações externas. A revisão e instalação desses objetos dependem de etapas próprias.

## Status

Pacote revisado estaticamente, ainda pendente de execução e validação no Supabase DEV. A conclusão só será declarada depois de conferir o estado do banco e testar o Preview. Nenhuma alteração em produção.
