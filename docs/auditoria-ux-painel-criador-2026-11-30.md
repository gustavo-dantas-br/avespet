# Auditoria UX/UI — Painel do Criador Avespet
**Data:** 30/11/2026  
**Escopo:** estrutura visual, navegação, dashboard e arquitetura de apresentação do painel do criador.  
**Base analisada:** branch `main`, componentes `src/App.jsx`, `src/features/dashboard/components/DashboardTab.jsx`, `src/features/dashboard/components/CardsDashboard.jsx` e `src/index.css`.

## 1. Resumo executivo

O painel já possui uma base funcional ampla: navegação desktop recolhível, menu mobile, agrupamento de módulos, carregamento sob demanda de diversas telas, dashboard separado em componente e componentes compartilhados para cards. O redesign deve preservar essa base e evoluí-la incrementalmente.

O principal problema identificado não é ausência de recursos, mas **densidade e hierarquia**: muitas áreas são apresentadas no mesmo nível, o dashboard tenta resumir quase toda a operação ao mesmo tempo e a navegação não distingue claramente tarefas frequentes de módulos de apoio.

**Recomendação:** começar pela arquitetura de informação e pelo shell do painel (sidebar, cabeçalho, navegação mobile e área de conteúdo), depois reorganizar o dashboard. Não alterar banco, autenticação, regras de negócio ou integrações nesta etapa.

## 2. Estrutura atual observada

### Navegação desktop
- Sidebar fixa, branca, recolhível, com larguras de 264 px e 76 px.
- Marca Avespet e identificação da área do criador no topo.
- Grupos atuais: Conta, Visão geral, Meu criatório, Gestão, Avespet e Administração (condicional para administrador).
- Rodapé com quantidade de aves, avatar, nome/e-mail e sair.
- Cabeçalho fixo com nome da tela, identificação do criador e avatar/logo.

### Navegação mobile
- Cabeçalho com acionador do menu.
- Drawer em tela cheia, até 480 px, com navegação em duas colunas.
- Atalhos rápidos no dashboard para Plantel, Cadastrar, Reprodução e Genética.
- Já existem cuidados com safe areas, Escape, bloqueio do scroll de fundo e retorno de foco ao botão de abertura.

### Módulos presentes no menu
- Conta: Meu perfil.
- Visão geral: Dashboard.
- Meu criatório: Meu plantel, Reservas, Cadastrar, Árvore genealógica, Reprodução, Agenda, Genética, Avespet IA e Placa.
- Gestão: Financeiro, Clientes, Fornecedores, Pós-venda e Indicações.
- Avespet: Anúncios, Ave perdida e Suporte.
- Administração (condicional): Aprovações, Achados, Aves perdidas, Campanhas e Conteúdo.

### Dashboard atual
- Bloco “Próximas ações do criatório”.
- Dez indicadores de plantel e status.
- Três indicadores financeiros.
- Cinco indicadores operacionais/comerciais/reprodutivos.
- Alertas de reprodução, sexagem e sincronização.
- Lista das últimas cinco aves cadastradas.

## 3. Diagnóstico e oportunidades

| Prioridade | Achado | Impacto na experiência | Direção recomendada |
|---|---|---|---|
| P0 | Dashboard apresenta muitos grupos de indicadores em sequência | O usuário precisa percorrer e interpretar muita informação antes de encontrar a ação principal | Reduzir o primeiro nível a poucos indicadores essenciais; agrupar os demais em resumos secundários e links para módulos |
| P0 | Navegação tem muitos destinos com peso visual semelhante | Dificulta reconhecer por onde começar e quais tarefas são centrais | Reagrupar por objetivos do criador e frequência de uso; separar operação diária, gestão e recursos Avespet |
| P0 | “Cadastrar” aparece como item de navegação no mesmo nível de páginas | A ação primária fica misturada com destinos de navegação | Tratar cadastro como ação primária contextual (“Adicionar ave”), sem remover o fluxo atual |
| P1 | Conta aparece antes de Visão geral | A navegação começa por uma área pouco frequente, não pela tarefa principal | Colocar Dashboard/Visão geral no início e perfil em área de conta/rodapé |
| P1 | Grupos “Meu criatório” e “Gestão” têm muitas opções | Menus longos e pouco escaneáveis, especialmente no mobile | Avaliar subgrupos e rótulos orientados à tarefa, mantendo todos os destinos existentes |
| P1 | Dashboard mistura visão do plantel, financeiro, CRM e reprodução | Não há leitura rápida do estado geral do criatório | Criar hierarquia: resumo do plantel, pendências prioritárias, atividade recente e visão resumida de gestão |
| P1 | Cards de indicador usam o mesmo padrão visual para números de naturezas diferentes | A importância relativa de cada indicador não fica evidente | Definir níveis visuais e semânticos; destacar apenas métricas de decisão |
| P1 | Estado de carregamento do conteúdo usa texto em tom claro sobre fundo claro em alguns fallbacks | Pode reduzir contraste e legibilidade | Unificar estados de loading/erro/vazio com tokens e contraste validados |
| P2 | Cabeçalho informa o nome da seção, mas não oferece contexto de localização ou ação principal consistente | A orientação e a descoberta de ações variam por tela | Definir padrão de título, descrição curta e ação contextual por módulo |
| P2 | Identidade tipográfica carrega Fraunces, Inter e IBM Plex Mono, mas o painel usa majoritariamente Inter e mono pontual | Sistema tipográfico pode parecer inconsistente | Formalizar escala tipográfica e limitar famílias por função |
| P2 | Comentários de tokens no App.jsx citam paleta marrom/parchment, enquanto a interface renderizada usa verde/branco | Documentação interna contradiz a identidade implementada | Atualizar comentários/tokens quando a etapa visual for implementada |

