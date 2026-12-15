import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { campaignEmailTemplate, type CampaignEmailKind } from "./campaignEmailTemplates.ts";

type Result = { status: "sent" | "failed" | "uncertain" | "preview"; error_code?: string; provider_id?: string; sent_at?: string };
const kinds: CampaignEmailKind[] = ["payment_confirmed", "publications_approved", "campaign_ended"];
const inbox = "suporte@avespet.com.br";

export async function deliverCampaignEmails(db: SupabaseClient, orderId: string) {
  const preview = Deno.env.get("CAMPAIGN_EMAIL_MODE") === "preview";
  const key = Deno.env.get("RESEND_API_KEY");
  if (!preview && !key) return "not_configured";

  for (const kind of kinds) {
    const attemptId = crypto.randomUUID();
    const { data: row, error } = await db.rpc("claim_campaign_email", { p_order: orderId, p_kind: kind, p_attempt: attemptId }).maybeSingle();
    if (error) throw error;
    if (!row) continue;

    const email = row as Parameters<typeof campaignEmailTemplate>[0] & { recipient: string };
    const result = preview ? { status: "preview" as const } : await send(email, key!);
    const updated = await db.from("campaign_emails").update({ ...result, attempt_id: null })
      .match({ order_id: orderId, kind, attempt_id: attemptId });
    if (updated.error) throw updated.error;
  }
  return "processed";
}

async function send(email: Parameters<typeof campaignEmailTemplate>[0] & { recipient: string }, key: string): Promise<Result> {
  try {
    const remote = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json",
        "Idempotency-Key": `avespet-campaign-${email.kind}-${email.order_id}` },
      body: JSON.stringify({ from: `AvesPet <${inbox}>`, reply_to: inbox, to: [email.recipient], ...campaignEmailTemplate(email) }),
      signal: AbortSignal.timeout(6000),
    });
    if (!remote.ok) {
      const status = remote.status === 409 || remote.status >= 500 ? "uncertain" : "failed";
      return { status, error_code: `provider_${remote.status}` };
    }
    const result = await remote.json().catch(() => null);
    if (typeof result?.id !== "string" || !result.id) return { status: "uncertain", error_code: "missing_provider_id" };
    return { status: "sent", provider_id: result.id, sent_at: new Date().toISOString() };
  } catch {
    return { status: "uncertain", error_code: "network_error" };
  }
}
