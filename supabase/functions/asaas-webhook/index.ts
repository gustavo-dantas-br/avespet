import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { campaignReference, readPayment } from "../checkout/payment.ts";
import { campaignFinancialStatus, matchesWebhookToken } from "./campaignStatus.ts";
import { deliverCampaignEmails } from "../_shared/campaignEmailDelivery.ts";

const paymentId = /^pay_[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)*$/;
const campaign = /^avespet:campaign:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;
const eventId = /^[a-zA-Z0-9_&.-]{1,180}$/;
const eventType = /^PAYMENT_[A-Z_]{1,80}$/;
const fields = "order_id, customer_id, method, amount_cents, asaas_payment_id, invoice_url";

Deno.serve(async (req) => {
  const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply({ code: "method_not_allowed" }, 405);
  const expected = Deno.env.get("ASAAS_WEBHOOK_TOKEN");
  const supplied = req.headers.get("asaas-access-token");
  if (!expected || !supplied || !matchesWebhookToken(expected, supplied)) return reply({ code: "unauthorized" }, 401);

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body.id !== "string" || !eventId.test(body.id) || typeof body.event !== "string") {
      return reply({ code: "invalid_event" }, 422);
    }
    const isPayment=eventType.test(body.event);
    if (!isPayment && !/^SUBSCRIPTION_[A-Z_]{1,80}$/.test(body.event)) return reply({ ignored: true }, 200);
    if (isPayment && (typeof body.payment?.id !== "string" || !paymentId.test(body.payment.id))) return reply({ code: "invalid_event" }, 422);

    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return reply({ code: "unavailable" }, 503);
    const { environment } = getAsaasConfiguration();
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    if (!isPayment || body.payment.subscription) {
      const ref = isPayment ? body.payment.subscription : body.subscription?.id;
      if (typeof ref !== "string" || !/^sub_[a-zA-Z0-9_]{1,100}$/.test(ref)) return reply({ code: "invalid_event" },422);
      const localRef = !isPayment && typeof body.subscription.externalReference === "string" &&
        /^avespet:subscription:[a-f0-9-]{36}$/i.test(body.subscription.externalReference) ? body.subscription.externalReference : null;
      const { error } = await db.from("creator_billing_inbox").upsert({
        environment,event_id:body.id,event_type:body.event,subscription_ref:ref,
        payment_ref:isPayment?body.payment.id:null,local_ref:localRef,
      },{onConflict:"environment,event_id",ignoreDuplicates:true});
      if (error) throw error;
      return reply({received:true},200);
    }

    const notify = async (id: string) => {
      await deliverCampaignEmails(db, id).catch(() => console.error("Campaign email delivery pending"));
    };
    const processed = await db.from("campaign_payment_events").select("order_id, financial_status").match({ environment, event_id: body.id }).maybeSingle();
    if (processed.error) throw processed.error;
    if (processed.data) {
      if (processed.data.financial_status === "paid") await notify(processed.data.order_id);
      return reply({ duplicate: true }, 200);
    }

    const orderId = campaign.exec(body.payment.externalReference ?? "")?.[1];
    const query = db.from("campaign_payments").select(fields).eq("environment", environment);
    const { data: order, error } = await (orderId ? query.eq("order_id", orderId) : query.eq("asaas_payment_id", body.payment.id)).maybeSingle();
    if (error) throw error;
    if (!order) return reply({ ignored: true }, 200);
    if (order.asaas_payment_id && order.asaas_payment_id !== body.payment.id) return reply({ code: "payment_mismatch" }, 409);

    let current;
    try {
      const remote = await asaasRequest<{ id?: string; status?: string; deleted?: boolean }>(`/payments/${body.payment.id}`);
      if (remote.id !== body.payment.id) return reply({ code: "payment_mismatch" }, 409);
      const payment = readPayment(remote, { customerId: order.customer_id, paymentMethod: order.method,
        totalCents: order.amount_cents }, campaignReference(order.order_id));
      current = { payment, status: campaignFinancialStatus(remote, body.event) };
    } catch (error) {
      if (!(error instanceof AsaasApiError && error.status === 404 && body.event === "PAYMENT_DELETED" &&
        order.asaas_payment_id === body.payment.id && order.invoice_url)) throw error;
      current = { payment: { id: order.asaas_payment_id, invoiceUrl: order.invoice_url }, status: "canceled" };
    }
    if (!current.status) return reply({ ignored: true }, 200);

    const applied = await db.rpc("apply_campaign_payment_event", { p_order: order.order_id, p_environment: environment,
      p_event_id: body.id, p_event_type: body.event, p_provider_id: current.payment.id,
      p_invoice_url: current.payment.invoiceUrl, p_status: current.status });
    if (applied.error) throw applied.error;
    if (current.status === "paid") await notify(order.order_id);
    return reply({ processed: true }, 200);
  } catch (error) {
    console.error("Asaas webhook failed", { code: error && typeof error === "object" && "code" in error ? error.code : "internal" });
    return reply({ code: "retry" }, 503);
  }
});
