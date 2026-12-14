import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";

const runtime = new URL("../.avespet-local/", import.meta.url);
const api = "http://127.0.0.1:54321";
const sandbox = "https://api-sandbox.asaas.com/v3";
const { ASAAS_API_KEY: sandboxKey } = parseEnv(readFileSync(new URL("supabase/functions/.env", runtime), "utf8"));
assert.ok(sandboxKey, "Configure a chave Sandbox na pasta do Supabase local.");

const localStatus = JSON.parse(execFileSync(process.execPath, [process.env.npm_execpath, "exec", "--yes",
  "--package", "supabase@3.5.0", "--", "supabase", "status", "-o", "json"],
{ cwd: runtime, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
assert.ok([api, "http://localhost:54321"].includes(localStatus.API_URL), "Este teste exige o Supabase local.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(api, localStatus.SERVICE_ROLE_KEY, options);
const auth = createClient(api, localStatus.ANON_KEY, options);
const users = [];

function digits(prefix, weightSets) {
  return weightSets.reduce((value, weights) => {
    const remainder = weights.reduce((sum, weight, i) => sum + (value.charCodeAt(i) - 48) * weight, 0) % 11;
    return value + (remainder < 2 ? 0 : 11 - remainder);
  }, prefix);
}

const cpf = () => digits(String(randomInt(100_000_000, 1_000_000_000)), [
  [10, 9, 8, 7, 6, 5, 4, 3, 2], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2],
]);
const cnpjWeights = [
  [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
];
const numericCnpj = () => digits(`${randomInt(10_000_000, 100_000_000)}0001`, cnpjWeights);
const alphaCnpj = () => digits(`12ABC${String(randomInt(0, 1000)).padStart(3, "0")}01DE`, cnpjWeights);

async function temporaryUser() {
  const suffix = randomBytes(12).toString("hex");
  const email = `avespet-sandbox-${suffix}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Falha ao criar conta local (${error.status ?? "sem status"}).`);
  const user = { id: data.user.id, email, reference: `avespet:sandbox:${data.user.id}` };
  users.push(user);
  const signIn = await auth.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(`Falha no login local (${signIn.error.status ?? "sem status"}).`);
  return { ...user, token: signIn.data.session.access_token };
}

async function invoke(token, body) {
  const response = await fetch(`${api}/functions/v1/asaas-customer`, {
    method: body ? "POST" : "GET",
    headers: { apikey: localStatus.ANON_KEY, ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(40_000),
  });
  const data = await response.json().catch(() => ({ code: "unexpected_local_response" }));
  return { status: response.status, data };
}

async function provider(path, method = "GET") {
  const response = await fetch(`${sandbox}${path}`, {
    method, headers: { access_token: sandboxKey, "User-Agent": "AvesPet/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  assert.ok(response.ok, `O Asaas Sandbox recusou uma chamada de verificação (${response.status}).`);
  return response.json();
}

function byReference(reference) {
  return provider(`/customers?${new URLSearchParams({ externalReference: reference })}`);
}

const outcome = ({ status, data }) => [status, data.code ?? data.status];
let alphaRejection;
try {
  const first = await temporaryUser();
  const second = await temporaryUser();
  const empty = await invoke(first.token);
  assert.deepEqual([empty.status, empty.data.environment, empty.data.status], [200, "sandbox", "not_linked"]);
  assert.equal((await invoke()).status, 401);
  const payer = { name: "AvesPet Sandbox Teste", cpfCnpj: cpf(), email: first.email, mobilePhone: "11987654321" };
  assert.deepEqual(outcome(await invoke(first.token, { ...payer, cpfCnpj: "11111111111" })), [422, "invalid_input"]);

  const results = await Promise.all([invoke(first.token, payer), invoke(first.token, payer)]);
  const created = results.find((result) => result.status === 201);
  assert.ok(created, `A criação deveria retornar 201. Resultados ${JSON.stringify(results.map(outcome))}`);
  const competing = results.find((result) => result !== created);
  const id = created.data.customerId;
  if (competing.status === 200) assert.equal(competing.data.customerId, id);
  else assert.deepEqual(outcome(competing), [409, "sync_in_progress"]);
  const linked = await invoke(first.token);
  assert.deepEqual([linked.status, linked.data.status, linked.data.customerId], [200, "linked", id]);
  assert.deepEqual(outcome(await invoke(second.token)), [200, "not_linked"]);
  assert.deepEqual(outcome(await invoke(second.token, { ...payer, email: second.email })), [409, "customer_conflict"]);
  assert.deepEqual(outcome(await invoke(first.token, { ...payer, cpfCnpj: cpf() })), [409, "document_locked"]);

  const denied = await fetch(`${api}/rest/v1/asaas_customers?select=asaas_customer_id`, {
    headers: { apikey: localStatus.ANON_KEY, Authorization: `Bearer ${second.token}` },
  });
  assert.equal(denied.status, 403);

  const edited = { ...payer, name: "AvesPet Sandbox Atualizado", email: `novo-${first.email}`,
    phone: "1134567890", mobilePhone: "11987654322" };
  const updated = await invoke(first.token, edited);
  assert.deepEqual([updated.status, updated.data.status, updated.data.customerId], [200, "updated", id]);
  assert.equal((await invoke(first.token, edited)).data.customerId, id);
  const matches = await byReference(first.reference);
  assert.equal(matches.totalCount, 1);
  const saved = await provider(`/customers/${id}`);
  assert.deepEqual([saved.id, saved.name, saved.email, saved.phone, saved.mobilePhone],
    [id, edited.name, edited.email, edited.phone, edited.mobilePhone]);
  console.log("Sandbox: criação, concorrência, conflito, isolamento, atualização e reuso passaram.");

  const companyDocument = numericCnpj();
  const company = await invoke(second.token, { ...payer, cpfCnpj: companyDocument, email: second.email });
  assert.deepEqual(outcome(company), [201, "created"]);
  assert.equal((await provider(`/customers/${company.data.customerId}`)).cpfCnpj, companyDocument);
  console.log("Sandbox: criação por CNPJ numérico passou.");

  const third = await temporaryUser();
  const alphaDocument = alphaCnpj();
  const alpha = await invoke(third.token, { ...payer, cpfCnpj: alphaDocument, email: third.email });
  if (alpha.status !== 201) alphaRejection = `CNPJ alfanumérico no Sandbox: ${outcome(alpha).join(" ")}.`;
  else {
    assert.equal((await invoke(third.token)).data.customerId, alpha.data.customerId);
    assert.equal((await provider(`/customers/${alpha.data.customerId}`)).cpfCnpj, alphaDocument);
    console.log("Sandbox: criação e vínculo por CNPJ alfanumérico passaram.");
  }
} finally {
  let cleanupFailed = false;
  for (const user of users) {
    try {
      const { data } = await byReference(user.reference);
      for (const customer of data) {
        if (customer.externalReference === user.reference && /^cus_[a-zA-Z0-9]+$/.test(customer.id)) {
          const removed = await provider(`/customers/${customer.id}`, "DELETE");
          assert.equal(removed.deleted, true);
        }
      }
    } catch {
      cleanupFailed = true;
    }
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) cleanupFailed = true;
  }
  if (cleanupFailed) {
    console.error("A limpeza dos registros fictícios não foi confirmada.");
    process.exitCode = 1;
  }
}

if (alphaRejection) throw new Error(alphaRejection);
