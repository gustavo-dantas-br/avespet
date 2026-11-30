# Supabase de desenvolvimento — Avespet

Ambiente-alvo: projeto `avespet-dev` (região `sa-east-1`).
Branch de trabalho: `dev-redesign-avespet`.

## Estado desta preparação

Esta pasta contém documentação e verificações somente de leitura. **Ainda não contém um schema-base completo executável.** O repositório versiona migrations incrementais e alguns schemas isolados, mas não contém a definição original e integral das tabelas centrais do produto.

Não é seguro inventar colunas, constraints, relacionamentos, triggers ou políticas para tabelas como `aves`, `anuncios`, `perdidas`, `admins` e `perfil_criador`. Essas estruturas são referenciadas por funcionalidades e migrations, porém suas definições canônicas não estão disponíveis no conjunto de arquivos analisado.

## Regras de isolamento

- Nunca apontar scripts de desenvolvimento para o projeto Supabase de produção.
- Não copiar usuários, registros, contatos, fotos, tokens ou outros dados reais.
- Não instalar automaticamente scripts de `supabase/infra`.
- Não ativar cron, pg_net, webhooks, push, e-mails ou chamadas externas nesta fase.
- Não usar `supabase/schema.sql` como schema integral: ele é um legado reduzido e não representa o banco atual.
- Não executar migrations até que o inventário de dependências e o schema-base sejam validados.
- Qualquer execução futura deve ser explicitamente autorizada e limitada ao projeto `avespet-dev`.

## Arquivos

- `00_preflight_base.sql`: consulta somente leitura para verificar a presença de relações centrais.
- `BASE_SCHEMA_GAPS.md`: lacunas e evidências que impedem produzir um schema-base fiel neste momento.

## Critério para liberar a instalação

1. Recuperar as definições canônicas das tabelas centrais e seus tipos/constraints.
2. Conferir os campos usados pelo frontend, RPCs, triggers, Edge Functions e policies.
3. Resolver a ordem de dependência das migrations.
4. Remover ou parametrizar destinos fixos de produção nos scripts que venham a ser usados em desenvolvimento.
5. Revisar RLS e grants tabela por tabela.
6. Executar a instalação somente após autorização específica, no projeto de desenvolvimento.
