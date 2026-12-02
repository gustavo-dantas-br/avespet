-- Integridade da busca por anilha e vínculo de aves encontradas.
-- Não cria tabelas nem altera registros existentes.
-- O registro público nunca recebe contato do tutor; a intermediação permanece com o Avespet.

CREATE OR REPLACE FUNCTION public.buscar_perdida_por_anilha(p_anilha text)
RETURNS TABLE (
  id uuid,
  status text,
  nome_ave text,
  especie text,
  cor_mutacao text,
  anilha text,
  foto text,
  nome_criatorio text,
  whatsapp text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    p.id,
    p.status,
    p.data ->> 'nomeAve',
    p.data ->> 'especie',
    p.data ->> 'corMutacao',
    NULL::text,
    p.data ->> 'foto',
    NULL::text,
    NULL::text
  FROM public.perdidas AS p
  WHERE p.status = 'perdida'
    AND p_anilha IS NOT NULL
    AND pg_catalog.btrim(p_anilha) <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(p.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g') <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(p.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g')
      = pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g')
    AND pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g') <> '';
$function$;

REVOKE ALL ON FUNCTION public.buscar_perdida_por_anilha(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_perdida_por_anilha(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.buscar_anuncio_perdido_por_anilha(p_anilha text)
RETURNS TABLE (
  id uuid,
  status text,
  nome_ave text,
  especie text,
  cor_mutacao text,
  anilha text,
  foto text,
  nome_criatorio text,
  whatsapp text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    a.id,
    'perdida'::text,
    a.data ->> 'nomeAve',
    a.data ->> 'especie',
    a.data ->> 'cor',
    NULL::text,
    a.data ->> 'foto',
    NULL::text,
    NULL::text
  FROM public.anuncios_aves_perdidas AS a
  WHERE a.status = 'aprovado'
    AND a.user_id IS NOT NULL
    AND p_anilha IS NOT NULL
    AND pg_catalog.btrim(p_anilha) <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(a.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g') <> ''
    AND pg_catalog.regexp_replace(pg_catalog.upper(COALESCE(a.data ->> 'anilha', '')), '[^A-Z0-9]', '', 'g')
      = pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g')
    AND pg_catalog.regexp_replace(pg_catalog.upper(pg_catalog.btrim(p_anilha)), '[^A-Z0-9]', '', 'g') <> '';
$function$;

REVOKE ALL ON FUNCTION public.buscar_anuncio_perdido_por_anilha(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_anuncio_perdido_por_anilha(text) TO anon, authenticated;

-- Registros sem correspondência exata permanecem pendentes de análise.
-- Não procurar por fragmentos em public.aves: essa tabela contém aves do plantel,
-- não apenas aves perdidas, e uma busca parcial pode associar o tutor errado.
CREATE OR REPLACE FUNCTION public.registrar_achado_anilha(
  p_anilha text,
  p_nome text,
  p_telefone text,
  p_mensagem text,
  p_endereco text DEFAULT ''::text,
  p_foto text DEFAULT ''::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_anilha text := pg_catalog.btrim(COALESCE(p_anilha, ''));
  v_nome text := pg_catalog.btrim(COALESCE(p_nome, ''));
  v_telefone text := pg_catalog.btrim(COALESCE(p_telefone, ''));
  v_mensagem text := pg_catalog.btrim(COALESCE(p_mensagem, ''));
  v_endereco text := pg_catalog.btrim(COALESCE(p_endereco, ''));
  v_foto text := COALESCE(p_foto, '');
BEGIN
  IF pg_catalog.char_length(v_anilha) > 100 THEN
    RAISE EXCEPTION 'Anilha inválida.';
  END IF;
  IF v_nome = '' OR pg_catalog.char_length(v_nome) > 120 THEN
    RAISE EXCEPTION 'Nome inválido.';
  END IF;
  IF v_telefone = '' OR pg_catalog.char_length(v_telefone) > 30 THEN
    RAISE EXCEPTION 'Telefone inválido.';
  END IF;
  IF pg_catalog.char_length(v_mensagem) > 2000 THEN
    RAISE EXCEPTION 'Mensagem muito longa.';
  END IF;
  IF pg_catalog.char_length(v_endereco) > 500 THEN
    RAISE EXCEPTION 'Endereço muito longo.';
  END IF;
  IF pg_catalog.char_length(v_foto) > 1000000 THEN
    RAISE EXCEPTION 'Imagem muito grande.';
  END IF;

  INSERT INTO public.achados_anilha (
    anilha_buscada,
    nome_encontrador,
    telefone_encontrador,
    mensagem,
    endereco,
    foto,
    owner_user_id,
    anuncio_perdido_id,
    ave_nome
  )
  VALUES (
    CASE WHEN v_anilha = '' THEN 'SEM ANILHA' ELSE v_anilha END,
    v_nome,
    v_telefone,
    v_mensagem,
    NULLIF(v_endereco, ''),
    NULLIF(v_foto, ''),
    NULL,
    NULL,
    NULL
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_achado_anilha(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_achado_anilha(text, text, text, text, text, text) TO anon, authenticated;

-- Avistamento vinculado exige o ID exato de um anúncio aprovado e com tutor.
-- O contato do tutor nunca é retornado à pessoa que encontrou a ave.
CREATE OR REPLACE FUNCTION public.registrar_avistamento_vinculado_com_foto(
  p_id uuid,
  p_nome text,
  p_telefone text,
  p_local text,
  p_mensagem text,
  p_foto text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_anuncio public.anuncios_aves_perdidas%ROWTYPE;
  v_nome text := pg_catalog.btrim(COALESCE(p_nome, ''));
  v_telefone text := pg_catalog.btrim(COALESCE(p_telefone, ''));
  v_local text := pg_catalog.btrim(COALESCE(p_local, ''));
  v_mensagem text := pg_catalog.btrim(COALESCE(p_mensagem, ''));
  v_foto text := COALESCE(p_foto, '');
  v_telefone_digitos text;
  v_anilha text;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Selecione o anúncio correspondente.';
  END IF;
  v_telefone_digitos := pg_catalog.regexp_replace(v_telefone, '[^0-9]', '', 'g');
  IF pg_catalog.char_length(v_nome) NOT BETWEEN 2 AND 120
     OR pg_catalog.char_length(v_telefone) NOT BETWEEN 8 AND 30
     OR pg_catalog.char_length(v_telefone_digitos) NOT BETWEEN 8 AND 15
     OR pg_catalog.char_length(v_local) NOT BETWEEN 3 AND 500
     OR pg_catalog.char_length(v_mensagem) > 1800
     OR v_foto = ''
     OR pg_catalog.char_length(v_foto) > 1000000 THEN
    RAISE EXCEPTION 'Revise os dados do avistamento e envie uma foto da ave.';
  END IF;

  SELECT *
    INTO v_anuncio
  FROM public.anuncios_aves_perdidas
  WHERE id = p_id
    AND status = 'aprovado'
    AND user_id IS NOT NULL
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Busca indisponível ou encerrada.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_id::text || v_telefone_digitos, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.achados_anilha h
    WHERE h.anuncio_perdido_id = p_id
      AND pg_catalog.regexp_replace(COALESCE(h.telefone_encontrador, ''), '[^0-9]', '', 'g') = v_telefone_digitos
      AND h.criado_em > pg_catalog.now() - interval '2 minutes'
  ) THEN
    RAISE EXCEPTION 'Aviso recente já registrado. Aguarde antes de reenviar.';
  END IF;

  v_anilha := COALESCE(NULLIF(pg_catalog.btrim(v_anuncio.data ->> 'anilha'), ''), 'ANILHA NÃO INFORMADA');

  INSERT INTO public.achados_anilha (
    anuncio_perdido_id,
    anilha_buscada,
    nome_encontrador,
    telefone_encontrador,
    mensagem,
    endereco,
    foto,
    owner_user_id,
    ave_nome
  )
  VALUES (
    p_id,
    v_anilha,
    v_nome,
    v_telefone,
    'Avistamento vinculado ao anúncio ' || p_id::text || E'\n' || v_mensagem,
    v_local,
    v_foto,
    v_anuncio.user_id,
    COALESCE(NULLIF(v_anuncio.data ->> 'nomeAve', ''), NULLIF(v_anuncio.data ->> 'especie', ''), 'Ave perdida')
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_avistamento_vinculado_com_foto(uuid, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_avistamento_vinculado_com_foto(uuid, text, text, text, text, text) TO anon, authenticated;

-- Só associa automaticamente registros ainda sem vínculo quando existe
-- exatamente um anúncio aprovado para a anilha. Nunca sobrescreve associação
-- anterior nem considera aves comuns do plantel.
CREATE OR REPLACE FUNCTION public.vincular_achados_anilha_ao_anuncio_aprovado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_anilha text;
  v_total_anuncios integer;
  v_anuncio_id uuid;
  v_titular uuid;
  v_nome_ave text;
BEGIN
  IF NEW.status <> 'aprovado' OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_anilha := pg_catalog.regexp_replace(
    pg_catalog.upper(COALESCE(NEW.data ->> 'anilha', '')),
    '[^A-Z0-9]', '', 'g'
  );

  IF v_anilha = '' THEN
    RETURN NEW;
  END IF;

  SELECT
    pg_catalog.count(*),
    (pg_catalog.min(a.id::text))::uuid,
    (pg_catalog.min(a.user_id::text))::uuid,
    pg_catalog.min(COALESCE(NULLIF(a.data ->> 'nomeAve', ''), NULLIF(a.data ->> 'especie', '')))
  INTO v_total_anuncios, v_anuncio_id, v_titular, v_nome_ave
  FROM public.anuncios_aves_perdidas AS a
  WHERE a.status = 'aprovado'
    AND a.user_id IS NOT NULL
    AND pg_catalog.regexp_replace(
      pg_catalog.upper(COALESCE(a.data ->> 'anilha', '')),
      '[^A-Z0-9]', '', 'g'
    ) = v_anilha;

  IF v_total_anuncios = 1 THEN
    UPDATE public.achados_anilha AS h
    SET owner_user_id = v_titular,
        anuncio_perdido_id = v_anuncio_id,
        ave_nome = COALESCE(v_nome_ave, h.ave_nome)
    WHERE h.owner_user_id IS NULL
      AND h.anuncio_perdido_id IS NULL
      AND h.status IN ('novo', 'contatado')
      AND pg_catalog.regexp_replace(
        pg_catalog.upper(COALESCE(h.anilha_buscada, '')),
        '[^A-Z0-9]', '', 'g'
      ) = v_anilha;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_vincular_achados_anilha_anuncio_aprovado
  ON public.anuncios_aves_perdidas;

CREATE TRIGGER trg_vincular_achados_anilha_anuncio_aprovado
AFTER INSERT OR UPDATE OF status, data, user_id
ON public.anuncios_aves_perdidas
FOR EACH ROW
EXECUTE FUNCTION public.vincular_achados_anilha_ao_anuncio_aprovado();

REVOKE ALL ON FUNCTION public.vincular_achados_anilha_ao_anuncio_aprovado() FROM PUBLIC, anon, authenticated;
