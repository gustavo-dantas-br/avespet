-- Conclusão de reserva com seleção da ave no momento da venda/entrega.
-- Mantém a RPC antiga (um argumento) para compatibilidade com clientes já publicados.
-- A nova versão recebe explicitamente a ave escolhida e executa todas as alterações
-- na mesma transação PostgreSQL.

CREATE OR REPLACE FUNCTION public.concluir_reserva_ave(
  p_reserva_id uuid,
  p_ave_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_reserva public.reservas_aves%ROWTYPE;
  v_ave_data jsonb;
  v_cliente_data jsonb;
  v_updated_at timestamptz := now();
  v_recebido numeric := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autenticação necessária.' USING errcode = '28000';
  END IF;

  IF p_ave_id IS NULL THEN
    RAISE EXCEPTION 'Selecione a ave que será entregue ao cliente.' USING errcode = '23502';
  END IF;

  SELECT *
    INTO v_reserva
    FROM public.reservas_aves
   WHERE id = p_reserva_id
     AND user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserva não encontrada ou sem permissão.' USING errcode = 'P0002';
  END IF;

  IF v_reserva.status = 'concluida' THEN
    RAISE EXCEPTION 'Esta reserva já foi concluída.' USING errcode = '23505';
  END IF;

  IF v_reserva.status NOT IN ('reservada', 'aguardando_sinal', 'aguardando_nascimento') THEN
    RAISE EXCEPTION 'A reserva não está em um status que permita conclusão.' USING errcode = '23514';
  END IF;

  IF v_reserva.cliente_id IS NULL THEN
    RAISE EXCEPTION 'Vincule um cliente comprador antes de concluir a venda.' USING errcode = '23503';
  END IF;

  SELECT data
    INTO v_cliente_data
    FROM public.clientes
   WHERE id = v_reserva.cliente_id
     AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente comprador não encontrado ou sem permissão.' USING errcode = '23503';
  END IF;

  -- O lock da ave serializa duas tentativas concorrentes de concluir reservas
  -- diferentes usando a mesma ave.
  SELECT data
    INTO v_ave_data
    FROM public.aves
   WHERE id = p_ave_id
     AND user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ave não encontrada ou sem permissão.' USING errcode = 'P0002';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') = 'Vendida' THEN
    RAISE EXCEPTION 'Esta ave já está marcada como vendida.' USING errcode = '23505';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') IN ('Falecida', 'Perdida') THEN
    RAISE EXCEPTION 'Esta ave não está disponível para venda.' USING errcode = '23514';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') NOT IN ('No plantel', 'A venda', 'Reservada') THEN
    RAISE EXCEPTION 'O status atual da ave não permite concluir a venda.' USING errcode = '23514';
  END IF;

  IF COALESCE(v_ave_data->>'status', 'No plantel') = 'Reservada'
     AND v_reserva.ave_id IS DISTINCT FROM p_ave_id THEN
    RAISE EXCEPTION 'Esta ave está reservada em outro vínculo e não pode ser usada nesta venda.' USING errcode = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reservas_aves r
     WHERE r.user_id = v_user_id
       AND r.ave_id = p_ave_id
       AND r.id <> v_reserva.id
       AND r.status NOT IN ('concluida', 'cancelada')
  ) THEN
    RAISE EXCEPTION 'Esta ave já está vinculada a outra reserva ativa.' USING errcode = '23505';
  END IF;

  UPDATE public.aves
     SET data = v_ave_data || jsonb_build_object(
       'status', 'Vendida',
       'valorVenda', v_reserva.valor_total,
       'dataVenda', current_date::text,
       'dataEntrega', current_date::text,
       'statusPosVenda', 'Entregue',
       'clienteId', v_reserva.cliente_id::text,
       'compradorNome', COALESCE(v_cliente_data->>'nome', ''),
       'compradorTelefone', COALESCE(v_cliente_data->>'telefone', ''),
       'compradorEndereco', COALESCE(v_cliente_data->>'endereco', '')
     ),
         updated_at = v_updated_at
   WHERE id = p_ave_id
     AND user_id = v_user_id;

  UPDATE public.reservas_aves
     SET ave_id = p_ave_id,
         status = 'concluida',
         updated_at = v_updated_at
   WHERE id = v_reserva.id
     AND user_id = v_user_id;

  SELECT COALESCE(sum(p.valor), 0)
    INTO v_recebido
    FROM public.reserva_pagamentos p
   WHERE p.reserva_id = v_reserva.id
     AND p.user_id = v_user_id
     AND p.status = 'recebido';

  RETURN jsonb_build_object(
    'reserva_id', v_reserva.id,
    'ave_id', p_ave_id,
    'cliente_id', v_reserva.cliente_id,
    'status', 'concluida',
    'status_ave', 'Vendida',
    'status_pos_venda', 'Entregue',
    'valor_total', v_reserva.valor_total,
    'saldo_pendente', greatest(v_reserva.valor_total - v_recebido, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.concluir_reserva_ave(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_reserva_ave(uuid, uuid) TO authenticated;
