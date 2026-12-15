# Avespet

Plataforma web para gestão de criadores de aves, com cadastro e acompanhamento de plantel, genealogia, reprodução, genética, anúncios, aves perdidas/encontradas, clientes, fornecedores e financeiro.

> **Identidade do produto:** Avespet. “Criatório Dantas” é o nome de um criatório/negócio e não o nome do software.

## Documentação do projeto

- **[Arquitetura e organização do código](docs/ARQUITETURA.md)** — estrutura atual, responsabilidades, arquitetura-alvo, regras de desenvolvimento e checklist obrigatório.
- **[Schema inicial do Supabase](supabase/schema.sql)** — estrutura inicial do banco. O banco em produção pode ter evoluído além deste arquivo; confira as migrações e o projeto Supabase antes de alterar dados.

> Regra de manutenção: toda alteração estrutural ou funcional relevante deve atualizar a documentação correspondente. Mudanças no banco devem ser registradas em migrações SQL versionadas.

## Stack

- React 18 + Vite 5
- Supabase (Auth e PostgreSQL)
- Tailwind CSS
- Vite PWA
- Deploy na Vercel
- Publicação de campanhas e assinaturas: [procedimento de deploy](docs/DEPLOY-PAGAMENTOS.md).
- Repositório GitHub atual: `gustavo-dantas-br/criatorio-dantas-cadastro` (nome legado; renomeação ainda pendente)

## Executar localmente

### Supabase local com dados fictícios

