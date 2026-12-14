import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ci = process.argv.includes("--ci");
const migrations = [
  "202611130001_platform_plans_subscriptions",
  "202611130002_creator_entitlement_overrides",
  "20261213200000_creator_billing",
  "20261213200100_creator_billing_access",
  "20261213200200_creator_entitlement_cycle",
  "20261213200300_creator_plan_benefits",
  "20261213200400_creator_billing_reliability",
];
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const setup = ci ? [read("./fixtures/creator-billing-db.sql"), ...migrations.map(
  (migration) => read(`../supabase/migrations/${migration}.sql`),
)] : [];
const input = [...setup, read("./creator-billing.test.sql")].join("\n");
const args = ["-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"];
const result = ci
  ? spawnSync("psql", args, { input, stdio:["pipe","inherit","inherit"] })
  : spawnSync("docker", ["exec","-i","supabase_db_avespet-local","psql",...args], { input, stdio:["pipe","inherit","inherit"] });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
