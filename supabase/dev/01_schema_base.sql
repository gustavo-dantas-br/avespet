-- AVESPET DEV: snapshot estrutural do schema public, derivado exclusivamente de metadados.
-- Aplicar somente no projeto Supabase avespet-dev (tmwzpwcrcnmmfpocoaqt).
-- Não contém dados de negócio nem objetos copiados de auth.users.
-- Ordem das tabelas calculada pelas dependências de FKs internas ao schema public.
-- Índices são criados após todas as tabelas; IF NOT EXISTS permite reexecução segura.
-- Dependências externas (auth.users e gen_random_uuid()) são fornecidas pelo Supabase/Postgres.

CREATE TABLE IF NOT EXISTS public.admins (  user_id uuid NOT NULL,
  criado_em timestamp with time zone DEFAULT now(),
  CONSTRAINT admins_pkey PRIMARY KEY (user_id),
  CONSTRAINT admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.agenda_tarefas (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  titulo text NOT NULL,
  categoria text NOT NULL DEFAULT 'manejo'::text,
  dia date NOT NULL,
  concluida boolean NOT NULL DEFAULT false,
  observacao text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT agenda_tarefas_categoria_check CHECK ((categoria = ANY (ARRAY['manejo'::text, 'reproducao'::text, 'saude'::text, 'posvenda'::text, 'outro'::text]))),
  CONSTRAINT agenda_tarefas_observacao_check CHECK ((char_length(observacao) <= 1000)),
  CONSTRAINT agenda_tarefas_pkey PRIMARY KEY (id),
  CONSTRAINT agenda_tarefas_titulo_check CHECK (((char_length(btrim(titulo)) >= 1) AND (char_length(btrim(titulo)) <= 140))),
  CONSTRAINT agenda_tarefas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.anuncios (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  ave_id uuid NOT NULL,
  data jsonb NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamp with time zone DEFAULT now(),
  status text NOT NULL DEFAULT 'pendente'::text,
  visualizacoes integer NOT NULL DEFAULT 0,
  cliques integer NOT NULL DEFAULT 0,
  CONSTRAINT anuncios_pkey PRIMARY KEY (id),
  CONSTRAINT anuncios_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text]))),
  CONSTRAINT anuncios_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.anuncios_aves_perdidas (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  data jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pendente'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  user_id uuid,
  CONSTRAINT anuncios_aves_perdidas_pkey PRIMARY KEY (id),
  CONSTRAINT anuncios_aves_perdidas_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'aprovado'::text, 'rejeitado'::text, 'encerrado'::text, 'reencontrado'::text]))),
  CONSTRAINT anuncios_aves_perdidas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.artigos (  id uuid NOT NULL,
  slug text NOT NULL,
  titulo text NOT NULL,
  resumo text,
  corpo text NOT NULL,
  especie text NOT NULL DEFAULT 'Geral'::text,
  categoria text,
  video_url text,
  publicado boolean NOT NULL DEFAULT false,
  publicado_em timestamp with time zone,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT artigos_categoria_check CHECK (((categoria IS NULL) OR (length(categoria) <= 60))),
  CONSTRAINT artigos_corpo_check CHECK (((length(corpo) >= 1) AND (length(corpo) <= 60000))),
  CONSTRAINT artigos_especie_check CHECK ((especie = ANY (ARRAY['Geral'::text, 'Ring Neck'::text, 'Calopsita'::text]))),
  CONSTRAINT artigos_pkey PRIMARY KEY (id),
  CONSTRAINT artigos_resumo_check CHECK (((resumo IS NULL) OR (length(resumo) <= 400))),
  CONSTRAINT artigos_slug_check CHECK (((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (length(slug) <= 80))),
  CONSTRAINT artigos_slug_key UNIQUE (slug),
  CONSTRAINT artigos_titulo_check CHECK (((length(titulo) >= 1) AND (length(titulo) <= 200))),
  CONSTRAINT artigos_video_url_check CHECK (((video_url IS NULL) OR (length(video_url) <= 300))));

CREATE TABLE IF NOT EXISTS public.aves (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT aves_pkey PRIMARY KEY (id),
  CONSTRAINT aves_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.aves_perdidas (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  nome_responsavel text NOT NULL,
  telefone_whatsapp text NOT NULL,
  anilha text,
  especie text NOT NULL,
  mutacao text,
  foto_url text,
  endereco_perda text NOT NULL,
  cidade text NOT NULL,
  estado text DEFAULT 'SP'::text,
  oferece_recompensa boolean DEFAULT false,
  valor_recompensa numeric(10,2) DEFAULT 0.00,
  observacao text,
  interesse_impulsionamento boolean DEFAULT true,
  status text DEFAULT 'perdida'::text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT aves_perdidas_pkey PRIMARY KEY (id),
  CONSTRAINT aves_perdidas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL);

CREATE TABLE IF NOT EXISTS public.avespet_ia_config (  id boolean NOT NULL DEFAULT true,
  liberacao_temporaria boolean NOT NULL DEFAULT false,
  limite_usuario_dia integer NOT NULL DEFAULT 5,
  limite_usuario_mes integer NOT NULL DEFAULT 30,
  limite_global_dia integer NOT NULL DEFAULT 20,
  limite_global_minuto integer NOT NULL DEFAULT 2,
  CONSTRAINT avespet_ia_config_id_check CHECK (id),
  CONSTRAINT avespet_ia_config_limite_global_dia_check CHECK (((limite_global_dia >= 1) AND (limite_global_dia <= 10000))),
  CONSTRAINT avespet_ia_config_limite_global_minuto_check CHECK (((limite_global_minuto >= 1) AND (limite_global_minuto <= 100))),
  CONSTRAINT avespet_ia_config_limite_usuario_dia_check CHECK (((limite_usuario_dia >= 1) AND (limite_usuario_dia <= 100))),
  CONSTRAINT avespet_ia_config_limite_usuario_mes_check CHECK (((limite_usuario_mes >= 1) AND (limite_usuario_mes <= 3000))),
  CONSTRAINT avespet_ia_config_pkey PRIMARY KEY (id));


-- Seed técnico idempotente: o controle de IA permanece fechado por padrão.
INSERT INTO public.avespet_ia_config (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.avespet_ia_consumo (  escopo text NOT NULL,
  janela text NOT NULL,
  quantidade integer NOT NULL DEFAULT 0,
  CONSTRAINT avespet_ia_consumo_pkey PRIMARY KEY (escopo, janela),
  CONSTRAINT avespet_ia_consumo_quantidade_check CHECK ((quantidade >= 0)));

CREATE TABLE IF NOT EXISTS public.campaign_packages (  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT ''::text,
  reach_label text NOT NULL,
  duration_days integer NOT NULL,
  radius_km integer NOT NULL,
  price_cents integer NOT NULL,
  media_cents integer NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  media_tax_bps integer NOT NULL DEFAULT 1215,
  operating_cents integer NOT NULL DEFAULT 0,
  company_tax_bps integer NOT NULL DEFAULT 0,
  reach_min integer DEFAULT 
CASE
    WHEN ((code = 'destaque'::text) OR (media_cents = 0)) THEN NULL::integer
    ELSE ((floor((((media_cents)::numeric - round((((media_cents)::numeric * (media_tax_bps)::numeric) / (10000)::numeric))) / (600)::numeric)))::integer * 100)
END,
  reach_max integer DEFAULT 
CASE
    WHEN ((code = 'destaque'::text) OR (media_cents = 0)) THEN NULL::integer
    ELSE ((floor((((media_cents)::numeric - round((((media_cents)::numeric * (media_tax_bps)::numeric) / (10000)::numeric))) / (180)::numeric)))::integer * 100)
END,
  CONSTRAINT campaign_packages_check CHECK (((media_cents >= 0) AND (media_cents <= price_cents))),
  CONSTRAINT campaign_packages_code_check CHECK ((code = ANY (ARRAY['destaque'::text, 'bairro'::text, 'cidade'::text, 'regional'::text]))),
  CONSTRAINT campaign_packages_company_tax_bps_check CHECK (((company_tax_bps >= 0) AND (company_tax_bps <= 10000))),
  CONSTRAINT campaign_packages_description_check CHECK ((char_length(description) <= 500)),
  CONSTRAINT campaign_packages_duration_days_check CHECK (((duration_days >= 1) AND (duration_days <= 90))),
  CONSTRAINT campaign_packages_media_tax_bps_check CHECK (((media_tax_bps >= 0) AND (media_tax_bps <= 10000))),
  CONSTRAINT campaign_packages_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80))),
  CONSTRAINT campaign_packages_operating_cents_check CHECK ((operating_cents >= 0)),
  CONSTRAINT campaign_packages_pkey PRIMARY KEY (code),
  CONSTRAINT campaign_packages_price_cents_check CHECK (((price_cents >= 1) AND (price_cents <= 10000000))),
  CONSTRAINT campaign_packages_radius_km_check CHECK (((radius_km >= 0) AND (radius_km <= 100))),
  CONSTRAINT campaign_packages_reach_label_check CHECK (((char_length(reach_label) >= 2) AND (char_length(reach_label) <= 100))));

