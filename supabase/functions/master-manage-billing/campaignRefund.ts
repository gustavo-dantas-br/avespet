import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { campaignFinancialStatus } from "../asaas-webhook/campaignStatus.ts";
import { campaignReference, readPayment } from "../checkout/payment.ts";

type RemoteRefund = { status?: string };

function refundLink(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      (url.hostname === "asaas.com" || url.hostname.endsWith(".asaas.com")) ? url.href : null;
  } catch {
    return null;
  }
}

export async function refundCampaign(db: SupabaseClient, actor: string, orderId: string) {
  const { environment } = getAsaasConfiguration();
  const { data: charge, error } = await db.rpc("begin_campaign_refund", {
    p_actor: actor, p_order: orderId, p_environment: environment,
  });
  if (error) throw error;
  if (!charge) return { error: "O pedido não está disponível para estorno.", status: 409 };

  const path = `/payments/${encodeURIComponent(charge.asaas_payment_id)}`;
  async function verifyAndApply() {
    const remote = await asaasRequest<{ id?: string; status?: string; deleted?: boolean; refunds?: RemoteRefund[] }>(path);
    const matched = readPayment(remote, { customerId: charge.customer_id, paymentMethod: charge.method,
      totalCents: charge.amount_cents }, campaignReference(orderId));
    if (matched.id !== charge.asaas_payment_id) throw new Error("refund_payment_mismatch");
    const status = campaignFinancialStatus(remote, "PAYMENT_REFUND_STATUS");
    if (status === "refunded" || status === "disputed") {
      const { error } = await db.rpc("apply_campaign_payment_event", {
        p_order: orderId, p_environment: environment, p_event_id: `refund-${crypto.randomUUID()}`,
        p_event_type: "PAYMENT_REFUND_STATUS", p_provider_id: matched.id, p_invoice_url: matched.invoiceUrl, p_status: status,
      });
      if (error) throw error;
    }
    return { status, refunds: Array.isArray(remote.refunds) ? remote.refunds : [] };
  }

  let attempted = false;
  let accepted = false;
  try {
    const { status, refunds } = await verifyAndApply();
    if (status === "refunded") return { status: 200 };
    if (refunds.some(refund => refund.status === "AWAITING_CRITICAL_ACTION_AUTHORIZATION")) {
      return { error: "O Asaas aguarda autorização do estorno. Autorize no painel do Asaas e consulte novamente.", status: 202 };
    }
    if (refunds.some(refund => refund.status !== "CANCELLED")) return { status: 202 };
    if (!charge.submit && status === "paid" && refunds.length) {
      const { data, error } = await db.rpc("reconcile_failed_campaign_refund", { p_order: orderId, p_environment: environment });
      if (error) throw error;
      if (data) return { error: "O Asaas cancelou a tentativa de estorno. Você pode tentar novamente.", status: 409 };
    }
    if (!charge.submit || status !== "paid") return { status: 202 };
    attempted = true;
    const suffix = charge.method === "BOLETO" ? "/bankSlip/refund" : "/refund";
    const result = await asaasRequest<{ requestUrl?: string }>(path + suffix, { method: "POST", body: "{}" });
    accepted = true;
    if (charge.method === "BOLETO") {
      const url = refundLink(result.requestUrl);
      if (!url) return { error: "Consulte o link do estorno do boleto no painel do Asaas.", status: 202 };
      const { error } = await db.from("campaign_order_operations").update({ refund_url: url })
        .match({ order_id: orderId, refund_state: "requested" });
      if (error) throw error;
    }
    const current = await verifyAndApply();
    if (current.refunds.some(refund => refund.status === "AWAITING_CRITICAL_ACTION_AUTHORIZATION")) {
      return { error: "O Asaas aguarda autorização do estorno. Autorize no painel do Asaas e consulte novamente.", status: 202 };
    }
    return { status: current.status === "refunded" ? 200 : 202 };
  } catch (error) {
    if (charge.submit && (!attempted || (!accepted && error instanceof AsaasApiError && [400, 401, 403, 404].includes(error.status ?? 0)))) {
      const { error: updateError } = await db.from("campaign_order_operations").update({ refund_state: "failed", refund_url: null })
        .match({ order_id: orderId, refund_state: "requested" });
      if (updateError) throw updateError;
      return { error: "O Asaas não aceitou o estorno. Verifique a cobrança e tente novamente.", status: 409 };
    }
    return { error: "A confirmação do estorno está pendente. Consulte o estado antes de tentar novamente.", status: 202 };
  }
}
