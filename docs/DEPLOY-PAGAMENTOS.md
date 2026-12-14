# Publicação de campanhas e assinaturas

Estado em 14/12/2026: as 16 migrações novas foram aplicadas no destino abaixo.
O lote foi validado em um container isolado, sem rede, com o schema remoto e
uma cópia dos dados de `public` e `auth`. A migração de lifecycle foi ajustada
para não executar `CREATE EXTENSION` quando `pg_cron` ou `pg_net` já existe,
evitando os event triggers de privilégios da plataforma nessa situação.
O diretório de publicação contém 75 migrações recuperadas e as 16 novas;
o histórico legado da raiz ainda não foi normalizado.

Foram publicadas e conferidas como `ACTIVE` as 11 funções deste pacote:
`asaas-customer`, `checkout`, `campaign-checkout`, `creator-billing`,
`master-asaas-connection`, `master-manage-billing`, `avespet-ia-chat`,
`notify-approved-lost-bird`, `asaas-webhook`, `campaign-lifecycle` e
`creator-billing-lifecycle`. As três últimas usam tokens próprios, com JWT
da plataforma desativado; as outras oito mantêm a verificação JWT.
O código anterior das três funções já existentes foi guardado no diretório
privado `functions-backup` junto com os metadados anteriores.

Os secrets de preparação (`ASAAS_ENV=production`, modos de e-mail `preview` e
flags de novas contratações `false`) e os três tokens de autenticação foram
configurados. Os tokens estão em um arquivo privado local:
`.avespet-local/deploy-production/runtime-secrets.env`. O `RESEND_API_KEY` já
existente foi preservado. A presença de `ASAAS_API_KEY` foi confirmada no painel
de secrets e os agendadores foram conectados ao Vault. Chamadas autenticadas dos
dois agendadores retornaram HTTP 200; chamadas sem token retornaram HTTP 401.
O webhook recusou requisição sem token e validou o token configurado, retornando
HTTP 422 para um corpo vazio, sem simular eventos financeiros.

Este pacote inclui o frontend para publicação pelo push em `main`. Confirmar o
deploy da Vercel e o domínio após o push. Ainda falta associar o webhook no Asaas,
validar a credencial por uma consulta ao provedor e conferir os fluxos com uma
conta Master e uma conta do piloto. Não considerar o fluxo financeiro de
produção validado por essa etapa.

Destino confirmado em 14/12/2026: o frontend de `https://www.avespet.com.br/`
usa `https://tnnpzitijvklbnwptsuq.supabase.co`. O projeto `tmwzpwcrcnmmfpocoaqt`
é separado e não é o destino deste procedimento.

## Histórico e pacote de migrações

Os arquivos antigos em `supabase/migrations` têm versões diferentes do histórico
da produção. Não executar `db push` diretamente nessa pasta nem marcar em lote
as versões antigas como aplicadas. A comparação deve considerar o SQL e o schema,
não apenas o nome dos arquivos.

Para preparar um diretório isolado, executar na raiz do repositório, em PowerShell:

```powershell
$releasePath = Join-Path (Get-Location) '.avespet-local/deploy-production'
New-Item -ItemType Directory -Path (Join-Path $releasePath 'supabase/migrations') -Force | Out-Null
npx supabase migration fetch --remote=tnnpzitijvklbnwptsuq --workdir $releasePath
```

Esse comando recupera o histórico remoto sem modificar o banco. Conferir que
nenhuma das 16 novas migrações de dezembro já está no histórico antes de copiar
os arquivos locais correspondentes para esse diretório. Não sobrescrever uma
migração já aplicada com outra versão do arquivo.

O lote preparado nesta publicação vai de `20261208220000_asaas_customers.sql`
até `20261213200600_campaign_checkout_reach_snapshot.sql`, com 16 arquivos.
Não inclui seeds, fixtures de teste nem configuração Sandbox.

```powershell
npx supabase db push --dry-run --remote=tnnpzitijvklbnwptsuq --workdir .avespet-local/deploy-production
```

O dry run deve apresentar somente as migrações novas. Ele não verifica a execução
do SQL: antes da aplicação remota, restaurar o schema em um banco descartável e
executar o lote nesse banco. Conferir também os efeitos sobre dados existentes.

