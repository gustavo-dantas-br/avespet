import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = join(root, ".avespet-local");
const supabase = join(runtime, "supabase");
const localFiles = join(root, "supabase", "local");
const snapshot = "8374e490a7bbf2fe4c86d3e5ae05ad7b71b339f6";
const api = "http://127.0.0.1:54321";
const cliVersion = "3.5.0";

// O CLI recebe apenas a configuração local. O Vite não herda VITE_* do terminal.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/^(VITE_|SUPABASE_|ASAAS_|NODE_ENV$)/i.test(name),
));
env.SUPABASE_TELEMETRY_DISABLED = "true";

function gitShow(path) {
  try {
    return execFileSync("git", ["show", `${snapshot}:supabase/dev/${path}`], { cwd: root });
  } catch {
    throw new Error("Esquema local indisponível no Git. Rode git fetch origin dev-redesign-avespet e tente novamente.");
  }
}

function prepare() {
  const migrations = join(supabase, "migrations");
  mkdirSync(migrations, { recursive: true });
  cpSync(join(localFiles, "config.toml"), join(supabase, "config.toml"));
  cpSync(join(localFiles, "seed.sql"), join(supabase, "seed.sql"));
  cpSync(join(localFiles, "campaign-fixtures.sql"), join(supabase, "campaign-fixtures.sql"));
  writeFileSync(join(migrations, "20261101000001_schema.sql"), gitShow("01_schema_base.sql"));
  writeFileSync(join(migrations, "20261101000002_policies.sql"), gitShow("03_security_rls.sql"));
  cpSync(join(localFiles, "app.sql"), join(migrations, "20261101000003_app.sql"));
  cpSync(join(root, "supabase", "migrations", "20261118_master_dashboard_single_query.sql"),
    join(migrations, "20261101000004_master_dashboard.sql"));
  cpSync(join(root, "supabase", "migrations", "20261128194500_reserva_selecionar_ave_conclusao.sql"),
    join(migrations, "20261101000005_reservas.sql"));
  cpSync(join(root, "supabase", "migrations", "20261117_aves_perdidas_detalhes_publicos.sql"),
    join(migrations, "20261101000006_aves_perdidas.sql"));
  cpSync(join(root, "supabase", "schema_storage_fotos_aves.sql"),
    join(migrations, "20261101000007_storage.sql"));
  cpSync(join(root, "supabase", "migrations", "20261208220000_asaas_customers.sql"),
    join(migrations, "20261101000008_asaas_customers.sql"));
  cpSync(join(root, "supabase", "migrations", "20261209223000_checkout_orders.sql"),
    join(migrations, "20261101000009_checkout_orders.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210000_campaign_payments.sql"),
    join(migrations, "20261101000010_campaign_payments.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210100_campaign_quote_flow.sql"),
    join(migrations, "20261101000011_campaign_quote_flow.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210200_campaign_emails.sql"),
    join(migrations, "20261101000012_campaign_emails.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210300_campaign_direct_purchase.sql"),
    join(migrations, "20261101000013_campaign_direct_purchase.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210400_campaign_lifecycle.sql"),
    join(migrations, "20261101000014_campaign_lifecycle.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210500_campaign_review_guards.sql"),
    join(migrations, "20261101000015_campaign_review_guards.sql"));
  cpSync(join(root, "supabase", "migrations", "20261210210600_campaign_inline_checkout.sql"),
    join(migrations, "20261101000016_campaign_inline_checkout.sql"));
  for (const [version, migration] of [
    ["17","202611130001_platform_plans_subscriptions.sql"],
    ["18","202611130002_creator_entitlement_overrides.sql"],
    ["19","20261213200000_creator_billing.sql"],
    ["20","20261213200100_creator_billing_access.sql"],
    ["22","20261213200200_creator_entitlement_cycle.sql"],
    ["23","20261213200300_creator_plan_benefits.sql"],
    ["24","20261213200400_creator_billing_reliability.sql"],
    ["25","20261213200500_creator_billing_schedule.sql"],
    ["26","20261213200600_campaign_checkout_reach_snapshot.sql"],
  ]) {
    cpSync(join(root,"supabase","migrations",migration),join(migrations,`202611010000${version}_${migration.slice(migration.indexOf("_")+1)}`));
  }
  cpSync(join(localFiles,"subscription-fixtures.sql"),join(migrations,"20261101000021_subscription_fixtures.sql"));

  // Funções disponíveis no dev. A checagem do Asaas usa o Sandbox definido no config local.
  for (const name of [
    "_shared", "master-asaas-connection", "asaas-customer", "checkout",
    "campaign-checkout", "campaign-lifecycle", "asaas-webhook", "master-manage-billing", "creator-billing",
    "creator-billing-lifecycle", "master-manage-entitlements",
    "master-check-access", "master-manage-creator", "master-list-creators", "master-creator-details",
    "master-update-creator-profile", "master-dashboard-summary", "master-list-birds", "master-lost-birds",
    "notify-approved-lost-bird",
  ]) {
    cpSync(join(root, "supabase", "functions", name), join(supabase, "functions", name), { recursive: true });
  }

  const secrets = join(supabase, "functions", ".env");
  const existing = existsSync(secrets) ? readFileSync(secrets, "utf8") : "";
  if (!/^\s*(?:export\s+)?ASAAS_WEBHOOK_TOKEN\s*=/m.test(existing)) {
    appendFileSync(secrets, `\nASAAS_WEBHOOK_TOKEN=${randomBytes(32).toString("hex")}\n`);
  }
  const tokens = {};
  for (const name of ["CAMPAIGN_LIFECYCLE_TOKEN","CREATOR_BILLING_LIFECYCLE_TOKEN"]) {
    const configured = existing.match(new RegExp(`^\\s*${name}\\s*=([^\\r\\n]*)`, "m"));
    if (configured && !/^[a-f0-9]{64}$/.test(configured[1].trim())) throw new Error(`Token local inválido (${name}).`);
    tokens[name] = configured?.[1].trim() || randomBytes(32).toString("hex");
    if (!configured) appendFileSync(secrets, `\n${name}=${tokens[name]}\n`);
  }
  return tokens;
}

