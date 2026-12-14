begin;

alter table public.platform_plans
  add column benefits text[] not null default '{}'::text[],
  add constraint platform_plans_benefits_limit
    check (cardinality(benefits) <= 12 and array_position(benefits, null) is null);

create or replace function public.creator_plan_snapshot(plan public.platform_plans) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',plan.id,'code',plan.code,'name',plan.name,'price_cents',plan.price_cents,
    'max_birds',plan.max_birds,'features',plan.features,'benefits',plan.benefits,'version',plan.updated_at);
$$;

commit;
