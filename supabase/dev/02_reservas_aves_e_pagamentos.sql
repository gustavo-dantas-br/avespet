-- AVESPET DEV — resolução da divergência de inventário de reservas.
-- Snapshot de metadados do Supabase produção (somente estrutura; nenhum dado de negócio).
-- NÃO EXECUTAR sem autorização posterior.

-- Ambas existem no schema public e são tabelas-base reais, não apenas nomes em migration:
CREATE TABLE IF NOT EXISTS public.reservas_aves (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  cliente_id uuid,
  ave_id uuid,
  postura_id uuid,
  tipo text NOT NULL DEFAULT 'ave_existente'::text,
  descricao_futura text,
  valor_total numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'reservada'::text,
  data_reserva date NOT NULL DEFAULT CURRENT_DATE,
  previsao_nascimento date,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reservas_aves_pkey PRIMARY KEY (id),
  CONSTRAINT reservas_aves_ave_id_fkey FOREIGN KEY (ave_id) REFERENCES public.aves(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES public.clientes(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_postura_id_fkey FOREIGN KEY (postura_id) REFERENCES public.posturas(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT reservas_aves_referencia_check CHECK (((tipo = 'ave_existente' AND ave_id IS NOT NULL) OR (tipo = 'antecipada' AND (ave_id IS NOT NULL OR descricao_futura IS NOT NULL OR postura_id IS NOT NULL)))),
  CONSTRAINT reservas_aves_status_check CHECK (status = ANY (ARRAY['aguardando_nascimento','aguardando_sinal','reservada','concluida','cancelada'])),
  CONSTRAINT reservas_aves_tipo_check CHECK (tipo = ANY (ARRAY['ave_existente','antecipada'])),
  CONSTRAINT reservas_aves_valor_total_check CHECK (valor_total >= 0)
);

CREATE TABLE IF NOT EXISTS public.reserva_pagamentos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL,
  user_id uuid NOT NULL,
  valor numeric(12,2) NOT NULL,
  data_pagamento date NOT NULL DEFAULT CURRENT_DATE,
  forma_pagamento text,
  descricao text,
  status text NOT NULL DEFAULT 'recebido'::text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reserva_pagamentos_pkey PRIMARY KEY (id),
  CONSTRAINT reserva_pagamentos_reserva_id_fkey FOREIGN KEY (reserva_id) REFERENCES public.reservas_aves(id) ON DELETE CASCADE,
  CONSTRAINT reserva_pagamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT reserva_pagamentos_status_check CHECK (status = ANY (ARRAY['recebido','estornado'])),
  CONSTRAINT reserva_pagamentos_valor_check CHECK (valor > 0)
);

CREATE INDEX IF NOT EXISTS reservas_aves_ave_idx ON public.reservas_aves USING btree (ave_id);
CREATE INDEX IF NOT EXISTS reservas_aves_cliente_idx ON public.reservas_aves USING btree (cliente_id);
CREATE INDEX IF NOT EXISTS reservas_aves_postura_id_idx ON public.reservas_aves USING btree (postura_id);
CREATE INDEX IF NOT EXISTS reservas_aves_user_status_idx ON public.reservas_aves USING btree (user_id,status);
CREATE UNIQUE INDEX IF NOT EXISTS reservas_aves_uma_reserva_ativa_por_ave_idx ON public.reservas_aves USING btree (ave_id) WHERE (ave_id IS NOT NULL AND status = ANY (ARRAY['aguardando_nascimento','aguardando_sinal','reservada']));
CREATE INDEX IF NOT EXISTS reserva_pagamentos_reserva_idx ON public.reserva_pagamentos USING btree (reserva_id,data_pagamento);
CREATE INDEX IF NOT EXISTS reserva_pagamentos_user_id_idx ON public.reserva_pagamentos USING btree (user_id);

-- RLS: reservas_aves: ALL authenticated, auth.uid() = user_id; WITH CHECK também valida
-- que cliente_id, ave_id e postura_id pertençam ao mesmo user_id.
-- RLS: reserva_pagamentos: ALL authenticated, auth.uid() = user_id e existe reserva pai
-- com mesmo user_id. Definições completas em 03_security_rls.sql.