## 4. Pontos positivos que devem ser preservados

- Separação do DashboardTab e dos cards compartilhados.
- Carregamento lazy de módulos, reduzindo o custo inicial de telas não abertas.
- Sidebar recolhível no desktop.
- Menu mobile com tratamento de acessibilidade e safe areas já implementado.
- Menu de administração condicionado ao papel do usuário.
- Dashboard utiliza dados já carregados e encaminha para os módulos existentes.
- Identidade verde e branca já aparece na estrutura principal.
- O redesign pode ser realizado sem alterar o modelo de dados.

## 5. Riscos e limites técnicos

1. `src/App.jsx` concentra estado global do painel, carregamento de dados, permissões, navegação e renderização. Uma refatoração ampla pode introduzir regressões. Nesta etapa, evitar reescrever o componente.
2. Os IDs de navegação (`tab`) conectam menu, eventos globais, notificações e renderização. Renomear IDs exige busca completa de referências.
3. Algumas ações do menu executam fluxos específicos (por exemplo, `form` chama `startNew()`, `lista` chama `goToLista()`). Não substituir por navegação genérica.
4. O menu de administração depende de `isAdminUser`; não expor destinos administrativos para criadores comuns.
5. Dashboard e indicadores usam regras existentes de plantel, reprodução e financeiro. Não recalcular métricas visualmente sem validar as funções de domínio.
6. Nenhuma migração Supabase, mudança de RLS, alteração de autenticação ou publicação deve fazer parte do redesign visual.

## 6. Direção de experiência proposta

### Estrutura do painel
- Sidebar com grupos mais curtos, rótulos claros e estado ativo inequívoco.
- Acesso a perfil/conta no rodapé, sem competir com a navegação operacional.
- Ação “Adicionar ave” destacada e acessível em desktop e mobile.
- Cabeçalho com título da seção e espaço reservado para ação contextual.
- Área de conteúdo com largura, espaçamento e títulos consistentes.
- Menu mobile reorganizado para priorizar as tarefas mais frequentes, sem remover funcionalidades.

### Dashboard
Ordem recomendada:
1. Saudação e contexto do criatório.
2. Indicadores essenciais: aves no plantel, disponíveis para venda, casais e pendências importantes.
3. Próximas ações/pendências, com limite visual e links para os fluxos atuais.
4. Resumo financeiro compacto, sem competir com a visão do plantel.
5. Atividade recente (aves adicionadas/alteradas) e atalhos para módulos.

Os indicadores secundários (sexo, falecidas, clientes, indicações, pós-venda, ovos e nascimentos) devem continuar disponíveis, mas em blocos recolhidos ou em seus módulos de origem, conforme validação de uso.

### Direção visual
- Verde como cor de ação e orientação.
- Branco e tons neutros para superfícies.
- Bordas discretas, sombras leves e raio consistente.
- Tipografia com escala previsível e textos auxiliares legíveis.
- Estados de carregamento, vazio, erro e sucesso padronizados.
- Foco visível, alvos de toque confortáveis e contraste acessível.

## 7. Plano de execução

### Etapa 1 — Shell e navegação
- Mapear e preservar todos os IDs e ações existentes.
- Ajustar hierarquia e agrupamento do menu.
- Melhorar a ação primária de cadastro sem alterar o fluxo de cadastro.
- Padronizar cabeçalho, espaçamento e estados de carregamento.
- Validar desktop, tablet e mobile.

### Etapa 2 — Dashboard
- Reduzir a quantidade de informação concorrente na primeira dobra.
- Reorganizar indicadores por prioridade.
- Melhorar leitura de pendências e atalhos.
- Preservar fórmulas e origem dos dados.

### Etapa 3 — Componentes e módulos
- Criar padrões compartilhados para títulos, filtros, cards, tabelas/listas, formulários e estados.
- Aplicar os padrões módulo a módulo, sem redesenho em massa.

### Etapa 4 — Validação
- Executar build e testes existentes.
- Testar fluxos principais de navegação e cadastro.
- Conferir permissões administrativas.
- Validar breakpoints e acessibilidade básica.
- Revisar diff e confirmar ausência de alterações em banco/produção.

## 8. Critérios de aceite

- Todos os módulos e permissões existentes continuam acessíveis.
- A ação de cadastro mantém exatamente o fluxo de criação já implementado.
- Nenhuma regra de negócio ou fórmula é alterada pelo redesign visual.
- Nenhuma tabela, coluna, policy ou dado Supabase é alterado.
- Layout responsivo sem overflow horizontal em larguras comuns.
- Foco de teclado e rótulos acessíveis nos controles de navegação.
- Build e testes aplicáveis aprovados.
- Alterações permanecem somente na branch de desenvolvimento; sem deploy e sem merge para produção.

## 9. Próxima entrega

Implementar primeiro a Etapa 1 (shell e navegação), em mudanças pequenas e revisáveis. Em seguida, redesenhar o dashboard com base nesta auditoria.
