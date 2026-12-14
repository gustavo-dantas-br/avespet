update public.creator_billing_settings set environment='sandbox',enrollment_enabled=true where id and environment='production';

update public.platform_plans set price_cents=1990, max_birds=25, is_active=true,
  description='Plano de teste para homologar a assinatura mensal.',
  features=(select features from public.platform_plans where code='free') ||
    '{"reproduction_management":true,"financial_management":true}'::jsonb
where code='essencial' and price_cents=0;

update public.platform_plans set price_cents=3990, max_birds=100, is_active=true,
  description='Plano de teste para homologar a troca de assinatura.',
  features=(select features from public.platform_plans where code='free') ||
    '{"reproduction_management":true,"financial_management":true,"after_sales":true,"advanced_genetics":true}'::jsonb
where code='profissional' and price_cents=0;