## Recuperação e verificações

Guardar dumps e logs em `.avespet-local/deploy-production`, ignorado pelo Git.
O dump de dados de `auth` contém informações sensíveis de autenticação e não deve
ser compartilhado ou incluído no commit. Dumps de `public` e `auth` não constituem
backup completo do projeto: considerar schemas privados, configurações, funções,
agendamentos e os arquivos do Storage na estratégia de recuperação.

Antes do frontend, conferir build, testes de pagamentos e migrações. Registrar a
versão anterior do frontend e das funções substituídas. O rollback do frontend
não reverte alterações de schema; preparar recuperação compatível com o banco.

## Configuração do backend

Configurar no projeto Supabase de destino, em Edge Functions > Secrets:

| Secret | Preparação |
| --- | --- |
| `ASAAS_ENV` | `production` |
| `ASAAS_API_KEY` | Chave do ambiente de produção do Asaas |
| `ASAAS_WEBHOOK_TOKEN` | Token exclusivo do webhook |
| `RESEND_API_KEY` | Chave com acesso de envio ao domínio verificado |
| `CAMPAIGN_EMAIL_MODE` | `preview` |
| `CREATOR_BILLING_EMAIL_MODE` | `preview` |
| `CAMPAIGN_LIFECYCLE_TOKEN` | Token exclusivo do agendador de campanhas |
| `CREATOR_BILLING_LIFECYCLE_TOKEN` | Token exclusivo do agendador de assinaturas |
| `ASAAS_CAMPAIGN_PAYMENTS_ENABLED` | `false` |
| `ASAAS_CREATOR_PRODUCTION_ENABLED` | `false` |

A liberação posterior configura `ASAAS_CAMPAIGN_METHODS` com os meios aprovados.
Cartão de campanhas exige também `ASAAS_CAMPAIGN_CARD_CHECKOUT=true`; essa flag
não substitui a validação PCI aplicável à captura de dados na aplicação.

O webhook de produção é:

`https://tnnpzitijvklbnwptsuq.supabase.co/functions/v1/asaas-webhook`

O token de autenticação configurado no Asaas deve coincidir com
`ASAAS_WEBHOOK_TOKEN`. Configurar eventos de cobranças e assinaturas, inclusive
recusa, vencimento, estorno, chargeback e cancelamento. Não usar o webhook Sandbox.

As funções `asaas-webhook`, `campaign-lifecycle` e
`creator-billing-lifecycle` verificam tokens próprios e exigem publicação com
verificação JWT da plataforma desativada. Preservar a autenticação das demais
funções. Publicar as dependências compartilhadas junto com as funções.

## Agendadores

As migrações criam dois jobs com execução a cada minuto. Eles só fazem chamadas
quando os respectivos valores existem no Vault do banco:

| Nome no Vault | Valor |
| --- | --- |
| `campaign_lifecycle_url` | `https://tnnpzitijvklbnwptsuq.supabase.co/functions/v1/campaign-lifecycle` |
| `campaign_lifecycle_token` | Mesmo valor de `CAMPAIGN_LIFECYCLE_TOKEN` |
| `creator_billing_lifecycle_url` | `https://tnnpzitijvklbnwptsuq.supabase.co/functions/v1/creator-billing-lifecycle` |
| `creator_billing_lifecycle_token` | Mesmo valor de `CREATOR_BILLING_LIFECYCLE_TOKEN` |

Publicar as funções antes de configurar esses valores. Verificar retorno dos jobs,
conciliação e prévias de e-mail antes de habilitar contratações.

## Frontend e ativação

Integrar a versão atual de `origin/main` antes do commit. O push de `main` pode
acionar produção na Vercel; fazer isso depois de preparar o backend. Manter as
variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` da Vercel associadas ao
projeto de produção. Nunca colocar chaves privadas em variáveis `VITE_*`.

Após validar domínio, login e Master, configurar o catálogo comercial aprovado,
liberar somente as contas do piloto e habilitar pagamentos. O catálogo fictício
do ambiente local não deve ser copiado para produção. Conferir webhook e envio
real controlado antes de alterar os modos de e-mail de `preview` para `send`.