CREATE TABLE IF NOT EXISTS public.clientes (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT clientes_pkey PRIMARY KEY (id),
  CONSTRAINT clientes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.creator_entitlement_overrides (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  max_birds_override integer,
  unlimited_birds_override boolean NOT NULL DEFAULT false,
  feature_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text NOT NULL DEFAULT ''::text,
  expires_at timestamp with time zone,
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT creator_entitlement_overrides_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT creator_entitlement_overrides_max_birds_check CHECK (((max_birds_override IS NULL) OR (max_birds_override >= 0))),
  CONSTRAINT creator_entitlement_overrides_pkey PRIMARY KEY (id),
  CONSTRAINT creator_entitlement_overrides_unlimited_check CHECK (((NOT unlimited_birds_override) OR (max_birds_override IS NULL))),
  CONSTRAINT creator_entitlement_overrides_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT creator_entitlement_overrides_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT creator_entitlement_overrides_user_id_key UNIQUE (user_id));

CREATE TABLE IF NOT EXISTS public.despesas (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT despesas_pkey PRIMARY KEY (id),
  CONSTRAINT despesas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.email_news_preferences (  user_id uuid NOT NULL,
  opted_in boolean NOT NULL DEFAULT false,
  consented_at timestamp with time zone,
  opted_out_at timestamp with time zone,
  consent_source text NOT NULL DEFAULT 'perfil_criador'::text,
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT email_news_preferences_pkey PRIMARY KEY (user_id),
  CONSTRAINT email_news_preferences_unsubscribe_token_key UNIQUE (unsubscribe_token),
  CONSTRAINT email_news_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.email_reengagement_delivery (  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  user_id uuid NOT NULL,
  episode_at timestamp with time zone NOT NULL,
  status text NOT NULL,
  topic text NOT NULL,
  provider_id text,
  failure_reason text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  sent_at timestamp with time zone,
  article_slug text,
  CONSTRAINT email_reengagement_delivery_pkey PRIMARY KEY (id),
  CONSTRAINT email_reengagement_delivery_status_check CHECK ((status = ANY (ARRAY['processing'::text, 'sent'::text, 'failed'::text, 'uncertain'::text]))),
  CONSTRAINT email_reengagement_delivery_topic_check CHECK ((topic = ANY (ARRAY['ringneck'::text, 'calopsita'::text, 'geral'::text]))),
  CONSTRAINT email_reengagement_delivery_user_id_episode_at_key UNIQUE (user_id, episode_at),
  CONSTRAINT email_reengagement_delivery_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.email_reengagement_settings (  singleton boolean NOT NULL DEFAULT true,
  enabled boolean NOT NULL DEFAULT false,
  min_inactive_days smallint NOT NULL DEFAULT 5,
  cooldown_days smallint NOT NULL DEFAULT 30,
  max_per_day smallint NOT NULL DEFAULT 10,
  scheduler_sha256 text NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT email_reengagement_settings_cooldown_days_check CHECK (((cooldown_days >= 14) AND (cooldown_days <= 90))),
  CONSTRAINT email_reengagement_settings_max_per_day_check CHECK (((max_per_day >= 1) AND (max_per_day <= 50))),
  CONSTRAINT email_reengagement_settings_min_inactive_days_check CHECK (((min_inactive_days >= 5) AND (min_inactive_days <= 90))),
  CONSTRAINT email_reengagement_settings_pkey PRIMARY KEY (singleton),
  CONSTRAINT email_reengagement_settings_scheduler_sha256_check CHECK ((char_length(scheduler_sha256) = 64)),
  CONSTRAINT email_reengagement_settings_singleton_check CHECK ((singleton = true)));

CREATE TABLE IF NOT EXISTS public.email_user_activity (  user_id uuid NOT NULL,
  last_seen_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT email_user_activity_pkey PRIMARY KEY (user_id),
  CONSTRAINT email_user_activity_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.fornecedores (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT fornecedores_pkey PRIMARY KEY (id),
  CONSTRAINT fornecedores_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.indicacoes (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT indicacoes_pkey PRIMARY KEY (id),
  CONSTRAINT indicacoes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.master_admins (  user_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  papel text NOT NULL DEFAULT 'master'::text,
  CONSTRAINT master_admins_papel_check CHECK ((papel = ANY (ARRAY['owner'::text, 'master'::text]))),
  CONSTRAINT master_admins_pkey PRIMARY KEY (user_id),
  CONSTRAINT master_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.master_audit_log (  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  actor_user_id uuid NOT NULL,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT master_audit_log_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT master_audit_log_pkey PRIMARY KEY (id));

CREATE TABLE IF NOT EXISTS public.master_notifications (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_key text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  message text NOT NULL DEFAULT ''::text,
  priority text NOT NULL DEFAULT 'normal'::text,
  target_section text NOT NULL,
  source_created_at timestamp with time zone NOT NULL DEFAULT now(),
  read_at timestamp with time zone,
  archived_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT master_notifications_category_check CHECK ((category = ANY (ARRAY['support'::text, 'email'::text, 'moderation'::text, 'infrastructure'::text, 'account'::text]))),
  CONSTRAINT master_notifications_pkey PRIMARY KEY (id),
  CONSTRAINT master_notifications_priority_check CHECK ((priority = ANY (ARRAY['normal'::text, 'high'::text, 'critical'::text]))),
  CONSTRAINT master_notifications_source_key_key UNIQUE (source_key));

CREATE TABLE IF NOT EXISTS public.master_support_cases (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'novo'::text,
  priority text NOT NULL DEFAULT 'normal'::text,
  assigned_to uuid,
  internal_note text NOT NULL DEFAULT ''::text,
  updated_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT master_support_cases_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT master_support_cases_internal_note_check CHECK ((char_length(internal_note) <= 2000)),
  CONSTRAINT master_support_cases_pkey PRIMARY KEY (id),
  CONSTRAINT master_support_cases_priority_check CHECK ((priority = ANY (ARRAY['normal'::text, 'alta'::text, 'urgente'::text]))),
  CONSTRAINT master_support_cases_source_check CHECK ((source = ANY (ARRAY['achado'::text, 'perdida'::text, 'campanha'::text]))),
  CONSTRAINT master_support_cases_source_source_id_key UNIQUE (source, source_id),
  CONSTRAINT master_support_cases_status_check CHECK ((status = ANY (ARRAY['novo'::text, 'em_andamento'::text, 'aguardando'::text, 'concluido'::text]))),
  CONSTRAINT master_support_cases_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE RESTRICT);

CREATE TABLE IF NOT EXISTS public.master_support_events (  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  source text NOT NULL,
  source_id uuid NOT NULL,
  event_type text NOT NULL,
  summary text NOT NULL,
  actor_user_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT master_support_events_event_type_check CHECK ((event_type = ANY (ARRAY['created'::text, 'ad_updated'::text, 'moderated'::text, 'draft_prepared'::text, 'email_sent'::text, 'email_received'::text, 'support_updated'::text]))),
  CONSTRAINT master_support_events_pkey PRIMARY KEY (id),
  CONSTRAINT master_support_events_source_check CHECK ((source = 'perdida'::text)),
  CONSTRAINT master_support_events_summary_check CHECK (((char_length(summary) >= 1) AND (char_length(summary) <= 180))));

CREATE TABLE IF NOT EXISTS public.mutacoes (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT mutacoes_pkey PRIMARY KEY (id),
  CONSTRAINT mutacoes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.notificacoes (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  audience text NOT NULL DEFAULT 'cliente'::text,
  tipo text NOT NULL,
  titulo text NOT NULL,
  mensagem text NOT NULL,
  referencia_tipo text,
  referencia_id uuid,
  chave_evento text NOT NULL,
  lida_em timestamp with time zone,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  arquivada_em timestamp with time zone,
  CONSTRAINT notificacoes_audience_check CHECK ((audience = ANY (ARRAY['cliente'::text, 'admin'::text]))),
  CONSTRAINT notificacoes_chave_evento_key UNIQUE (chave_evento),
  CONSTRAINT notificacoes_pkey PRIMARY KEY (id),
  CONSTRAINT notificacoes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.perdidas (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  ave_id uuid NOT NULL,
  data jsonb NOT NULL,
  status text NOT NULL DEFAULT 'perdida'::text,
  criado_em timestamp with time zone DEFAULT now(),
  CONSTRAINT perdidas_pkey PRIMARY KEY (id),
  CONSTRAINT perdidas_status_check CHECK ((status = ANY (ARRAY['perdida'::text, 'encontrada'::text]))),
  CONSTRAINT perdidas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.perfil_criador (  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT perfil_criador_pkey PRIMARY KEY (user_id),
  CONSTRAINT perfil_criador_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.perfil_criador_privado (  user_id uuid NOT NULL,
  endereco text NOT NULL DEFAULT ''::text,
  numero text NOT NULL DEFAULT ''::text,
  complemento text NOT NULL DEFAULT ''::text,
  bairro text NOT NULL DEFAULT ''::text,
  cidade text NOT NULL DEFAULT ''::text,
  uf text NOT NULL DEFAULT ''::text,
  cep text NOT NULL DEFAULT ''::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT perfil_criador_privado_pkey PRIMARY KEY (user_id),
  CONSTRAINT perfil_criador_privado_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.platform_feature_rollout (  feature_key text NOT NULL,
  enforcement_enabled boolean NOT NULL DEFAULT false,
  CONSTRAINT platform_feature_rollout_pkey PRIMARY KEY (feature_key));

CREATE TABLE IF NOT EXISTS public.platform_plans (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT ''::text,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'BRL'::text,
  billing_interval text NOT NULL DEFAULT 'monthly'::text,
  max_birds integer,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_free boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT platform_plans_billing_interval_check CHECK ((billing_interval = ANY (ARRAY['monthly'::text, 'yearly'::text, 'one_time'::text]))),
  CONSTRAINT platform_plans_code_key UNIQUE (code),
  CONSTRAINT platform_plans_free_price_check CHECK (((NOT is_free) OR (price_cents = 0))),
  CONSTRAINT platform_plans_initial_zero_price_check CHECK ((price_cents = 0)),
  CONSTRAINT platform_plans_launch_visibility_check CHECK (((NOT is_active) OR (is_free AND (code = 'free'::text)))),
  CONSTRAINT platform_plans_max_birds_check CHECK (((max_birds IS NULL) OR (max_birds >= 0))),
  CONSTRAINT platform_plans_pkey PRIMARY KEY (id),
  CONSTRAINT platform_plans_price_cents_check CHECK ((price_cents >= 0)));

CREATE TABLE IF NOT EXISTS public.posturas (  id uuid NOT NULL,
  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT posturas_pkey PRIMARY KEY (id),
  CONSTRAINT posturas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_label text,
  platform text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  last_seen_at timestamp with time zone NOT NULL DEFAULT now(),
  revoked_at timestamp with time zone,
  CONSTRAINT push_subscriptions_auth_not_empty CHECK ((length(TRIM(BOTH FROM auth)) > 0)),
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint),
  CONSTRAINT push_subscriptions_endpoint_not_empty CHECK ((length(TRIM(BOTH FROM endpoint)) > 0)),
  CONSTRAINT push_subscriptions_p256dh_not_empty CHECK ((length(TRIM(BOTH FROM p256dh)) > 0)),
  CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id),
  CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.reunion_editorial_stories (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  bird_name text NOT NULL,
  species text NOT NULL,
  city text NOT NULL,
  story text NOT NULL,
  kind text NOT NULL DEFAULT 'illustrative'::text,
  consent_confirmed boolean NOT NULL DEFAULT false,
  photo_path text NOT NULL,
  state text NOT NULL DEFAULT 'draft'::text,
  publish_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reunion_editorial_stories_bird_name_check CHECK (((char_length(btrim(bird_name)) >= 1) AND (char_length(btrim(bird_name)) <= 80))),
  CONSTRAINT reunion_editorial_stories_check CHECK (((kind = 'illustrative'::text) OR consent_confirmed)),
  CONSTRAINT reunion_editorial_stories_check1 CHECK (((state <> 'scheduled'::text) OR (publish_at IS NOT NULL))),
  CONSTRAINT reunion_editorial_stories_city_check CHECK (((char_length(btrim(city)) >= 1) AND (char_length(btrim(city)) <= 100))),
  CONSTRAINT reunion_editorial_stories_kind_check CHECK ((kind = ANY (ARRAY['illustrative'::text, 'authorized'::text]))),
  CONSTRAINT reunion_editorial_stories_photo_path_check CHECK ((photo_path ~ '^[0-9a-f-]{36}[.]jpg$'::text)),
  CONSTRAINT reunion_editorial_stories_photo_path_key UNIQUE (photo_path),
  CONSTRAINT reunion_editorial_stories_pkey PRIMARY KEY (id),
  CONSTRAINT reunion_editorial_stories_species_check CHECK (((char_length(btrim(species)) >= 1) AND (char_length(btrim(species)) <= 120))),
  CONSTRAINT reunion_editorial_stories_state_check CHECK ((state = ANY (ARRAY['draft'::text, 'scheduled'::text, 'hidden'::text]))),
  CONSTRAINT reunion_editorial_stories_story_check CHECK (((char_length(btrim(story)) >= 1) AND (char_length(btrim(story)) <= 3000))),
  CONSTRAINT reunion_editorial_stories_title_check CHECK (((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 150))));

CREATE TABLE IF NOT EXISTS public.support_tickets (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  protocol text NOT NULL DEFAULT ((('AVS-'::text || to_char(now(), 'YYMMDD'::text)) || '-'::text) || upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 6))),
  user_id uuid NOT NULL,
  creator_name text NOT NULL DEFAULT ''::text,
  creator_email text NOT NULL DEFAULT ''::text,
  subject text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'aberto'::text,
  last_message_at timestamp with time zone NOT NULL DEFAULT now(),
  last_message_by text NOT NULL DEFAULT 'criador'::text,
  creator_unread boolean NOT NULL DEFAULT false,
  support_unread boolean NOT NULL DEFAULT true,
  assigned_to uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT support_tickets_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT support_tickets_category_check CHECK ((category = ANY (ARRAY['tecnico'::text, 'financeiro'::text, 'cadastro'::text, 'anuncios'::text, 'outro'::text]))),
  CONSTRAINT support_tickets_creator_email_check CHECK ((char_length(creator_email) <= 254)),
  CONSTRAINT support_tickets_creator_name_check CHECK ((char_length(creator_name) <= 120)),
  CONSTRAINT support_tickets_last_message_by_check CHECK ((last_message_by = ANY (ARRAY['criador'::text, 'suporte'::text]))),
  CONSTRAINT support_tickets_pkey PRIMARY KEY (id),
  CONSTRAINT support_tickets_protocol_key UNIQUE (protocol),
  CONSTRAINT support_tickets_status_check CHECK ((status = ANY (ARRAY['aberto'::text, 'em_atendimento'::text, 'aguardando_criador'::text, 'resolvido'::text]))),
  CONSTRAINT support_tickets_subject_check CHECK (((char_length(TRIM(BOTH FROM subject)) >= 4) AND (char_length(TRIM(BOTH FROM subject)) <= 120))),
  CONSTRAINT support_tickets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.visitas_diarias (  dia date NOT NULL,
  caminho text NOT NULL,
  total integer NOT NULL DEFAULT 0,
  CONSTRAINT visitas_diarias_pkey PRIMARY KEY (dia, caminho));

CREATE TABLE IF NOT EXISTS public.achados_anilha (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  anilha_buscada text NOT NULL,
  nome_encontrador text NOT NULL,
  telefone_encontrador text NOT NULL,
  mensagem text,
  owner_user_id uuid,
  ave_nome text,
  status text NOT NULL DEFAULT 'novo'::text,
  criado_em timestamp with time zone DEFAULT now(),
  endereco text,
  foto text,
  anuncio_perdido_id uuid,
  CONSTRAINT achados_anilha_anuncio_perdido_id_fkey FOREIGN KEY (anuncio_perdido_id) REFERENCES anuncios_aves_perdidas(id) ON DELETE SET NULL,
  CONSTRAINT achados_anilha_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id),
  CONSTRAINT achados_anilha_pkey PRIMARY KEY (id),
  CONSTRAINT achados_anilha_status_check CHECK ((status = ANY (ARRAY['novo'::text, 'contatado'::text, 'resolvido'::text]))));

CREATE TABLE IF NOT EXISTS public.ave_cuidados_registros (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ave_id uuid NOT NULL,
  tipo text NOT NULL,
  produto text NOT NULL,
  data_aplicacao date NOT NULL,
  proxima_data date,
  quantidade_informada text,
  observacao text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT ave_cuidados_owner_match CHECK ((user_id IS NOT NULL)),
  CONSTRAINT ave_cuidados_registros_ave_id_fkey FOREIGN KEY (ave_id) REFERENCES aves(id) ON DELETE CASCADE,
  CONSTRAINT ave_cuidados_registros_check CHECK (((proxima_data IS NULL) OR (proxima_data >= data_aplicacao))),
  CONSTRAINT ave_cuidados_registros_observacao_check CHECK ((char_length(observacao) <= 1000)),
  CONSTRAINT ave_cuidados_registros_pkey PRIMARY KEY (id),
  CONSTRAINT ave_cuidados_registros_produto_check CHECK (((char_length(btrim(produto)) >= 1) AND (char_length(btrim(produto)) <= 140))),
  CONSTRAINT ave_cuidados_registros_quantidade_informada_check CHECK ((char_length(quantidade_informada) <= 120)),
  CONSTRAINT ave_cuidados_registros_tipo_check CHECK ((tipo = ANY (ARRAY['medicamento'::text, 'vitamina'::text]))),
  CONSTRAINT ave_cuidados_registros_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.ave_perdida_reencontros (  anuncio_id uuid NOT NULL,
  user_id uuid NOT NULL,
  data_reencontro date NOT NULL,
  relato text NOT NULL DEFAULT ''::text,
  nota smallint,
  autoriza_publicacao boolean NOT NULL DEFAULT false,
  aprovado_publicacao boolean NOT NULL DEFAULT false,
  confirmado_em timestamp with time zone NOT NULL DEFAULT now(),
  aprovado_em timestamp with time zone,
  aprovado_por uuid,
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  origem_confirmacao text NOT NULL DEFAULT 'tutor'::text,
  observacao_confirmacao text,
  confirmado_por_master uuid,
  CONSTRAINT ave_perdida_reencontros_anuncio_id_fkey FOREIGN KEY (anuncio_id) REFERENCES anuncios_aves_perdidas(id) ON DELETE CASCADE,
  CONSTRAINT ave_perdida_reencontros_aprovado_por_fkey FOREIGN KEY (aprovado_por) REFERENCES auth.users(id),
  CONSTRAINT ave_perdida_reencontros_confirmado_por_master_fkey FOREIGN KEY (confirmado_por_master) REFERENCES auth.users(id),
  CONSTRAINT ave_perdida_reencontros_nota_check CHECK (((nota >= 1) AND (nota <= 5))),
  CONSTRAINT ave_perdida_reencontros_pkey PRIMARY KEY (anuncio_id),
  CONSTRAINT ave_perdida_reencontros_relato_check CHECK ((char_length(relato) <= 1000)),
  CONSTRAINT ave_perdida_reencontros_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT reencontros_origem_confirmacao_check CHECK ((origem_confirmacao = ANY (ARRAY['tutor'::text, 'master'::text]))));

CREATE TABLE IF NOT EXISTS public.aves_perdidas_emails_aprovacao (  anuncio_id uuid NOT NULL,
  status text NOT NULL,
  provider_id text,
  failure_reason text,
  sent_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT aves_perdidas_emails_aprovacao_anuncio_id_fkey FOREIGN KEY (anuncio_id) REFERENCES anuncios_aves_perdidas(id) ON DELETE CASCADE,
  CONSTRAINT aves_perdidas_emails_aprovacao_pkey PRIMARY KEY (anuncio_id),
  CONSTRAINT aves_perdidas_emails_aprovacao_status_check CHECK ((status = ANY (ARRAY['processing'::text, 'sent'::text, 'failed'::text, 'uncertain'::text]))));

CREATE TABLE IF NOT EXISTS public.creator_subscriptions (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active'::text,
  starts_at timestamp with time zone NOT NULL DEFAULT now(),
  ends_at timestamp with time zone,
  canceled_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT creator_subscriptions_pkey PRIMARY KEY (id),
  CONSTRAINT creator_subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES platform_plans(id) ON DELETE RESTRICT,
  CONSTRAINT creator_subscriptions_status_check CHECK ((status = ANY (ARRAY['trialing'::text, 'active'::text, 'past_due'::text, 'canceled'::text, 'expired'::text]))),
  CONSTRAINT creator_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.perfis_comerciais_publicos (  user_id uuid NOT NULL,
  data jsonb NOT NULL,
  CONSTRAINT perfis_comerciais_publicos_pkey PRIMARY KEY (user_id),
  CONSTRAINT perfis_comerciais_publicos_user_id_fkey FOREIGN KEY (user_id) REFERENCES perfil_criador(user_id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.reservas_aves (  id uuid NOT NULL DEFAULT gen_random_uuid(),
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
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reservas_aves_ave_id_fkey FOREIGN KEY (ave_id) REFERENCES aves(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_pkey PRIMARY KEY (id),
  CONSTRAINT reservas_aves_postura_id_fkey FOREIGN KEY (postura_id) REFERENCES posturas(id) ON DELETE SET NULL,
  CONSTRAINT reservas_aves_referencia_check CHECK ((((tipo = 'ave_existente'::text) AND (ave_id IS NOT NULL)) OR ((tipo = 'antecipada'::text) AND ((ave_id IS NOT NULL) OR (descricao_futura IS NOT NULL) OR (postura_id IS NOT NULL))))),
  CONSTRAINT reservas_aves_status_check CHECK ((status = ANY (ARRAY['aguardando_nascimento'::text, 'aguardando_sinal'::text, 'reservada'::text, 'concluida'::text, 'cancelada'::text]))),
  CONSTRAINT reservas_aves_tipo_check CHECK ((tipo = ANY (ARRAY['ave_existente'::text, 'antecipada'::text]))),
  CONSTRAINT reservas_aves_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT reservas_aves_valor_total_check CHECK ((valor_total >= (0)::numeric)));

CREATE TABLE IF NOT EXISTS public.solicitacoes_campanhas_aves (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  anuncio_id uuid,
  pacote text NOT NULL,
  nome_contato text NOT NULL,
  whatsapp text NOT NULL,
  email text,
  cidade text NOT NULL,
  uf text NOT NULL,
  area_alvo text NOT NULL,
  descricao_ave text NOT NULL DEFAULT ''::text,
  status text NOT NULL DEFAULT 'solicitada'::text,
  valor numeric(10,2),
  observacoes_admin text NOT NULL DEFAULT ''::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  catalog_price_cents integer,
  catalog_snapshot jsonb,
  CONSTRAINT solicitacoes_campanhas_aves_anuncio_id_fkey FOREIGN KEY (anuncio_id) REFERENCES anuncios_aves_perdidas(id) ON DELETE SET NULL,
  CONSTRAINT solicitacoes_campanhas_aves_catalog_price_cents_check CHECK ((catalog_price_cents >= 0)),
  CONSTRAINT solicitacoes_campanhas_aves_pacote_check CHECK ((pacote = ANY (ARRAY['destaque'::text, 'bairro'::text, 'cidade'::text, 'regional'::text]))),
  CONSTRAINT solicitacoes_campanhas_aves_pkey PRIMARY KEY (id),
  CONSTRAINT solicitacoes_campanhas_aves_status_check CHECK ((status = ANY (ARRAY['solicitada'::text, 'em_orcamento'::text, 'aguardando_pagamento'::text, 'paga'::text, 'em_execucao'::text, 'concluida'::text, 'cancelada'::text]))),
  CONSTRAINT solicitacoes_campanhas_aves_uf_check CHECK ((char_length(uf) = 2)),
  CONSTRAINT solicitacoes_campanhas_aves_valor_check CHECK (((valor IS NULL) OR (valor >= (0)::numeric))));

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,
  author_user_id uuid NOT NULL,
  author_type text NOT NULL,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT support_ticket_messages_author_type_check CHECK ((author_type = ANY (ARRAY['creator'::text, 'support'::text]))),
  CONSTRAINT support_ticket_messages_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT support_ticket_messages_body_check CHECK (((char_length(TRIM(BOTH FROM body)) >= 1) AND (char_length(TRIM(BOTH FROM body)) <= 5000))),
  CONSTRAINT support_ticket_messages_pkey PRIMARY KEY (id),
  CONSTRAINT support_ticket_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.campaign_order_operations (  order_id uuid NOT NULL,
  package_snapshot jsonb NOT NULL,
  contracted_cents integer NOT NULL,
  payment_confirmed_at timestamp with time zone,
  started_at timestamp with time zone,
  ended_at timestamp with time zone,
  actual_media_cents integer,
  actual_reach integer,
  impressions integer,
  recovered boolean,
  notes text NOT NULL DEFAULT ''::text,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT campaign_order_operations_actual_media_cents_check CHECK ((actual_media_cents >= 0)),
  CONSTRAINT campaign_order_operations_actual_reach_check CHECK ((actual_reach >= 0)),
  CONSTRAINT campaign_order_operations_check CHECK (((ended_at IS NULL) OR ((started_at IS NOT NULL) AND (ended_at >= started_at)))),
  CONSTRAINT campaign_order_operations_check1 CHECK (((started_at IS NULL) OR (payment_confirmed_at IS NOT NULL))),
  CONSTRAINT campaign_order_operations_check2 CHECK (((impressions IS NULL) OR (actual_reach IS NULL) OR (impressions >= actual_reach))),
  CONSTRAINT campaign_order_operations_contracted_cents_check CHECK (((contracted_cents >= 0) AND (contracted_cents <= 10000000))),
  CONSTRAINT campaign_order_operations_impressions_check CHECK ((impressions >= 0)),
  CONSTRAINT campaign_order_operations_notes_check CHECK ((char_length(notes) <= 2000)),
  CONSTRAINT campaign_order_operations_order_id_fkey FOREIGN KEY (order_id) REFERENCES solicitacoes_campanhas_aves(id),
  CONSTRAINT campaign_order_operations_pkey PRIMARY KEY (order_id));

CREATE TABLE IF NOT EXISTS public.platform_payment_records (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  subscription_id uuid,
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'BRL'::text,
  status text NOT NULL DEFAULT 'pending'::text,
  payment_method text,
  external_reference text,
  due_at timestamp with time zone,
  paid_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT platform_payment_records_amount_cents_check CHECK ((amount_cents >= 0)),
  CONSTRAINT platform_payment_records_pkey PRIMARY KEY (id),
  CONSTRAINT platform_payment_records_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'failed'::text, 'refunded'::text, 'canceled'::text]))),
  CONSTRAINT platform_payment_records_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES creator_subscriptions(id) ON DELETE SET NULL,
  CONSTRAINT platform_payment_records_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS public.reserva_pagamentos (  id uuid NOT NULL DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL,
  user_id uuid NOT NULL,
  valor numeric(12,2) NOT NULL,
  data_pagamento date NOT NULL DEFAULT CURRENT_DATE,
  forma_pagamento text,
  descricao text,
  status text NOT NULL DEFAULT 'recebido'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reserva_pagamentos_pkey PRIMARY KEY (id),
  CONSTRAINT reserva_pagamentos_reserva_id_fkey FOREIGN KEY (reserva_id) REFERENCES reservas_aves(id) ON DELETE CASCADE,
  CONSTRAINT reserva_pagamentos_status_check CHECK ((status = ANY (ARRAY['recebido'::text, 'estornado'::text]))),
  CONSTRAINT reserva_pagamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT reserva_pagamentos_valor_check CHECK ((valor > (0)::numeric)));

CREATE TABLE IF NOT EXISTS public.campaign_order_events (  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  order_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  event_type text NOT NULL,
  details jsonb NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT campaign_order_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id),
  CONSTRAINT campaign_order_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES campaign_order_operations(order_id),
  CONSTRAINT campaign_order_events_pkey PRIMARY KEY (id));

-- Índices não implícitos: criados após todas as relações.
CREATE INDEX IF NOT EXISTS achados_anilha_anuncio_idx ON public.achados_anilha USING btree (anuncio_perdido_id);
CREATE INDEX IF NOT EXISTS agenda_tarefas_por_usuario_dia ON public.agenda_tarefas USING btree (user_id, dia);
CREATE INDEX IF NOT EXISTS anuncios_ativo_idx ON public.anuncios USING btree (ativo);
CREATE INDEX IF NOT EXISTS anuncios_aves_perdidas_status_data_idx ON public.anuncios_aves_perdidas USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS anuncios_user_id_idx ON public.anuncios USING btree (user_id);
CREATE INDEX IF NOT EXISTS artigos_publicado_idx ON public.artigos USING btree (publicado, publicado_em DESC);
CREATE INDEX IF NOT EXISTS aves_user_id_idx ON public.aves USING btree (user_id);
CREATE INDEX IF NOT EXISTS campaign_order_events_order_idx ON public.campaign_order_events USING btree (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS clientes_user_id_idx ON public.clientes USING btree (user_id);
CREATE INDEX IF NOT EXISTS creator_entitlement_overrides_expiry_idx ON public.creator_entitlement_overrides USING btree (expires_at);
CREATE INDEX IF NOT EXISTS creator_entitlement_overrides_user_idx ON public.creator_entitlement_overrides USING btree (user_id);
CREATE INDEX IF NOT EXISTS creator_subscriptions_plan_idx ON public.creator_subscriptions USING btree (plan_id);
CREATE INDEX IF NOT EXISTS creator_subscriptions_user_status_idx ON public.creator_subscriptions USING btree (user_id, status, starts_at DESC);
CREATE INDEX IF NOT EXISTS despesas_user_id_idx ON public.despesas USING btree (user_id);
CREATE INDEX IF NOT EXISTS email_reengagement_delivery_recent_idx ON public.email_reengagement_delivery USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fornecedores_user_id_idx ON public.fornecedores USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_anuncios_aves_perdidas_user_id ON public.anuncios_aves_perdidas USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_ave_cuidados_user_data ON public.ave_cuidados_registros USING btree (user_id, data_aplicacao DESC);
CREATE INDEX IF NOT EXISTS idx_ave_cuidados_user_proxima ON public.ave_cuidados_registros USING btree (user_id, proxima_data) WHERE (proxima_data IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_active ON public.push_subscriptions USING btree (user_id) WHERE (revoked_at IS NULL);
CREATE INDEX IF NOT EXISTS indicacoes_user_id_idx ON public.indicacoes USING btree (user_id);
CREATE INDEX IF NOT EXISTS master_audit_log_actor_created_at_idx ON public.master_audit_log USING btree (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS master_audit_log_created_at_idx ON public.master_audit_log USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS master_notifications_active_idx ON public.master_notifications USING btree (created_at DESC) WHERE (archived_at IS NULL);
CREATE INDEX IF NOT EXISTS master_support_cases_assigned_to_idx ON public.master_support_cases USING btree (assigned_to, updated_at DESC);
CREATE INDEX IF NOT EXISTS master_support_cases_status_priority_idx ON public.master_support_cases USING btree (status, priority, updated_at DESC);
CREATE INDEX IF NOT EXISTS master_support_events_case_time_idx ON public.master_support_events USING btree (source, source_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mutacoes_user_id_idx ON public.mutacoes USING btree (user_id);
CREATE INDEX IF NOT EXISTS notificacoes_user_arquivadas_idx ON public.notificacoes USING btree (user_id, criado_em DESC) WHERE (arquivada_em IS NOT NULL);
CREATE INDEX IF NOT EXISTS notificacoes_user_criado_idx ON public.notificacoes USING btree (user_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS notificacoes_user_nao_lidas_idx ON public.notificacoes USING btree (user_id, criado_em DESC) WHERE (lida_em IS NULL);
CREATE INDEX IF NOT EXISTS perdidas_status_idx ON public.perdidas USING btree (status);
CREATE INDEX IF NOT EXISTS platform_payment_records_subscription_idx ON public.platform_payment_records USING btree (subscription_id);
CREATE INDEX IF NOT EXISTS platform_payment_records_user_created_idx ON public.platform_payment_records USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posturas_user_id_idx ON public.posturas USING btree (user_id);
CREATE INDEX IF NOT EXISTS reserva_pagamentos_reserva_idx ON public.reserva_pagamentos USING btree (reserva_id, data_pagamento);
CREATE INDEX IF NOT EXISTS reserva_pagamentos_user_id_idx ON public.reserva_pagamentos USING btree (user_id);
CREATE INDEX IF NOT EXISTS reservas_aves_ave_idx ON public.reservas_aves USING btree (ave_id);
CREATE INDEX IF NOT EXISTS reservas_aves_cliente_idx ON public.reservas_aves USING btree (cliente_id);
CREATE INDEX IF NOT EXISTS reservas_aves_postura_id_idx ON public.reservas_aves USING btree (postura_id);
CREATE INDEX IF NOT EXISTS reservas_aves_user_status_idx ON public.reservas_aves USING btree (user_id, status);
CREATE INDEX IF NOT EXISTS reunion_editorial_schedule_idx ON public.reunion_editorial_stories USING btree (publish_at DESC) WHERE (state = 'scheduled'::text);
CREATE INDEX IF NOT EXISTS solicitacoes_campanhas_aves_status_data_idx ON public.solicitacoes_campanhas_aves USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS support_ticket_messages_thread_idx ON public.support_ticket_messages USING btree (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS support_tickets_inbox_idx ON public.support_tickets USING btree (support_unread, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_user_updated_idx ON public.support_tickets USING btree (user_id, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS master_admins_um_proprietario ON public.master_admins USING btree (papel) WHERE (papel = 'owner'::text);
CREATE UNIQUE INDEX IF NOT EXISTS master_support_incoming_provider_email_uniq ON public.master_support_events USING btree (((details ->> 'provider_email_id'::text))) WHERE (event_type = 'email_received'::text);
CREATE UNIQUE INDEX IF NOT EXISTS reservas_aves_uma_reserva_ativa_por_ave_idx ON public.reservas_aves USING btree (ave_id) WHERE ((ave_id IS NOT NULL) AND (status = ANY (ARRAY['aguardando_nascimento'::text, 'aguardando_sinal'::text, 'reservada'::text])));
