import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  AsaasApiError,
  asaasRequest,
  getAsaasConfiguration,
  type AsaasEnvironment,
} from "../_shared/asaasClient.ts";

const allowedOrigins = new Set([
  "https://avespet.com.br",
  "https://www.avespet.com.br",
  "https://avespet-git-feature-master-admin-panel-gustavo-dantas.vercel.app",
]);

function allowedOrigin(origin: string | null) {
  if (!origin || allowedOrigins.has(origin)) return true;
  try {
    const host = new URL(origin).hostname;
    return host.startsWith("avespet-") && host.endsWith("-gustavo-dantas.vercel.app");
  } catch {
    return false;
  }
}

function cors(origin: string | null) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && allowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function respond(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });
}

function requestId() {
  return crypto.randomUUID();
}

function safeLog(event: string, details: Record<string, unknown>) {
  console.info(JSON.stringify({ event, ...details }));
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin(origin)) return respond({ error: "Origem não autorizada." }, 403, null);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return respond({ error: "Método não permitido." }, 405, origin);

  const bearer = req.headers.get("Authorization") || "";
  const token = bearer.replace(/^Bearer\s+/i, "");
  if (!token || token === bearer) return respond({ error: "Sessão não autorizada." }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return respond({ error: "Serviço temporariamente indisponível." }, 503, origin);
  }

  const auth = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Sessão não autorizada." }, 401, origin);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: master, error: masterError } = await admin
    .from("master_admins")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (masterError) {
    console.error("Asaas Master authorization lookup failed", { code: masterError.code });
    return respond({ error: "Não foi possível confirmar a permissão Master." }, 503, origin);
  }
  if (!master) return respond({ error: "Acesso exclusivo ao Master." }, 403, origin);

  const id = requestId();
  let environment: AsaasEnvironment | null = null;
  try {
    environment = getAsaasConfiguration().environment;
  } catch (error) {
    const elapsedMs = 0;
    safeLog("asaas_connection_check", {
      request_id: id,
      outcome: "not_configured",
      environment: null,
      http_status: null,
      duration_ms: elapsedMs,
    });
    return respond({
      success: false,
      environment: null,
      category: error instanceof AsaasApiError ? error.category : "not_configured",
      request_id: id,
      checked_at: new Date().toISOString(),
      duration_ms: elapsedMs,
    }, 200, origin);
  }

  const startedAt = Date.now();
  try {
    // Read-only diagnostic. It never creates or changes Asaas resources.
    await asaasRequest<Record<string, unknown>>("/myAccount/status/");
    const durationMs = Date.now() - startedAt;
    safeLog("asaas_connection_check", {
      request_id: id,
      outcome: "connected",
      environment,
      http_status: 200,
      duration_ms: durationMs,
    });
    return respond({
      success: true,
      environment,
      category: "connected",
      request_id: id,
      checked_at: new Date().toISOString(),
      duration_ms: durationMs,
    }, 200, origin);
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const apiError = error instanceof AsaasApiError ? error : new AsaasApiError("unavailable");
    safeLog("asaas_connection_check", {
      request_id: id,
      outcome: apiError.category,
      environment,
      http_status: apiError.status,
      duration_ms: durationMs,
    });
    return respond({
      success: false,
      environment,
      category: apiError.category,
      request_id: id,
      checked_at: new Date().toISOString(),
      duration_ms: durationMs,
    }, 200, origin);
  }
});