Com Docker Desktop ativo e Node.js 20 ou superior, rode `npm install` e `npm run dev:local`. A primeira execução baixa as imagens do Supabase e carrega o seed. Abra o [Avespet local](http://127.0.0.1:5174) ou o [Supabase Studio local](http://127.0.0.1:54323).

| Conta | E-mail | Senha local |
| --- | --- | --- |
| Criador com aves e reserva | `criador@example.test` | `AvespetLocal123!` |
| Master, em `/adm` | `master@example.test` | `AvespetLocal123!` |

O comando usa a estrutura da branch `dev-redesign-avespet` e guarda a configuração gerada em `.avespet-local/`. Se o Git não encontrar o esquema, rode `git fetch origin dev-redesign-avespet`. A configuração local cobre login, plantel, perfil, reservas e gestão de usuários. Envio externo de e-mails, push e agendamentos ficam desativados neste ambiente.

Use `Ctrl+C` para fechar o Vite e `npm run dev:local:stop` para parar os contêineres do Supabase. Os dados locais são preservados.

### Checar a conexão com o Asaas Sandbox

1. Gere uma chave na [conta Sandbox do Asaas](https://docs.asaas.com/docs/sandbox).
2. Grave `ASAAS_API_KEY='<chave do Sandbox>'` em `.avespet-local/supabase/functions/.env`. Mantenha as aspas simples para preservar o `$` da chave. A configuração local já seleciona o Sandbox e esse arquivo é carregado pelo backend.
3. Encerre o Vite com `Ctrl+C`, rode `npm run dev:local:stop` e inicie com `npm run dev:local` para carregar a chave.
4. Entre como Master em `/adm` e abra **Central comercial → Integração Asaas → Testar conexão**. A função consulta o status da conta no Sandbox.

### Testar a sincronização de pagadores no Asaas Sandbox

Inicie o projeto com `npm run dev:local` e a chave Sandbox configurada. Se o Supabase estava ativo antes de receber a nova função, encerre o Vite e rode `npm run dev:local:stop` antes de iniciar novamente. Em outro terminal, use Node.js 24 e rode:

```bash
npm run test:asaas
npm run test:asaas:sandbox
```

O primeiro comando testa validação e recuperação de falhas sem chamadas externas. O segundo cria contas locais e cadastros fictícios no Asaas Sandbox, confere concorrência, isolamento e reuso do ID, e remove os registros de teste ao terminar.

A Edge Function fica em `/functions/v1/asaas-customer`. Use o token de sessão do pagador no cabeçalho `Authorization: Bearer <token>` e a chave pública do projeto em `apikey`. Envie no `POST` um JSON com `name`, `cpfCnpj`, `email` e pelo menos um entre `phone` (fixo) e `mobilePhone` (celular). Ao atualizar, o telefone omitido mantém o valor atual. O `POST` retorna `201` na criação, `200` na atualização e o `customerId` nos dois casos. O `GET` retorna o estado do vínculo e o `customerId` quando disponível.

### Testar o pagamento de campanha no Asaas Sandbox

Com a chave Sandbox configurada, inicie o ambiente com `npm run dev:local`. Se a pilha local já estava aberta antes dessas mudanças, feche o Vite com `Ctrl+C`, pare o Supabase com `npm run dev:local:stop` e inicie de novo. A preparação local gera o token do webhook em `.avespet-local/supabase/functions/.env`.

1. Entre como criador local e abra **Aves perdidas** para registrar um anúncio fictício. Use **Escolher campanha** na confirmação do cadastro. Também é possível usar o anúncio **Pipoca (teste)**.
2. Escolha um pacote, confira a região e clique em **Continuar para pagamento**. Na página de checkout do AvesPet, cadastre o pagador com dados fictícios e escolha Pix, cartão de crédito ou boleto. O Pix mostra QR Code e código copia e cola. O boleto mostra a linha digitável. O cartão pode ser preenchido no próprio checkout com dados de teste do Asaas Sandbox.
3. Para simular a confirmação sem expor o servidor local à internet, use o número do pedido exibido em **Minhas campanhas**. Comece por Pix.

   ```bash
   npm run test:campanha:confirmar -- NUMERO_DO_PEDIDO
   ```

4. No checkout, use **Verificar pagamento** para consultar o estado no Asaas. Em **Minhas campanhas**, confira **Pago · Em análise**. No Master, abra **Central comercial → Pedidos de campanhas**, revise os dados e clique em **Iniciar campanha** quando a divulgação começar.
5. Confira a data de término em **Minhas campanhas**. O agendador verifica a cada minuto as campanhas com prazo vencido e atualiza o pedido para **Encerrada**.

No pedido do Master, **E-mails da campanha → Ver prévia** mostra as mensagens de pagamento, início e encerramento. O ambiente local usa prévias e mantém os envios externos desativados.

O comando simula o pagamento no Asaas Sandbox e envia um evento ao webhook local. O webhook e a opção **Verificar pagamento** conferem a cobrança no Asaas antes de liberar o pedido. `ASAAS_CAMPAIGN_METHODS` controla os meios disponíveis. O checkout de cartão exige também `ASAAS_CAMPAIGN_CARD_CHECKOUT=true`, configurado por padrão apenas no ambiente local.

### Testar a assinatura do criatório no Asaas Sandbox

1. Com o Supabase local e a chave Sandbox, entre como criador de exemplo e abra **Minha assinatura**. Essa conta integra o piloto local. O catálogo usa preços e benefícios fictícios.
2. Escolha Essencial ou Profissional, confira a renovação mensal e informe um cartão fictício. O AvesPet reutiliza o pagador cadastrado. Consulte o [guia de cartões de teste do Asaas](https://docs.asaas.com/docs/testando-pagamento-com-cart%C3%A3o-de-cr%C3%A9dito).
3. Confira a vigência e os módulos liberados. Use **Atualizar** para conciliar uma cobrança no ambiente local. Para testar a entrega automática, configure o webhook HTTPS do Sandbox com eventos de assinaturas e de cobranças.
4. Entre no Master e abra **Central comercial → Assinaturas e piloto** para configurar a carência, habilitar contas, pausar novas contratações e consultar as prévias. O agendador local aplica a troca programada e processa cancelamentos e avisos. O ambiente local registra prévias de e-mail.
5. Em **Assinaturas e piloto**, use os filtros de cobrança, regularização e e-mail para acompanhar pendências. Confira estornos no Asaas e use **Conferir no Asaas** para atualizar a situação no AvesPet. Libere uma nova tentativa somente depois de verificar no Asaas que a anterior terminou sem captura.

`npm run test:assinaturas` executa os testes de confirmação, cancelamento, regularização e conciliação no Postgres local. Os cenários SQL usam registros fictícios e revertem os dados no fim. O [carnê de assinatura](https://docs.asaas.com/docs/como-gerar-novas-cobran%C3%A7as-de-uma-assinatura) pode antecipar a geração das cobranças no Sandbox, conforme a modalidade e a conta. A captura automática continua vinculada ao vencimento.

### Vite com um Supabase já configurado

```bash
npm install
cp .env.example .env
```

Configure no arquivo `.env`:

```env
VITE_SUPABASE_URL=sua_url_do_projeto
VITE_SUPABASE_ANON_KEY=sua_chave_anon_public
```

Depois execute:

```bash
npm run dev
```

Para validar a compilação de produção:

```bash
npm run build
```

## Estrutura em alto nível

- `src/features/` — funcionalidades organizadas por domínio.
- `src/components/` — componentes compartilhados.
- `src/lib/` — modelos e utilitários; o acesso a dados ainda está centralizado em parte em `db.js`.
- `src/App.jsx` — composição e orquestração principal; ainda precisa de extração incremental de responsabilidades.
- `src/supabaseClient.js` — cliente Supabase.
- `supabase/` — schema e, conforme evoluirmos, migrações SQL versionadas.

Para detalhes e decisões, consulte **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

## Segurança

- Nunca versionar `.env` ou credenciais privadas.
- A chave anon/public do Supabase no frontend exige políticas RLS corretas em todas as tabelas.
- Dados privados de criadores não devem ser expostos em consultas públicas.
- Toda mudança de schema ou política deve ser revisada, versionada e testada.
- A renomeação do produto não exige criar outro projeto Supabase nem trocar as chaves ou o project ref.

## Qualidade e manutenção

Antes de concluir uma alteração:
1. Validar imports e dependências afetadas.
2. Executar `npm run build`.
3. Testar o fluxo alterado e as permissões correspondentes.
4. Atualizar a documentação e registrar migrações, quando aplicável.

O projeto está em evolução: a presença de pastas por domínio não significa que todas as responsabilidades já estejam totalmente desacopladas. A situação real e os próximos passos ficam registrados em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
