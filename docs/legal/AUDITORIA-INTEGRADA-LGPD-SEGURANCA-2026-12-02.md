# Auditoria integrada de privacidade e segurança — Avespet

**Data:** 02/12/2026  
**Ambiente de análise:** branch `dev-redesign-avespet` + Supabase `avespet-dev` (`tmwzpwcrcnmmfpocoaqt`)  
**Produção:** branch `main` e Supabase `tnnpzitijvklbnwptsuq` — somente leitura nesta etapa  
**Status:** diagnóstico técnico preliminar; nenhuma alteração de produção.

## 1. Escopo e limites

Foram consultados o código da branch de testes, as páginas jurídicas publicadas em `main`, o catálogo de tabelas do banco `avespet-dev`, as políticas RLS e os alertas de segurança do Supabase.

Esta auditoria não equivale a pentest, análise de contratos de fornecedores, parecer jurídico ou validação integral de configurações do painel Supabase/Vercel/Resend/Google. Não foram consultados dados pessoais de usuários. A análise de RLS e funções foi feita por metadados e definições SQL.

## 2. Constatações prioritárias

### P0 — Aceite e prova de versão dos documentos

- O cadastro de conta em `src/components/AuthPage.jsx` chama `supabase.auth.signUp` sem checkbox de aceite dos Termos e da Política.
- Não foi localizada, no esquema consultado, uma tabela de histórico de aceite jurídico.
- Os documentos publicados em `main` não estão presentes na árvore atual da branch de teste; a branch também precisa receber as páginas e rotas correspondentes antes de validar o fluxo completo.
- A mera publicação de links no rodapé não comprova que o usuário teve acesso ou aceitou uma versão determinada.

**Correção necessária:** apresentar links para os dois documentos junto ao cadastro, checkbox desmarcado e obrigatório, guardar versão exata, data/hora gerada pelo banco e vínculo à conta. Definir também como contas existentes receberão aviso e, quando aplicável, novo aceite. Não misturar aceite contratual com consentimento para marketing.

### P0 — RLS e dados pessoais

- As tabelas consultadas possuem RLS habilitado.
- O linter identificou 14 tabelas com RLS habilitado e nenhuma política própria. Entre elas estão tabelas de configurações internas, trilhas administrativas, entregas de e-mail e operações de campanha.
- A ausência de política faz com que acessos via roles sujeitos a RLS sejam negados; não é motivo para criar políticas permissivas automaticamente.
- A revisão das políticas existentes mostra separação por proprietário em áreas como aves, clientes, despesas, fornecedores, perfil privado e reservas. Ainda é necessário testar tentativas cruzadas entre dois usuários e revisar todas as RPCs/Edge Functions que contornam RLS.

**Correção necessária:** manter tabelas internas sem política pública quando o acesso for exclusivamente por backend/service role; documentar esse desenho e testar que anon/authenticated não conseguem ler ou gravar. Nas tabelas de usuário, testar SELECT/INSERT/UPDATE/DELETE com usuário A tentando acessar dados do usuário B.

### P1 — Funções SECURITY DEFINER expostas

O Supabase reportou funções SECURITY DEFINER executáveis por anon e/ou authenticated. As definições consultadas incluem:

- `buscar_anuncio_perdido_por_anilha(text)`: pesquisa anúncio aprovado e retorna campos públicos controlados; não retorna anilha nem WhatsApp.
- `buscar_perdida_por_anilha(text)`: retorna dados limitados da ocorrência.
- `listar_anuncios_publicos()`: filtra anúncios ativos/aprovados e constrói JSON com campos permitidos.
- `listar_perfis_comerciais_publicos()`: divulga WhatsApp comercial somente quando existe autorização e validação do número.
- `registrar_achado_anilha(...)`: recebe nome, telefone, mensagem, endereço e foto e grava um registro para intermediação.
- `registrar_avistamento_vinculado_com_foto(...)`: recebe dados do encontrador e vincula a um anúncio aprovado; possui validações e bloqueio simples de reenvio por telefone/anúncio.
- `tem_anuncio_publicado(uuid)`: informa se determinado usuário tem anúncio aprovado, permitindo consulta de estado comercial por UUID.
- `is_admin_or_master()`: função de autorização para políticas de usuários autenticados.

As funções públicas de busca/listagem e registro parecem corresponder a fluxos intencionais do produto. Revogar EXECUTE sem substituir os fluxos quebraria recursos públicos. Ainda assim, funções SECURITY DEFINER exigem revisão de menor privilégio, validação de entradas, search_path fixo, campos retornados mínimos, rate limit e proteção contra enumeração/abuso.

**Correção necessária:** manter apenas permissões estritamente necessárias por função; restringir `is_admin_or_master()` a authenticated; avaliar a exposição de `tem_anuncio_publicado(uuid)`; aplicar proteção contra automação e abuso nas RPCs públicas de registro; criar testes de regressão.

### P1 — Proteção contra senhas comprometidas

O alerta do Supabase informa que a proteção de senhas vazadas está desativada. Habilitar a verificação de senhas comprometidas no Auth e revisar também comprimento mínimo, complexidade, confirmação de e-mail e limites de tentativas. A alteração é uma configuração do serviço de autenticação, não uma migração SQL.

### P1 — Dados de terceiros no CRM

