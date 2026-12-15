import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, type AsaasEnvironment } from "./asaasClient.ts";
import { campaignFinancialStatus } from "../asaas-webhook/campaignStatus.ts";
import { creatorPaymentTime } from "./creatorPaymentTime.ts";

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const remoteId = /^(sub|pay)_[A-Za-z0-9_]+$/;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
export const saoPauloDate = (date = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(date);
export const subscriptionReference = (id: string) => `avespet:subscription:${id}`;

export type Terms = { id: string; name: string; price_cents: number; version: string };
export type Subscription = {
  id: string; user_id: string; plan_id: string; environment: AsaasEnvironment; asaas_customer_id: string;
  asaas_subscription_id: string | null; plan_snapshot: Terms; status: string; first_due_on: string; ends_at: string | null;
  closing_reason: "user" | "overdue" | "remote" | null; closed_at: string | null;
  change_on: string | null; change_snapshot: Terms | null; change_synced: boolean; billing_issue: string | null;
  created_at: string;
  provider_state: "unknown" | "active" | "inactive" | "deleted";
  cancel_requested_at: string | null;
};
type ProviderSubscription = {
  id: string; customer: string; externalReference: string; cycle: string; billingType: string;
  status: string; value: number; deleted?: boolean;
};
type ProviderPayment = {
  id: string; customer: string; subscription: string; billingType: string; value: number; status?: string;
  deleted?: boolean; dueDate: string; originalDueDate?: string;
  confirmedDate?: string; paymentDate?: string;
};

export class BillingError extends Error {
  constructor(readonly code: string) { super(code); }
}

export function cents(value: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : -1;
}

export async function loadSubscription(db: SupabaseClient, env: AsaasEnvironment, selector: { id?: string; providerId?: string }) {
  const query = db.from("creator_subscriptions").select("*").eq("environment", env);
  const { data, error } = await (selector.id ? query.eq("id", selector.id) : query.eq("asaas_subscription_id", selector.providerId)).maybeSingle();
  if (error) throw error;
  return data as Subscription | null;
}

export function verifiedSubscription(remote: ProviderSubscription, local: Subscription, requirePrice = true) {
  if (!remoteId.test(remote.id) || !remote.id.startsWith("sub_") ||
    (local.asaas_subscription_id && remote.id !== local.asaas_subscription_id) ||
    remote.customer !== local.asaas_customer_id || remote.externalReference !== subscriptionReference(local.id) ||
    remote.billingType !== "CREDIT_CARD" || remote.cycle !== "MONTHLY" ||
    (requirePrice && ![local.plan_snapshot.price_cents, local.change_snapshot?.price_cents].includes(cents(remote.value)))) {
    throw new BillingError("provider_mismatch");
  }
  return remote;
}

export async function linkSubscription(db: SupabaseClient, local: Subscription, provider: ProviderSubscription) {
  const remote = verifiedSubscription(provider, local);
  const { data, error } = await db.from("creator_subscriptions")
    .update({ asaas_subscription_id: remote.id, provider_state: remote.status === "INACTIVE" ? "inactive" : "active",
      provider_checked_at: new Date().toISOString(), billing_issue: null, updated_at: new Date().toISOString() })
    .match({ id: local.id, environment: local.environment }).is("closed_at", null)
    .or(`asaas_subscription_id.is.null,asaas_subscription_id.eq.${remote.id}`).select("*").maybeSingle();
  if (error || !data) throw error ?? new BillingError("provider_mismatch");
  return data as Subscription;
}

export async function findProviderSubscription(local: Subscription) {
  if (local.asaas_subscription_id) {
    return verifiedSubscription(await asaasRequest<ProviderSubscription>(`/subscriptions/${local.asaas_subscription_id}`), local, false);
  }
  const query = new URLSearchParams({ customer: local.asaas_customer_id, externalReference: subscriptionReference(local.id), limit: "2" });
  const result = await asaasRequest<{ data?: ProviderSubscription[]; hasMore?: boolean }>(`/subscriptions?${query}`);
  if (!Array.isArray(result.data) || result.hasMore || result.data.length > 1) throw new BillingError("provider_mismatch");
  return result.data.length === 1 ? verifiedSubscription(result.data[0], local) : null;
}

export async function applyCreatorPayment(db: SupabaseClient, sub: Subscription, payment: ProviderPayment, event: string, eventId: string | null) {
  if (!remoteId.test(payment.id) || !payment.id.startsWith("pay_") || payment.customer !== sub.asaas_customer_id ||
    payment.subscription !== sub.asaas_subscription_id || payment.billingType !== "CREDIT_CARD" || !isoDate.test(payment.dueDate)) {
    throw new BillingError("provider_mismatch");
  }
  let status = campaignFinancialStatus(payment, event);
  if (status === "pending" && ["PAYMENT_CREDIT_CARD_CAPTURE_REFUSED","PAYMENT_REPROVED_BY_RISK_ANALYSIS"].includes(event)) status = "failed";
  if (status === "under_review") status = "pending";
  if (!status) return "ignored";
  const { data, error } = await db.rpc("apply_creator_billing_payment", {
    p_sub: sub.id, p_env: sub.environment, p_event: eventId, p_payment: payment.id, p_customer: payment.customer,
    p_provider_sub: payment.subscription, p_amount: cents(payment.value), p_cycle: payment.originalDueDate || payment.dueDate, p_status: status,
    ...creatorPaymentTime(payment),
  });
  if (error) throw error;
  return data;
}

async function listProviderPayments(sub: Subscription, since?: string) {
  const filters = new URLSearchParams({ subscription: sub.asaas_subscription_id!, limit: "40" });
  if (since) filters.set("dueDate[ge]", since);
  const result = await asaasRequest<{ data?: ProviderPayment[]; hasMore?: boolean }>(`/payments?${filters}`);
  if (!Array.isArray(result.data) || (since && result.hasMore)) throw new BillingError("provider_mismatch");
  return result.data;
}

export async function refreshCreatorSubscription(db: SupabaseClient, local: Subscription) {
  if (local.closed_at) return local;
  let provider;
  try {
    provider=await findProviderSubscription(local);
  } catch (error) {
    if (!(local.asaas_subscription_id && error instanceof AsaasApiError && error.status===404)) throw error;
    await reconcileCreatorPayments(db,local);
    await finishCancellation(db,local,local.closing_reason??"remote");
    return (await loadSubscription(db,local.environment,{id:local.id}))??local;
  }
  if (!provider) return local;
  if (provider.deleted && local.asaas_subscription_id) {
    await reconcileCreatorPayments(db,local);
    await finishCancellation(db,local,local.closing_reason??"remote");
    return (await loadSubscription(db,local.environment,{id:local.id}))??local;
  }
  const sub = local.asaas_subscription_id ? local : await linkSubscription(db, local, provider);
  const state = provider.status === "INACTIVE" ? "inactive" : provider.status === "ACTIVE" ? "active" : "unknown";
  const { error } = await db.from("creator_subscriptions").update({ provider_state: state, provider_checked_at: new Date().toISOString() })
    .eq("id",sub.id).is("closed_at",null);
  if (error) throw error;
  await reconcileCreatorPayments(db,sub);
  return (await loadSubscription(db, sub.environment, { id: sub.id })) ?? sub;
}

async function reconcileCreatorPayments(db: SupabaseClient, sub: Subscription) {
  const recent = new Date();
  recent.setUTCMonth(recent.getUTCMonth() - 2);
  const payments = await listProviderPayments(sub, saoPauloDate(recent));
  for (const payment of payments.sort((a,b) => a.dueDate.localeCompare(b.dueDate))) {
    await applyCreatorPayment(db, sub, payment, "PAYMENT_CHECKOUT_VERIFIED", null);
  }
}

type CreatorEvent = { id: string; event: string; subscription?: { id: string; externalReference?: string };
  payment?: { id: string; subscription: string } };

export async function handleCreatorBillingWebhook(db: SupabaseClient, env: AsaasEnvironment, event: CreatorEvent) {
  if (event.event.startsWith("SUBSCRIPTION_")) {
    const providerId = event.subscription?.id;
    if (typeof providerId !== "string" || !/^sub_\w+$/.test(providerId)) return false;
    let sub = await loadSubscription(db, env, { providerId });
    const ref = String(event.subscription?.externalReference ?? "").split(":");
    if (!sub && ref.length === 3 && ref[0] === "avespet" && ref[1] === "subscription" && uuid.test(ref[2])) {
      sub = await loadSubscription(db, env, { id: ref[2] });
    }
    if (!sub) return false;
    if (sub.asaas_subscription_id && sub.asaas_subscription_id !== providerId) return false;
    if (!sub.asaas_subscription_id && !sub.closed_at && event.event !== "SUBSCRIPTION_DELETED") {
      const provider = await asaasRequest<ProviderSubscription>(`/subscriptions/${providerId}`);
      sub = await linkSubscription(db, sub, provider);
    }
    if (sub.asaas_subscription_id && !sub.closed_at) await refreshCreatorSubscription(db, sub);
    return true;
  }

  const providerPaymentId = event.payment?.id;
  const providerSubId = event.payment?.subscription;
  if (typeof providerSubId !== "string" || !/^sub_\w+$/.test(providerSubId) ||
      typeof providerPaymentId !== "string" || !/^pay_\w+$/.test(providerPaymentId)) return false;
  let sub = await loadSubscription(db, env, { providerId: providerSubId });
  if (!sub) {
    const provider = await asaasRequest<ProviderSubscription>(`/subscriptions/${providerSubId}`).catch((error) => {
      if (error instanceof AsaasApiError && error.status === 404) return null;
      throw error;
    });
    const reference = provider?.externalReference?.match(/^avespet:subscription:(.+)$/)?.[1];
    if (!provider || !reference || !uuid.test(reference)) return false;
    const local = await loadSubscription(db, env, { id: reference });
    if (!local) return false;
    sub = await linkSubscription(db, local, provider);
  }
  try {
    const payment = await asaasRequest<ProviderPayment>(`/payments/${providerPaymentId}`);
    if (payment.id !== providerPaymentId) throw new BillingError("provider_mismatch");
    await applyCreatorPayment(db, sub, payment, event.event, event.id);
  } catch (error) {
    if (!(event.event === "PAYMENT_DELETED" && error instanceof AsaasApiError && error.status === 404)) throw error;
    const { error: updateError } = await db.from("platform_payment_records").update({ status: "canceled",card_attempt_id:null,card_attempt_at:null })
      .match({ subscription_id: sub.id, environment: env, asaas_payment_id: providerPaymentId }).in("status", ["pending","failed","overdue"]);
    if (updateError) throw updateError;
  }
  return true;
}

async function finishCancellation(db: SupabaseClient, sub: Subscription, reason: NonNullable<Subscription["closing_reason"]>) {
  const { error } = await db.rpc("close_creator_subscription", { p_sub: sub.id, p_env: sub.environment, p_reason: reason });
  if (error) throw error;
}

export async function cancelCreatorSubscription(db: SupabaseClient, sub: Subscription, reason: NonNullable<Subscription["closing_reason"]>) {
  if (!sub.asaas_subscription_id) return false;
  try {
    const remote = await findProviderSubscription(sub);
    if (!remote?.deleted) await asaasRequest(`/subscriptions/${sub.asaas_subscription_id}`, { method: "DELETE" });
  } catch (error) {
    if (!(error instanceof AsaasApiError && error.status === 404)) throw error;
  }
  await reconcileCreatorPayments(db,sub);
  await finishCancellation(db, sub, reason);
  return true;
}

export async function syncCreatorPlanChange(db: SupabaseClient, sub: Subscription) {
  if (!sub.asaas_subscription_id || !sub.change_snapshot || !sub.change_on || sub.closing_reason) return;
  const path = `/subscriptions/${sub.asaas_subscription_id}`;
  const recent = new Date();
  recent.setUTCMonth(recent.getUTCMonth() - 2);
  const before = await listProviderPayments(sub, saoPauloDate(recent));
  const incoming = before.filter((charge) => (charge.originalDueDate || charge.dueDate) >= sub.change_on!);
  const price = sub.change_snapshot.price_cents;
  const cycleStarted = incoming.some((charge) => {
    const state = campaignFinancialStatus(charge, "PAYMENT_CHECKOUT_VERIFIED");
    return !["pending","overdue","canceled"].includes(state ?? "") && cents(charge.value) !== price;
  });
  if (cycleStarted || before.some((charge) => charge.dueDate < sub.change_on! && ["PENDING","OVERDUE"].includes(charge.status ?? ""))) {
    const current = await findProviderSubscription(sub);
    if (current && !current.deleted && cents(current.value) !== sub.plan_snapshot.price_cents) {
      await asaasRequest(path,{method:"PUT",body:JSON.stringify({value:sub.plan_snapshot.price_cents/100,updatePendingPayments:false})});
      for (const charge of incoming.filter((item) => item.status==="PENDING" && cents(item.value)===price)) {
        await asaasRequest(`/payments/${charge.id}`, {method:"PUT",body:JSON.stringify({value:sub.plan_snapshot.price_cents/100})});
      }
    }
    const { error } = await db.from("creator_subscriptions").update({ change_on:null,change_snapshot:null,change_synced:false,
      billing_issue:"plan_change_not_applied" }).eq("id",sub.id).eq("change_on",sub.change_on).is("closed_at",null);
    if (error) throw error;
    return;
  }
  await asaasRequest(path, { method:"PUT", body:JSON.stringify({ value:price/100,updatePendingPayments:true }) });
  const verified = await findProviderSubscription(sub);
  const payments = await listProviderPayments(sub,sub.change_on);
  if (!verified || cents(verified.value)!==price ||
      payments.some((charge)=>!charge.deleted && !["CANCELED","REFUNDED"].includes(charge.status??"") && cents(charge.value)!==price)) {
    throw new BillingError("plan_change_verification");
  }
  const { error } = await db.from("creator_subscriptions").update({ change_synced:true,billing_issue:null })
    .eq("id",sub.id).eq("change_on",sub.change_on).is("closing_reason",null);
  if (error) throw error;
}
