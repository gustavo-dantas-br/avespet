# Edição de anúncios de aves perdidas pelo tutor

- O formulário público permite publicar uma ocorrência, inclusive para visitantes. Somente anúncios com `user_id` associado a conta autenticada podem ser editados pelo próprio tutor.
- O tutor autenticado abre o **painel do criador** > **Ave perdida** > **Meus anúncios de aves perdidas** > **Editar anúncio**. A página pública informa que, para editar, é preciso entrar na conta. A edição não aparece na lista pública.
- Foto (JPEG comprimido até 150 KiB, dentro do limite de 160 KiB do bucket), cor, anilha, localização, descrição e contato podem ser corrigidos.
- O botão **Salvar e enviar para análise** atualiza a mesma ocorrência e altera status para `pendente`. Não cria um anúncio duplicado; a publicação fica fora da página pública até nova aprovação.
- O banco verifica `user_id = auth.uid()` para UPDATE com RLS, impede mudanças para status `aprovado` e impede editar ocorrências `encerrado`.
- Anúncios criados como visitante sem conta associada não permitem reivindicação automática. Encaminhar ao suporte; nunca atribuir titularidade só por WhatsApp ou número da anilha.
- A página pública continua usando a RPC `listar_aves_perdidas_publicas()`, que omite contato e anilha. A política antiga de leitura direta do JSON completo em anúncios aprovados é removida; só o tutor e os administradores podem consultar dados completos. Nunca publicar estes campos no card.
- Requer aplicar a política SQL de `supabase/migrations/20261117_edicao_anuncio_ave_perdida_tutor.sql` antes de disponibilizar a versão da interface.

## Verificação manual

As fotos dos anúncios públicos devem aparecer inteiras, centralizadas em uma área
de 280 px no celular e 320 px a partir do breakpoint `sm`. Usar `object-contain`,
sem recortar a imagem para preencher o card. O teste
`tests/aves-perdidas-foto-anuncio.test.js` protege esse enquadramento; ele também
é executado pelo comando abrangente `npm run test:genetica`.

1. Com a conta dona do anúncio, abrir **Aves perdidas**, acessar **Meus anúncios**, editar o próprio registro, adicionar foto e salvar.
2. Confirmar que o mesmo ID permanece, status muda para `pendente` e anúncio some da listagem pública até aprovação.
3. No Master, aprovar e confirmar retorno ao anúncio público com a foto atualizada.
4. Com outra conta, comprovar que não pode acessar nem atualizar o anúncio alheio.
5. Em um registro `encerrado`, confirmar que não aparece o botão de edição.
6. Confirmar a compressão de JPEG e o sucesso do upload sob as políticas existentes de Storage.

## Complementação de identificação (17/11/2026)

- O formulário de cadastro e edição inclui **sexo**, **idade aproximada** e **características reconhecíveis** (sons, marcas e comportamento). Esses dados são opcionais.
- Em Meus anúncios, o tutor visualiza dicas para completar foto, bairro, cor e características; o anúncio existente não é alterado automaticamente.
- O cartão público mostra nome da ave, espécie, cor, sexo/idade informados, bairro, data do desaparecimento, características e descrição; nunca exibe contato nem anilha.
- O Master vê avisos de cadastro incompleto e os detalhes enviados pelo tutor antes da aprovação.
- A RPC `listar_aves_perdidas_publicas()` deve continuar projetando apenas campos públicos permitidos; anilha e contato ficam no JSON protegido pelo RLS.

## Solicitação de complementação pelo Suporte Master

- O Suporte operacional (somente Master) mostra as informações incompletas dos anúncios de aves perdidas.
- O botão **Solicitar dados por e-mail** chama a Edge Function autenticada `master-support-operations` com `action: prepare-email`; a função exige Master e confere a titularidade e o e-mail confirmado em `auth.users`.
- O atendimento abre um **rascunho** na Central de Comunicação, caixa Suporte, para revisão do destinatário, assunto e texto. **Nunca há envio automático**; o operador precisa clicar em **Enviar e-mail** e confirmar novamente na Central.
- A mensagem orienta o tutor a incluir fotos diretamente no próprio anúncio, sem mandar arquivos por e-mail. O formulário preserva a anilha e o contato fora da listagem pública.
- O histórico `master_audit_log` registra apenas a preparação, identificação do caso e campos incompletos, sem copiar destinatário nem texto do e-mail.
- Cadastros sem `user_id` ou sem e-mail verificado precisam de atendimento manual; não se atribui acesso a partir de WhatsApp.
- **Teste de regressão:** após executar `npm run build` e `npm run test:genetica`, abrir Suporte no Master, localizar uma ave com dados incompletos, preparar e-mail, confirmar que o formulário está preenchido e **não enviar** durante a validação. Ações comuns de listagem e acompanhamento devem continuar funcionando.

## Histórico por ave no Master

- **Suporte operacional → Acompanhar caso** mostra uma linha do tempo por anúncio perdido: cadastro, alterações, moderação, preparação de solicitações, envios confirmados e acompanhamento interno.
- A tabela `master_support_events` tem RLS ativo e acesso exclusivo pelo backend `service_role`. Não grava nome, telefone, anilha, corpo ou destinatário do e-mail.
- Um trigger registra futuras alterações do anúncio com a descrição resumida e o status, sem copiar o JSON privado.
- Envios originados pelo botão **Solicitar dados por e-mail** são vinculados ao caso por `source_id` e só recebem status de enviados depois que a API do Resend confirma o envio. O backend valida que o destinatário corresponde à conta confirmada do tutor.
- Rascunhos preparados antes da implementação aparecem pela auditoria legada; envios anteriores que não possuíam `source_id` **não são automaticamente atribuídos a um anúncio**.
- Respostas na caixa de e-mail sem associação validada continuam na Central de Comunicação: não afirmar que o cliente respondeu ou leu a mensagem sem verificação.
- A migração `20261117_master_support_events_lost_birds.sql` deve ser aplicada antes da publicação das funções.

## Associação das respostas recebidas (17/11/2026)

- Ao abrir o histórico de uma ave perdida no Master, o backend consulta a caixa `suporte@avespet.com.br` no Resend e procura respostas relacionadas à solicitação enviada. O botão **Conferir respostas** permite repetir a consulta sem fechar a janela; não há monitoramento em segundo plano nem webhook nesta etapa.
- A vinculação exige conta do tutor com e-mail confirmado, conversa iniciada pelo Suporte para esse e-mail e remetente coincidente na resposta. Quando existe ID de envio confirmado, ele é a âncora preferencial. Em conversas antigas sem ID persistido, o sistema exige assunto exato da solicitação, envio posterior ao preparo registrado e **nome da ave único entre os anúncios do tutor**.
- A resposta é registrada uma vez em `master_support_events`, com tipo `email_received`. Somente ID da mensagem, ID da conversa e instante de recebimento ficam no histórico, **sem conteúdo, endereço de e-mail ou anexos**.
- O endereço no campo `From` não equivale a prova criptográfica da identidade da pessoa. Por isso essa associação é exclusivamente informativa: **não altera a titularidade, o acesso à conta nem o status do anúncio**.
- Conversas sem provas suficientes permanecem na Central de Comunicação para revisão manual. O histórico não afirma que mensagens foram lidas nem que uma resposta existe quando não foi encontrada.
- A busca é limitada às conversas recentes da caixa Suporte; casos antigos fora da janela podem necessitar conferência na Central. A falta temporária do Resend não bloqueia o histórico já armazenado.
- Aplicar a migração `20261117_master_support_incoming_replies.sql` antes do deploy da Edge Function com `replyMatching.mjs`.
