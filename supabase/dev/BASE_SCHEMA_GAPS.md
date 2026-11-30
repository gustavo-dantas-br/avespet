# Revisão do schema-base — branch dev-redesign-avespet

## Resultado da revisão

O snapshot estrutural contém 49 tabelas `public`, incluindo `aves`, e as duas tabelas de reservas. A primeira versão do SQL tinha os índices antes das tabelas e sete FKs apontando para tabelas ainda não criadas. Isso foi corrigido nesta revisão.

## Correções feitas

1. As 49 tabelas foram reordenadas topologicamente conforme as FKs internas a `public`.
2. A revisão não encontrou ciclos entre as 49 tabelas.
3. Os 49 índices foram movidos para depois de todas as tabelas e ajustados com `IF NOT EXISTS`.
4. As tabelas `reservas_aves` e `reserva_pagamentos` já estão no schema-base. Os sete índices do arquivo complementar também já constam no snapshot principal; o arquivo complementar não deve ser executado novamente.
5. As 88 policies foram preservadas.
6. RLS será habilitado em todas as 49 tabelas. As 14 tabelas sem policies ficarão sem acesso para `anon`/`authenticated` por padrão.
7. GRANTs mínimos foram derivados das operações e roles das policies existentes; nenhum GRANT é concedido a `service_role`.

## Limitações ainda abertas

- O snapshot reproduz metadados estruturais, não dados nem conteúdo de negócio.
- Dependências externas ao schema `public`, como `auth.users`, são fornecidas pelo Supabase.
- A instalação ainda precisa ser verificada no banco DEV; validação estática não substitui execução.
- As 63 funções e 14 triggers exigem revisão separada. Há 47 funções SECURITY DEFINER e chamadas/integrações que não devem ser ativadas nesta etapa.
- Schemas de infraestrutura, cron, pg_net, Vault, secrets e integrações externas continuam fora do escopo.
- O snapshot não pretende ser substituto do histórico original de migrations.

## Política de segurança

Não criar policies genéricas para as 14 tabelas sem policy identificada. RLS habilitado sem policy bloqueia o acesso via roles comuns; as permissões de acesso devem ser definidas somente depois de revisão funcional e de segurança específica.

Nenhuma consulta de linhas de negócio foi usada para produzir este pacote. Nenhum dado de produção foi copiado.