function configureSchedules(tokens) {
  const sql = `do $config$
  declare entry record; current_id uuid;
  begin
    for entry in select * from (values
      ('campaign_lifecycle_url','http://supabase_kong_avespet-local:8000/functions/v1/campaign-lifecycle'),
      ('campaign_lifecycle_token','${tokens.CAMPAIGN_LIFECYCLE_TOKEN}'),
      ('creator_billing_lifecycle_url','http://supabase_kong_avespet-local:8000/functions/v1/creator-billing-lifecycle'),
      ('creator_billing_lifecycle_token','${tokens.CREATOR_BILLING_LIFECYCLE_TOKEN}')) as config(name, value)
    loop
      select id into current_id from vault.secrets where name = entry.name;
      if found then perform vault.update_secret(current_id, entry.value);
      else perform vault.create_secret(entry.value, entry.name);
      end if;
    end loop;
  end $config$;
  insert into public.creator_billing_pilot(user_id)
    select id from auth.users where email='criador@example.test'
    on conflict (user_id) do nothing;`;
  const result = spawnSync("docker", ["exec", "-i", "supabase_db_avespet-local", "psql", "-X",
    "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], { input: sql, stdio: ["pipe", "ignore", "pipe"] });
  if (result.error || result.status !== 0) throw new Error("Não foi possível configurar os agendamentos locais.");
}

function cli(args, capture = false) {
  const npm = [process.env.npm_execpath, "exec", "--yes", "--package", `supabase@${cliVersion}`, "--", "supabase"];
  const result = spawnSync(process.execPath, [...npm, ...args, "--workdir", runtime], {
    cwd: runtime,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    let detail = "";
    try {
      detail = JSON.parse(result.stdout).error?.message ?? "";
    } catch {
      // A saída em texto pode conter chaves locais. Mostre apenas o erro estruturado.
    }
    throw new Error(`O comando Supabase ${args.join(" ")} falhou. ${detail}`);
  }
  if (capture) return result.stdout;
}

try {
  if (process.argv[2] === "stop") {
    cli(["stop"]);
  } else {
    console.log("Preparando o Supabase local. A primeira execução baixa as imagens do Docker.");
    const tokens = prepare();
    cli(["start"]);
    cli(["migration", "up", "--local"]);
    configureSchedules(tokens);
    const status = JSON.parse(cli(["status", "-o", "json"], true));
    if (![api, api.replace("127.0.0.1", "localhost")].includes(status.API_URL) || !status.ANON_KEY) {
      throw new Error("O Supabase não retornou a URL e a chave pública do ambiente local esperado.");
    }

    const result = spawnSync(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"),
      "--config", join(localFiles, "vite.config.js")], {
      cwd: root,
      env: { ...env, VITE_SUPABASE_ANON_KEY: status.ANON_KEY },
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
