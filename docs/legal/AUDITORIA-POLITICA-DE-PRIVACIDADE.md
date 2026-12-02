# Auditoria da Política de Privacidade — Avespet

**Status:** levantamento técnico preliminar — não é parecer jurídico nem versão publicável  
**Data:** 02/12/2026  
**Branch analisada:** `dev-redesign-avespet`  
**Objetivo:** confrontar os fluxos e dados observáveis no código com o conteúdo que deverá constar na Política de Privacidade.

## 1. Limitação documental

A Política de Privacidade informada pelo responsável está publicada em um deployment anterior do Vercel, na rota `/privacidade`. O conteúdo dessa página não está versionado na branch analisada e a URL não pôde ser consultada pela ferramenta de navegação. Portanto, esta auditoria **não afirma que a política atual esteja incorreta ou ausente em produção**. A comparação textual e a atualização da página ficam pendentes de acesso ao texto vigente.

Na árvore da branch, não foi localizada página ou rota pública de Política de Privacidade/Termos. Antes de integrar links ao cadastro, confirmar a origem e o conteúdo oficial que será mantido.

## 2. Dados observados nos fluxos

### 2.1 Conta e autenticação
- Nome, sobrenome e nome completo.
- Telefone/WhatsApp informado no cadastro.
- E-mail e credenciais de autenticação (a senha é enviada ao serviço de autenticação; não deve ser descrita como armazenada em texto aberto pelo Avespet).
- Dados técnicos de sessão necessários a login, confirmação de e-mail e recuperação de senha.

### 2.2 Perfil do criador
- Nome do criador e do criatório, cidade, UF, logo e WhatsApp comercial.
- O perfil também grava um campo de WhatsApp pessoal na tabela de perfil; a interface o apresenta como privado. A divulgação do WhatsApp comercial depende de autorização explícita.
- Endereço completo, número, complemento, bairro, cidade, UF e CEP são gravados separadamente em `perfil_criador_privado`.
- O e-mail da conta é apresentado como privado.

**Atenção técnica:** a separação lógica entre perfil e perfil privado, por si só, não comprova a proteção efetiva no banco. É necessário validar as políticas RLS e as RPCs do ambiente de desenvolvimento antes de afirmar categoricamente que esses campos nunca podem ser acessados por terceiros.

### 2.3 Gestão do criatório
O usuário pode inserir informações sobre aves e seu plantel, incluindo identificação, anilha, espécie, mutação, sexo, nascimento, fotos, status e histórico. O sistema também possui fluxos de clientes, fornecedores, compras, vendas, despesas, reservas e agenda. A Política deve explicar que o conteúdo inserido pelo usuário pode conter dados pessoais de terceiros (por exemplo, compradores e fornecedores), e que o usuário deve ter legitimidade para cadastrá-los.

### 2.4 Classificados
- Dados e imagens da ave anunciada, preço e descrição.
- Identificação do criador e dados comerciais apresentados conforme os campos autorizados.
- O WhatsApp comercial só é divulgado quando há autorização explícita no perfil e o número é válido.
- Anúncios passam por análise administrativa antes da publicação.

### 2.5 Aves Perdidas e aves encontradas
No cadastro de ave perdida são solicitados, conforme o fluxo: nome/identificação da ave, espécie, cor, sexo, idade aproximada, características, número da anilha, cidade, UF, data do desaparecimento, descrição, bairro/região, foto, nome do responsável e WhatsApp. O cadastro requer conta autenticada para concluir o envio; o e-mail da conta é usado para avisos sobre o andamento.

O código e as RPCs separam os dados operacionais dos campos exibidos na vitrine pública. Número da anilha e contatos não devem ser descritos como dados publicamente exibidos. A edição pelo tutor devolve o anúncio à fila de análise.

No fluxo de ave encontrada, podem ser solicitados anilha, nome, telefone, detalhes da ocorrência, endereço/região e foto. A interface informa que o contato é reservado ao suporte e que o Avespet faz a intermediação.

Depoimentos e avaliações de reencontro são opcionais e só devem ser publicados após autorização específica e revisão.

### 2.6 E-mails e comunicações
- E-mails transacionais de confirmação de conta, recuperação de senha e avisos relacionados à ocorrência de ave perdida.
- Preferência opcional de receber dicas, conteúdos educativos e novidades por e-mail. O usuário pode cancelar.
- A interface também descreve a possibilidade de um lembrete após mais de cinco dias sem acesso, limitado a um e-mail por período de inatividade e intervalo mínimo de 30 dias.

A política precisa separar comunicações essenciais da conta/serviço das mensagens opcionais de conteúdo e novidades.

### 2.7 Métricas de navegação
O código registra visitas por página, limitando a contagem a uma por página por sessão do navegador com `sessionStorage`. O comentário do código descreve essa contagem como sem cookie e sem dado pessoal. Isso não basta para concluir que toda a infraestrutura não processe endereços IP, logs técnicos ou identificadores de segurança. Confirmar logs e retenção no provedor de hospedagem e no backend.

### 2.8 Inteligência artificial
A Edge Function de IA exige autenticação, validação de acesso ao recurso e, para usuários comuns, consentimento explícito antes de processar a mensagem. O servidor chama o provedor Gemini quando o recurso está ativado e configurado; a chave fica no servidor, não no navegador. A política deve explicar que perguntas e contexto enviados ao chat podem ser processados pelo provedor externo, identificar o provedor e esclarecer retenção, localização e condições aplicáveis. Esses detalhes contratuais ainda precisam ser confirmados com o provedor e com a configuração efetiva.

