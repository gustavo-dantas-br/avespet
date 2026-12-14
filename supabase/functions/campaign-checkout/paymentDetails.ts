import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest } from "../_shared/asaasClient.ts";
import { deliverCampaignEmails } from "../_shared/campaignEmailDelivery.ts";
import { validatePayer } from "../asaas-customer/validation.ts";
import { campaignFinancialStatus } from "../asaas-webhook/campaignStatus.ts";
import { campaignReference, CheckoutPaymentError, type PaymentMethod, readPayment } from "../checkout/payment.ts";

export type IssuedCharge = {
  order_id: string;
  environment: string;
  customer_id: string;
  method: PaymentMethod;
  amount_cents: number;
  asaas_payment_id: string;
  financial_status: string;
  card_attempt_id: string | null;
};

export function readCard(input: unknown, email: string | undefined) {
  if (!input || typeof input !== "object" || !email) throw new CheckoutPaymentError("invalid_card");
  const values = input as Record<string, unknown>;
  const text = (key: string) => typeof values[key] === "string" ? values[key].trim() : "";
  const number = text("number").replace(/[ -]/g, "");
  const expiryMonth = text("expiryMonth").padStart(2, "0");
  const expiryYear = text("expiryYear");
  const ccv = text("ccv");
  const postalCode = text("postalCode").replace(/[- ]/g, "");
  const addressNumber = text("addressNumber");
  const addressComplement = text("addressComplement");
  const holderName = text("holderName").replace(/\s+/g, " ");
  const holder = validatePayer({ name: text("payerName") || holderName, cpfCnpj: text("cpfCnpj"), email, mobilePhone: text("mobilePhone") });
  const expiry = Number(expiryYear) * 12 + Number(expiryMonth);
  const now = new Date();
  if (!("payer" in holder) || !/^\d{13,19}$/.test(number) || !/^(0[1-9]|1[0-2])$/.test(expiryMonth)
    || !/^20\d{2}$/.test(expiryYear) || expiry < now.getUTCFullYear() * 12 + now.getUTCMonth() + 1
    || !/^\d{3,4}$/.test(ccv) || !/^\d{8}$/.test(postalCode) || !addressNumber || addressNumber.length > 20
    || holderName.length < 2 || holderName.length > 150 || !/\p{L}/u.test(holderName) || /\p{Cc}/u.test(holderName)
    || addressComplement.length > 120) {
    throw new CheckoutPaymentError("invalid_card");
  }
  return {
    creditCard: { holderName, number, expiryMonth, expiryYear, ccv },
    creditCardHolderInfo: { ...holder.payer, postalCode, addressNumber, ...(addressComplement && { addressComplement }) },
  };
}

function paymentPath(charge: IssuedCharge) {
  return `/payments/${encodeURIComponent(charge.asaas_payment_id)}`;
}

export async function reconcileCharge(db: SupabaseClient, charge: IssuedCharge) {
  const remote = await asaasRequest<{ status?: string; deleted?: boolean; dueDate?: string }>(paymentPath(charge));
  const payment = readPayment(remote, { customerId: charge.customer_id, paymentMethod: charge.method,
    totalCents: charge.amount_cents }, campaignReference(charge.order_id));
  if (payment.id !== charge.asaas_payment_id) throw new CheckoutPaymentError("payment_review");
  const status = campaignFinancialStatus(remote, "PAYMENT_CHECKOUT_VERIFIED");
  if (status && status !== charge.financial_status) {
    const { error } = await db.rpc("apply_campaign_payment_event", {
      p_order: charge.order_id, p_environment: charge.environment, p_event_id: `checkout-${crypto.randomUUID()}`,
      p_event_type: "PAYMENT_CHECKOUT_VERIFIED", p_provider_id: payment.id, p_invoice_url: payment.invoiceUrl, p_status: status,
    });
    if (error) throw error;
  }
  if (status === "paid") await deliverCampaignEmails(db, charge.order_id).catch(() => console.error("Campaign email delivery pending"));
  return { status, dueDate: remote.dueDate };
}

export async function checkoutInstructions(charge: IssuedCharge, dueDate: string | undefined) {
  if (charge.method === "PIX") {
    const pix = await asaasRequest<{ encodedImage?: string; payload?: string; expirationDate?: string }>(paymentPath(charge) + "/pixQrCode");
    if (typeof pix.payload !== "string" || !pix.payload || pix.payload.length > 1024 ||
      typeof pix.encodedImage !== "string" || pix.encodedImage.length > 250000 || !/^[A-Za-z0-9+/=]+$/.test(pix.encodedImage)) {
      throw new CheckoutPaymentError("payment_details_unavailable");
    }
    return { method: "PIX", payload: pix.payload, encodedImage: pix.encodedImage, expiresAt: pix.expirationDate };
  }
  if (charge.method === "BOLETO") {
    const boleto = await asaasRequest<{ identificationField?: string }>(paymentPath(charge) + "/identificationField");
    const line = boleto.identificationField?.replace(/[. ]/g, "");
    if (!line || !/^\d{47,48}$/.test(line)) throw new CheckoutPaymentError("payment_details_unavailable");
    return { method: "BOLETO", line, dueDate };
  }
  return null;
}

export async function payIssuedCard(db: SupabaseClient, charge: IssuedCharge, userId: string, card: ReturnType<typeof readCard>) {
  const before = await reconcileCharge(db, charge);
  if (before.status === "paid" || before.status === "under_review") return before;
  if (before.status !== "pending") throw new CheckoutPaymentError("not_payable");

  const attempt = crypto.randomUUID();
  const { data: acquired, error } = await db.rpc("claim_campaign_card_attempt", {
    p_order: charge.order_id, p_user: userId, p_environment: charge.environment, p_attempt: attempt,
  });
  if (error) throw error;
  if (!acquired) throw new CheckoutPaymentError("payment_pending");

  let declined = false;
  try {
    await asaasRequest(paymentPath(charge) + "/payWithCreditCard", { method: "POST", body: JSON.stringify(card) });
  } catch (error) {
    // A transport failure leaves the attempt reserved until the charge is reconciled.
    if (!(error instanceof AsaasApiError && error.status === 400)) throw new CheckoutPaymentError("payment_pending");
    declined = true;
  }
  const verified = await reconcileCharge(db, charge).catch(() => { throw new CheckoutPaymentError("payment_pending"); });
  if (declined && verified.status === "pending") {
    const unlocked = await db.from("campaign_payments").update({ card_attempt_id: null })
      .match({ order_id: charge.order_id, environment: charge.environment, card_attempt_id: attempt, financial_status: "pending" });
    if (unlocked.error) throw unlocked.error;
    throw new CheckoutPaymentError("card_declined");
  }
  return verified;
}
