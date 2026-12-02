# Complemento da auditoria — RLS, RPCs e fluxo jurídico

**Data:** 02/12/2026  
**Ambiente:** Supabase `avespet-dev` e branch `dev-redesign-avespet`  
**Escopo:** revisão adicional de políticas RLS, privilégios SQL, Edge Function de IA, fluxo de cadastro e CI.

## 1. RLS e privilégios observados

O banco de testes tem RLS habilitado nas tabelas consultadas. Foram observados privilégios SQL de SELECT/INSERT concedidos a `anon` em várias tabelas, mas isso não significa acesso efetivo: RLS continua sendo aplicado. Nas tabelas `perfil_criador`, `perfil_criador_privado`, `anuncios_aves_perdidas`, `aves_perdidas`, `achados_anilha`, `support_tickets` e `support_ticket_messages`, as políticas observadas não concedem leitura ou gravação direta a anon. Os fluxos públicos devem passar pelas RPCs deliberadamente expostas.

Pontos que exigem testes de integração:
- `perfis_comerciais_publicos` possui SELECT para anon/authenticated condicionado por `tem_anuncio_publicado(user_id)`. Como o acesso é à tabela inteira, revisar colunas e garantir que não existam campos privados nessa tabela. A função de listagem pública deve continuar filtrando campos e WhatsApp somente com autorização.
- `anuncios` possui política pública com condição `false`; o acesso público é mediado por função de listagem.
- `perfil_criador` possui política com nome de “perfil público”, mas a condição observada só permite proprietário/admin/master autenticado; não é leitura pública anônima.
- `anuncios_aves_perdidas` e `aves_perdidas` não devem ser lidas diretamente por anon; conferir se toda vitrine usa funções seguras.
- `support_tickets` e `support_ticket_messages` têm leitura apenas para participante e Master; validar também os caminhos de escrita usados pelas Edge Functions.
- A consulta ao catálogo de `storage.buckets` no projeto de teste retornou vazio. Portanto, não foi possível confirmar buckets, visibilidade nem políticas de Storage neste ambiente. Não presumir que isso representa a configuração de produção.

## 2. Funções SECURITY DEFINER

As funções SECURITY DEFINER observadas possuem `search_path = ''`, um controle positivo. As funções públicas de busca/listagem/registro estão concedidas a anon e authenticated, de acordo com o funcionamento dos fluxos públicos.

| Função | Permissão observada | Observação |
|---|---|---|
| `buscar_perdida_por_anilha(text)` | anon, authenticated | busca exata e retorna campos limitados; precisa rate limit/anti-enumeração |
| `buscar_anuncio_perdido_por_anilha(text)` | anon, authenticated | busca exata em anúncios aprovados; precisa rate limit |
| `listar_anuncios_publicos()` | anon, authenticated | revisar allowlist de colunas e conteúdo da resposta |
| `listar_perfis_comerciais_publicos()` | anon, authenticated | revisar divulgação de WhatsApp e campos retornados |
| `registrar_achado_anilha(...)` | anon, authenticated | grava dados de contato/endereço/foto; não foi observada limitação persistente de frequência |
| `registrar_avistamento_vinculado_com_foto(...)` | anon, authenticated | valida anúncio aprovado e tem deduplicação de 2 minutos por telefone/anúncio |
| `tem_anuncio_publicado(uuid)` | anon, authenticated | necessário para política de vitrine; avaliar enumeração de UUIDs e exposição do estado |
| `is_admin_or_master()` | authenticated | restrita a autenticados; controle positivo |
| `vincular_achados_anilha_ao_anuncio_aprovado()` | service_role | função de trigger, sem execução pública |

Não foi feita revogação automática de permissões, pois as funções públicas são parte dos fluxos de busca, vitrine e intermediação. Revogar EXECUTE sem teste e substituição quebraria funcionalidades.

## 3. IA generativa

