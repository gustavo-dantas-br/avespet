import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// Run the actual Deno entrypoint with its database client replaced. No live
// credentials, database access or Asaas requests are needed for HTTP contracts.
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../supabase/functions/asaas-customer/index.ts", import.meta.url))],
  bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent",
  plugins: [{ name: "http-test-runtime", setup(build) {
    build.onResolve({ filter: /^(?:jsr:|npm:)/ }, ({ path }) => ({ path, namespace: "http-test-runtime" }));
    build.onLoad({ filter: /.*/, namespace: "http-test-runtime" }, ({ path }) => ({
      contents: path.startsWith("jsr:") ? "" : "export const createClient = (...args) => __createClient(...args);", loader: "js",
    }));
  } }],
});
const source = bundle.outputFiles[0].text;
const endpoint = "https://example.supabase.co/functions/v1/asaas-customer";
const origins = ["https://www.avespet.com.br", "https://avespet.com.br"];

function handler({ configured = false, authenticated = false } = {}) {
  let handle;
  let clientCalls = 0;
  const env = configured ? { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "test-public",
    SUPABASE_SERVICE_ROLE_KEY: "test-service", ASAAS_ENV: "production", ASAAS_API_KEY: "test-provider" } : {};
  new Function("Deno", "__createClient", source)({ serve(fn) { handle = fn; }, env: { get: (name) => env[name] } }, () => {
    clientCalls++;
    return { auth: { getUser: async () => ({ data: { user: authenticated ? { id: "test-user" } : null }, error: null }) } };
  });
  return { request: (method, origin, extras = {}) => handle(new Request(endpoint, { method,
    headers: { ...(origin && { Origin: origin }), ...extras.headers }, ...(extras.body && { body: extras.body }) })),
    clientCalls: () => clientCalls };
}

test("preflight do cadastro aceita ambos os domínios sem acessar autenticação ou provedor", async () => {
  const runtime = handler();
  for (const origin of origins) {
    const response = await runtime.request("OPTIONS", origin, { headers: {
      "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,apikey,content-type,x-client-info",
    } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    const allowed = response.headers.get("Access-Control-Allow-Headers").toLowerCase().split(/,\s*/);
    for (const header of ["authorization", "apikey", "content-type", "x-client-info"]) assert.ok(allowed.includes(header));
    for (const method of ["GET", "POST", "OPTIONS"]) assert.ok(response.headers.get("Access-Control-Allow-Methods").includes(method));
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(runtime.clientCalls(), 0);
});

test("erros de sessão continuam legíveis pelo navegador e protegidos contra cache", async () => {
  const response = await handler().request("POST", origins[0]);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, "unauthorized");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origins[0]);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.ok(response.headers.get("Vary").includes("Origin"));
});

test("origem alheia não recebe acesso ao cadastro", async () => {
  const runtime = handler();
  for (const method of ["OPTIONS", "POST"]) {
    const response = await runtime.request(method, "https://untrusted.example");
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal(runtime.clientCalls(), 0);
});

test("requisição sem Origin preserva a exigência de sessão para clientes internos e proxy local", async () => {
  const response = await handler().request("GET");
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});

test("método inválido e backend indisponível também devolvem CORS", async () => {
  const runtime = handler();
  const unsupported = await runtime.request("PUT", origins[0]);
  assert.equal(unsupported.status, 405);
  assert.equal(unsupported.headers.get("Access-Control-Allow-Origin"), origins[0]);
  const missing = await runtime.request("GET", origins[0], { headers: { Authorization: "Bearer test-session" } });
  assert.equal(missing.status, 503);
  assert.equal((await missing.json()).code, "not_configured");
  assert.equal(missing.headers.get("Access-Control-Allow-Origin"), origins[0]);
});

test("validação dos dados autenticados retorna os campos de erro com CORS", async () => {
  const response = await handler({ configured: true, authenticated: true }).request("POST", origins[0], {
    headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" }, body: "{}",
  });
  assert.equal(response.status, 422);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origins[0]);
  const data = await response.json();
  assert.equal(data.code, "invalid_input");
  assert.ok(data.fields.cpfCnpj);
});
