select cron.schedule('avespet-creator-billing-lifecycle','* * * * *',$job$
  select net.http_post(url := config.url, headers := jsonb_build_object('Content-Type','application/json',
    'x-avespet-scheduler',config.token), body := '{}'::jsonb, timeout_milliseconds := 55000)
  from (
    select max(decrypted_secret) filter (where name = 'creator_billing_lifecycle_url') as url,
      max(decrypted_secret) filter (where name = 'creator_billing_lifecycle_token') as token
    from vault.decrypted_secrets where name in ('creator_billing_lifecycle_url','creator_billing_lifecycle_token')
  ) config where config.url is not null and config.token is not null;
$job$);
