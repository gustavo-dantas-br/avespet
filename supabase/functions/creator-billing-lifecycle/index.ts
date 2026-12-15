import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { matchesWebhookToken } from "../asaas-webhook/campaignStatus.ts";
import { runCreatorBilling } from "../_shared/creatorBillingWorker.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({}, { status: 405 });
  const expected = Deno.env.get("CREATOR_BILLING_LIFECYCLE_TOKEN");
  const supplied = request.headers.get("x-avespet-scheduler");
  if (!expected || !supplied || !matchesWebhookToken(expected, supplied)) return Response.json({}, { status: 401 });

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return Response.json({}, { status: 503 });
  try {
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await runCreatorBilling(db);
    return Response.json(result, {status:result.failures ? 503 : 200});
  } catch {
    console.error("Creator billing lifecycle configuration unavailable");
    return Response.json({}, { status: 503 });
  }
});
