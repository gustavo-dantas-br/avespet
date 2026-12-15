import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";

const runtime = new URL("../.avespet-local/", import.meta.url);
const api = "http://127.0.0.1:54321";
const sandbox = "https://api-sandbox.asaas.com/v3";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const paid = ["CONFIRMED", "RECEIVED"];

async function run(orderId) {
  if (!orderId || !uuid.test(orderId)) throw new Error("Informe o número do pedido exibido em Minhas campanhas.");

  const env = parseEnv(readFileSync(new URL("supabase/functions/.env", runtime), "utf8"));
  if (!env.ASAAS_API_KEY || !env.ASAAS_WEBHOOK_TOKEN) {
    throw new Error("Inicie o Supabase local com a chave do Asaas Sandbox configurada.");
  }
  const status = JSON.parse(execFileSync(process.execPath, [process.env.npm_execpath, "exec", "--yes",
    "--package", "supabase@3.5.0", "--", "supabase", "status", "-o", "json"],
  { cwd: runtime, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  if (![api, "http://localhost:54321"].includes(status.API_URL)) throw new Error("O Supabase local não está disponível.");
  const db = createClient(api, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const payment = await db.from("campaign_payments").select("asaas_payment_id, method").match({
    order_id: orderId, environment: "sandbox", issuance: "issued",
  }).maybeSingle();
  const id = payment.data?.asaas_payment_id;
  if (payment.error || !id || !/^pay_[A-Za-z0-9_]+$/.test(id)) {
    throw new Error("Gere primeiro a cobrança de teste em Minhas campanhas.");
  }

  async function request(path, method = "GET") {
    const response = await fetch(`${sandbox}${path}`, { method, signal: AbortSignal.timeout(15000),
      headers: { access_token: env.ASAAS_API_KEY, "User-Agent": "AvesPet/1.0" } });
    if (!response.ok) throw new Error(`O Asaas Sandbox respondeu HTTP ${response.status}.`);
    return response.json();
  }

  const original = await request(`/payments/${id}`);
  const reference = `avespet:campaign:${orderId.toLowerCase()}`;
  if (original.externalReference !== reference || original.billingType !== payment.data.method) {
    throw new Error("A cobrança não corresponde ao pedido local.");
  }
  const verified = paid.includes(original.status) ? original : await request(`/sandbox/payment/${id}/confirm`, "POST");
  if (!paid.includes(verified.status)) throw new Error("O Sandbox ainda não confirmou a cobrança.");

  const result = await fetch(`${api}/functions/v1/asaas-webhook`, {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", "asaas-access-token": env.ASAAS_WEBHOOK_TOKEN },
    body: JSON.stringify({ id: `evt_local_${randomUUID()}`, event: `PAYMENT_${verified.status}`,
      payment: { id, externalReference: reference } }),
  });
  if (!result.ok) throw new Error(`O webhook local respondeu HTTP ${result.status}.`);
  const updated = await db.from("campaign_payments").select("financial_status").eq("order_id", orderId).single();
  if (updated.error || updated.data?.financial_status !== "paid") throw new Error("O webhook não confirmou o pagamento local.");
  console.log("Pagamento Sandbox confirmado. Atualize Minhas campanhas para conferir a situação do pedido.");
}

run(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
