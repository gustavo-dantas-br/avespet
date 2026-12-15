import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliverCampaignEmails } from "../_shared/campaignEmailDelivery.ts";
import { matchesWebhookToken } from "../asaas-webhook/campaignStatus.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({}, { status: 405 });
  const expected = Deno.env.get("CAMPAIGN_LIFECYCLE_TOKEN");
  const token = request.headers.get("x-avespet-scheduler");
  if (!expected || !token || !matchesWebhookToken(expected, token)) return Response.json({}, { status: 401 });

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return Response.json({}, { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: closed, error: closeError } = await db.rpc("close_due_campaigns");
  if (closeError) {
    console.error("Could not close due campaigns", closeError.code);
    return Response.json({}, { status: 503 });
  }
  const { data: pending, error: queueError } = await db.rpc("campaign_emails_to_deliver");
  if (queueError) {
    console.error("Could not load pending campaign emails", queueError.code);
    return Response.json({}, { status: 503 });
  }
  for (const order of pending) {
    await deliverCampaignEmails(db, order.order_id).catch(() => console.error("Campaign email delivery pending"));
  }
  return Response.json({ closed, pending: pending.length });
});