O esquema contém dados de clientes e fornecedores em JSONB, além de reservas e pagamentos. A Política deve informar que criadores podem cadastrar dados de terceiros e que devem possuir base legal/legitimidade para fazê-lo, limitar o conteúdo ao necessário e atender solicitações cabíveis. É necessário revisar exportação, exclusão, retenção e segregação por proprietário.

### P1 — Dados sensíveis operacionalmente em Aves Perdidas/Achados

O banco possui campos para telefone, anilha, endereço/região, fotos, dados de quem encontrou e dados de contato. A política deve diferenciar claramente dados públicos dos privados, informar a intermediação, reduzir exposição de endereço e foto e prever prazo/critério de retenção após encerramento da ocorrência. Testar diretamente a vitrine pública e as RPCs para confirmar a minimização.

### P1 — IA e fornecedores

O código auditado indica Supabase, Vercel, Resend e Google Gemini (quando habilitado). Antes de publicar declarações específicas, confirmar contratos, configurações, região, suboperadores, transferências internacionais, retenção e uso de conteúdo para treinamento. A política deve explicar que perguntas/contexto enviados à IA podem ser transmitidos ao fornecedor para processamento, com aviso no momento do uso.

### P2 — Cookies, métricas, logs e reengajamento

O código registra visitas por página usando sessionStorage e possui preferências de newsletter e automações de reengajamento. A política precisa separar comunicações transacionais, marketing opcional e lembretes; registrar opt-in/opt-out; informar métricas e logs técnicos efetivamente coletados. Confirmar também pixels/SDKs de terceiros e logs de hospedagem antes de declarar ausência de cookies ou rastreamento.

### P2 — Menores, direitos autorais e moderação

Definir idade mínima e regras de participação de crianças/adolescentes; prever canal de denúncia de conteúdo e direitos autorais; documentar moderação, retirada preventiva, reincidência e preservação de registros. Para anúncios de aves, exigir declaração de legitimidade e documentação/autorização aplicável à espécie e à atividade, sem afirmar que um único regime legal se aplica a todas as aves.

## 3. Matriz de dados identificados

| Área | Dados/categorias observados | Ação necessária |
|---|---|---|
| Conta/Auth | nome, sobrenome, e-mail, telefone, credenciais geridas pelo Supabase Auth | finalidade, base legal, retenção, segurança e prova de aceite |
| Perfil | nome do criador/criatório, cidade/UF, logo, WhatsApp comercial e pessoal | distinguir dados públicos, privados e autorização de divulgação |
| Endereço privado | endereço, número, complemento, bairro, cidade, UF, CEP | testar RLS e restringir acesso administrativo |
| Plantel | identificação, anilha, espécie, mutação, sexo, nascimento, fotos, status e histórico | finalidade, exportação, exclusão e retenção |
| Reprodução/cuidados | posturas, ovos, nascimentos, registros de cuidados e observações | explicar conteúdo e limites de finalidade |
| CRM | clientes, fornecedores, contatos e histórico em JSONB | orientar sobre dados de terceiros e retenção |
| Financeiro | despesas, reservas, pagamentos e registros de assinaturas | acesso, retenção legal/contábil e exclusão |
| Classificados | dados e fotos das aves, preço, descrição, perfil e WhatsApp autorizado | moderação, denúncias e retirada |
| Aves Perdidas/Achados | nome, telefone, anilha, endereço/região, foto, relato, ocorrência e intermediação | separar público/privado, minimizar e definir encerramento |
| Suporte | tickets, mensagens, protocolos, atribuição e notas internas | acesso por participante, retenção e confidencialidade |
| IA | perguntas e contexto enviados ao Gemini quando ativo | transparência no ponto de coleta e confirmação contratual |
| E-mail | confirmação, recuperação, avisos, newsletter e reengajamento | separar essencial de marketing e manter prova de opt-in |
| Métricas/segurança | visitas por rota/sessão, logs e dados técnicos de infraestrutura | confirmar escopo, fornecedores e prazos |

## 4. Plano de execução

1. Portar para a branch de testes as páginas jurídicas da produção e completar a Política com o inventário real, sem declarar fatos contratuais não confirmados.
2. Implementar aceite explícito, histórico imutável de versão e fluxo para usuários existentes.
3. Implementar/validar processo de direitos dos titulares, exclusão de conta, retenção e encerramento de ocorrências.
4. Corrigir e testar RLS, grants e RPCs com usuários de teste distintos; não adicionar políticas às tabelas internas sem necessidade funcional.
5. Adicionar proteções contra abuso em buscas/registro público e revisar upload/visibilidade de fotos.
6. Rever moderação, denúncias, regras de anúncios e campanhas.
7. Confirmar fornecedores, contratos, regiões, logs e transferências internacionais.
8. Habilitar proteção contra senhas comprometidas e revisar configurações de autenticação.
9. Executar testes automatizados/manuais, build e revisão final; só então solicitar autorização para levar alterações à produção.

## 5. Regras de segurança desta auditoria

- Não executar migrações, alterações de Auth, RLS ou funções no projeto de produção.
- Não publicar alterações da branch de testes.
- Não criar novas branches nem projetos.
- Não habilitar cobrança, limites de planos ou bloqueios comerciais como parte desta adequação.
- Não afirmar conformidade integral nem substituir revisão de advogado brasileiro e validação contratual dos fornecedores.