## 3. Operadores e serviços que precisam ser confirmados

O código consultado indica uso de:
- **Supabase:** autenticação, banco de dados, funções e armazenamento de arquivos.
- **Vercel:** hospedagem e entrega da aplicação.
- **Resend:** envio de e-mails transacionais, conforme as funções de comunicação do projeto.
- **Google Gemini:** processamento das mensagens da IA quando o recurso estiver ativado e liberado.

Confirmar os contratos, suboperadores, regiões de processamento, transferências internacionais, logs, prazos de retenção e configurações efetivas de cada serviço. Não publicar afirmações sobre localização de dados ou retenção sem comprovação.

Também é necessário confirmar se integrações de campanhas/divulgação com Meta (Facebook/Instagram) recebem dados pessoais ou somente conteúdo público e informações da campanha. A implementação e o fluxo operacional precisam ser conferidos antes de descrever compartilhamento com Meta.

## 4. Pontos obrigatórios a completar na Política

- [ ] Confirmar quem atua como controlador em cada operação e se a NEBULA CLW LTDA toma efetivamente as decisões sobre finalidades e meios do tratamento.
- [ ] Confirmar se há encarregado formalmente indicado ou qual canal será divulgado para solicitações de titulares. Não chamar automaticamente o e-mail institucional de contato de canal do encarregado sem confirmação.
- [ ] Informar finalidades e bases legais por categoria de tratamento, sem usar consentimento como base genérica para tudo.
- [ ] Explicar compartilhamento com Supabase, Vercel, Resend, Google/Gemini e eventuais serviços de campanhas, conforme contratos e configuração reais.
- [ ] Confirmar transferências internacionais e salvaguardas aplicáveis.
- [ ] Definir prazos ou critérios de retenção para conta, plantel, fotos, anúncios, ocorrências, registros de suporte, logs e backups.
- [ ] Explicar exclusão de conta e dados, incluindo exceções de retenção legal, prevenção a fraude, segurança e defesa de direitos.
- [ ] Descrever canal e procedimento para confirmação, acesso, correção, anonimização, bloqueio, eliminação, portabilidade quando aplicável, oposição e revogação de consentimento.
- [ ] Descrever os dados públicos e privados com precisão, incluindo o WhatsApp comercial sujeito a autorização.
- [ ] Separar mensagens essenciais de marketing/newsletter e lembretes opcionais; manter mecanismo simples de descadastro.
- [ ] Explicar o tratamento de dados no cadastro de aves perdidas/encontradas, consulta de anilha, moderação e intermediação de contato.
- [ ] Explicar o processamento de mensagens pelo Gemini quando a IA estiver habilitada, com dados enviados, finalidade e informação do fornecedor.
- [ ] Confirmar cookies, armazenamento local/sessão, logs de acesso, métricas e ferramentas de terceiros efetivamente utilizadas.
- [ ] Confirmar os canais de contato: privacidade/jurídico em contato@nebulaclw.com e suporte operacional em suporte@avespet.com.br.

## 5. Contatos informados pelo responsável

**Empresa:** NEBULA CLW LTDA  
**CNPJ:** 67.073.285/0001-61  
**Endereço:** Rua Celestino Marinelli, 10 — Parque São Domingos, São Paulo/SP — CEP 05126-120  
**Contato para assuntos jurídicos e privacidade:** contato@nebulaclw.com  
**Suporte ao usuário:** suporte@avespet.com.br

A identificação da empresa não determina, isoladamente, sua qualificação como controladora. Essa conclusão depende das decisões efetivamente tomadas sobre cada tratamento.

## 6. Próximo passo

Obter o texto integral da Política de Privacidade atualmente publicada e confrontá-lo item a item com este levantamento. Depois, validar com o responsável os pontos pendentes de fornecedores, retenção, exclusão, transferências internacionais e encarregado. Só então preparar uma versão revisada para aprovação — sem publicação automática.

## 7. Referências oficiais para revisão

- LGPD — Lei nº 13.709/2018: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- ANPD — Direitos dos titulares: https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares
- ANPD — Agentes de tratamento e encarregado: https://www.gov.br/anpd/pt-br/assuntos/agentes-de-tratamento


## 8. Ressalva adicional — contatos públicos e fluxos legados

A revisão identificou mais de um fluxo de consulta pública:
- A RPC de perfis comerciais retorna WhatsApp apenas quando existe autorização comercial explícita, e a interface do perfil informa que compradores poderão entrar em contato diretamente.
- O cliente também possui uma busca pública por anilha que consome RPCs de anúncios/perdas e mapeia um campo `whatsapp` no resultado. A presença desse campo no cliente não prova, isoladamente, que a RPC o exponha em todos os casos; é necessário conferir a definição efetiva das funções e as permissões no banco de desenvolvimento.
- Há também o fluxo de ave encontrada que informa ao usuário que seus dados de contato ficam reservados ao suporte e são intermediados.

**Ação antes da publicação:** testar e documentar separadamente cada RPC pública de consulta por anilha e cada vitrine, confirmando exatamente quais campos são devolvidos. Não declarar genericamente que nenhum WhatsApp de criador é público: nos anúncios comerciais, o WhatsApp pode ser divulgado após autorização explícita. Também não declarar que o contato de todas as ocorrências de ave perdida é sempre privado sem verificar as RPCs legadas.

