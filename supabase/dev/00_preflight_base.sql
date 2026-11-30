-- Avespet — pré-verificação do schema-base do ambiente de desenvolvimento.
-- SOMENTE LEITURA: não cria, altera ou remove objetos e não consulta dados de usuários.
-- Executar futuramente apenas no projeto avespet-dev, após autorização.
--
-- O resultado mostra se as relações centrais existem. A presença de uma relação
-- não prova que suas colunas, constraints, índices ou policies estejam corretos.

with expected(relation_name, purpose) as (
  values
    ('public.aves', 'Plantel e reprodução'),
    ('public.admins', 'Permissões administrativas legadas'),
    ('public.master_admins', 'Permissões Master'),
    ('public.perfil_criador', 'Perfil do criador'),
    ('public.perfil_criador_privado', 'Dados privados do criador'),
    ('public.anuncios', 'Anúncios e vitrine'),
    ('public.perdidas', 'Registro legado de aves perdidas'),
    ('public.achados_anilha', 'Aves encontradas por anilha'),
    ('public.notificacoes', 'Central de notificações'),
    ('public.artigos', 'Guias e conteúdo público'),
    ('public.reservas_aves', 'Reservas de aves'),
    ('public.reserva_pagamentos', 'Pagamentos de reservas')
)
select
  relation_name,
  purpose,
  to_regclass(relation_name) is not null as exists_in_database
from expected
order by relation_name;

-- Verificação de histórico de migrations (somente metadados).
select
  to_regclass('supabase_migrations.schema_migrations') as migration_history_relation;