A Edge Function `avespet-ia-chat`:
- exige JWT válido e valida usuário no Supabase;
- exige allowlist de acesso e configuração de plano;
- exige consentimento específico para usuários comuns antes de enviar dados ao Gemini;
- informa no frontend que mensagens e contexto recente podem ser usados pelo Google no plano gratuito do provedor;
- envia até seis interações recentes e contexto sobre espécie/fase/idade/assunto;
- limita o tamanho da mensagem e registra métricas de tokens/resultado sem gravar o prompt na telemetria;
- possui limite local em memória por instância, complementado por RPCs de reserva de consumo.

O limite em memória não é um controle distribuído; as reservas no banco são o controle mais relevante. O aviso atual menciona declaração de maioridade e consentimento, mas a Política precisa refletir isso e o provedor efetivo. O consentimento não deve ser presumido a partir do aceite dos Termos.

## 4. Histórico de aceite

A migration `202612020001_legal_document_acceptances.sql` foi preparada, mas **não aplicada**. Ela:
- cria tabela com versões dos dois documentos e timestamp do banco;
- habilita RLS e permite leitura apenas do próprio histórico;
- não concede INSERT/UPDATE/DELETE direto ao usuário;
- cria trigger de cadastro que exige os metadados de versão;
- ignora contas criadas por convite (`invited_at`);
- impede UPDATE/DELETE pela aplicação com trigger append-only.

**Limitação importante:** os metadados de usuário enviados pelo cliente no signup não são prova criptográfica de que o checkbox foi efetivamente marcado; um cliente modificado pode forjar os campos. O registro é evidência técnica complementar (versões e timestamp), não prova absoluta nem substitui logs de auditoria do servidor. Uma implementação futura mais forte pode usar fluxo de aceite autenticado/servidor com versão permitida, evento imutável e controles contra chamadas diretas.

## 5. Documentos legais

A Política de Privacidade foi ampliada para cobrir:
- dados de conta/perfil, plantel, reprodução, CRM, financeiro, reservas, suporte, anúncios e aves perdidas/encontradas;
- IA e envio de mensagens/contexto ao Google Gemini;
- fornecedores identificados no código (Supabase, Vercel, Resend e Google), deixando explícito que contratos, suboperadores e regiões ainda precisam de confirmação;
- comunicações operacionais separadas de marketing;
- direitos, canal, validação proporcional de identidade e retenção por finalidade;
- riscos de imagens armazenadas por URL pública.

Os Termos passaram a descrever o checkbox desmarcado por padrão, registro de versão e novo aceite em mudanças materiais quando exigido.

## 6. Testes e CI

Foi criado `tests/legal-acceptance.test.mjs` para verificar estruturalmente checkbox, versões, rotas, migration e conteúdo mínimo da Política/Termos. O workflow `.github/workflows/build-avespet.yml` foi ajustado para executar esse teste e também disparar em push na branch `dev-redesign-avespet`.

Na consulta ao GitHub após os commits, não havia execução de workflow associada ao commit. Portanto, **não declarar build/teste aprovado** até existir execução concluída ou execução local verificável.

## 7. Pendências antes de qualquer liberação

1. Executar o workflow/build e corrigir eventuais falhas.
2. Testar a migration em ambiente de desenvolvimento com contas descartáveis: signup comum, convite Master, recuperação, OAuth se habilitado e falha/rollback do trigger.
3. Testar RLS com usuários A/B e anon em tabelas de perfil, plantel, CRM, anúncios, ocorrências e suporte.
4. Inspecionar colunas e dados de `perfis_comerciais_publicos` e garantir que a tabela contenha apenas dados destinados à divulgação.
5. Implementar rate limit persistente/anti-abuso nas RPCs públicas de busca e registro.
6. Confirmar Storage buckets e políticas no ambiente real; revisar metadados EXIF e acesso público a imagens.
7. Validar configurações do Auth (incluindo proteção contra senhas comprometidas), e-mail, CAPTCHA/rate limits e MFA para contas administrativas.
8. Confirmar contratos, regiões, suboperadores, retenção e transferências dos fornecedores.
9. Revisão jurídica final por profissional habilitado.

Nenhuma migration foi aplicada, nenhuma configuração do Auth foi alterada e nenhuma publicação foi feita.
