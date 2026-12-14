import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { campaignReference, CheckoutPaymentError, issuePayment, paymentMethods } from "../checkout/payment.ts";
import { paymentDueDate } from "../checkout/catalog.ts";
import { checkoutInstructions, type IssuedCharge, payIssuedCard, readCard, reconcileCharge } from "./paymentDetails.ts";
import { loadCheckoutDetails } from "../_shared/checkoutDetails.ts";

const origins = new Set(["https://avespet.com.br", "https://www.avespet.com.br"]);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const columns = "order_id, environment, customer_id, amount_cents, method, issuance, financial_status, asaas_payment_id, invoice_url, due_date, card_attempt_id";
const text = (value: unknown, limit: number) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const eligibleAd = (status: string | undefined, directCheckout: boolean) =>
  status === "aprovado" || (directCheckout && status === "pendente");

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const headers: Record<string, string> = { "Cache-Control": "no-store", Vary: "Origin" };
  if (origin && !origins.has(origin)) return new Response(null, { status: 403 });
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  headers["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
  headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ code: "method_not_allowed" }, 405);

  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reply({ code: "unauthorized" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const enabled = Deno.env.get("ASAAS_CAMPAIGN_PAYMENTS_ENABLED") === "true";
  const environment = Deno.env.get("ASAAS_ENV");
  if (!url || !anon || !service) return reply({ code: "unavailable" }, 503);

  try {
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const { data: { user }, error: authError } = await createClient(url, anon, options).auth.getUser(token);
    if (authError || !user) return reply({ code: "unauthorized" }, 401);
    const db = createClient(url, service, options);
    const body = await req.json().catch(() => null);
    if (!body || !["list", "pay", "details", "open", "review_reply", "checkout_details"].includes(body.action)) return reply({ code: "invalid_input" }, 422);
    const configuredMethods = (Deno.env.get("ASAAS_CAMPAIGN_METHODS") ?? "PIX").split(",").map((method) => method.trim());
    const cardEnabled = Deno.env.get("ASAAS_CAMPAIGN_CARD_CHECKOUT") === "true";
    const methods = paymentMethods.filter((method) => configuredMethods.includes(method) && (method !== "CREDIT_CARD" || cardEnabled));

    async function displayPayment(charge: IssuedCharge, allowInstructions: boolean) {
      const result = await reconcileCharge(db, charge);
      const instructions = allowInstructions && ["pending", "overdue"].includes(result.status ?? "")
        ? await checkoutInstructions(charge, result.dueDate) : null;
      return reply({ orderId: charge.order_id, status: result.status, instructions });
    }

    if (body.action === "checkout_details") {
      if (!enabled || (environment !== "sandbox" && environment !== "production")) return reply({ code: "unavailable" }, 503);
      if (!user.email_confirmed_at) return reply({ code: "email_unverified" }, 403);
      if (typeof body.orderId !== "string" || !uuid.test(body.orderId)) return reply({ code: "invalid_input" }, 422);
      const { data, error } = await db.from("solicitacoes_campanhas_aves").select("id")
        .match({ id: body.orderId, customer_user_id: user.id, status: "aguardando_pagamento" }).maybeSingle();
      if (error) throw error;
      if (!data) return reply({ code: "not_payable" }, 409);
      return reply({ details: await loadCheckoutDetails(db, user, environment) });
    }

    if (body.action === "open") {
      if (!enabled || !methods.length) return reply({ code: "unavailable" }, 503);
      if (typeof body.adId !== "string" || !uuid.test(body.adId) ||
        typeof body.packageCode !== "string" || !/^[a-z_]{3,24}$/.test(body.packageCode) ||
        !Number.isSafeInteger(body.priceCents) || body.priceCents <= 0) return reply({ code: "invalid_input" }, 422);
      const values = body.contact;
      const contact = { nome: text(values?.nome, 100), whatsapp: text(values?.whatsapp, 20),
        cidade: text(values?.cidade, 80), uf: text(values?.uf, 2).toUpperCase(),
        areaAlvo: text(values?.areaAlvo, 240), descricaoAve: text(values?.descricaoAve, 1000) };
      if (contact.nome.length < 2 || !/^\d{10,13}$/.test(contact.whatsapp.replace(/\D/g, "")) ||
        !contact.cidade || !/^[A-Z]{2}$/.test(contact.uf) || !contact.areaAlvo) return reply({ code: "invalid_contact" }, 422);
      const { data, error } = await db.rpc("open_campaign_checkout", { p_user: user.id, p_ad: body.adId,
        p_package: body.packageCode, p_price: body.priceCents, p_contact: contact });
      if (error) throw error;
      return reply(data, data.code === "existing_order" ? 200 : data.code ? 409 : 200);
    }

    if (body.action === "review_reply") {
      const note = text(body.note, 1000);
      if (typeof body.orderId !== "string" || !uuid.test(body.orderId) || note.length < 5) return reply({ code: "invalid_input" }, 422);
      const { data, error } = await db.rpc("reply_campaign_review", { p_user: user.id, p_order: body.orderId, p_note: note });
      if (error) throw error;
      return data ? reply({ success: true }) : reply({ code: "review_unavailable" }, 409);
    }

    if (body.action === "list") {
      if (body.orderId !== undefined && (typeof body.orderId !== "string" || !uuid.test(body.orderId))) {
        return reply({ code: "not_found" }, 404);
      }
      const query = db.from("solicitacoes_campanhas_aves")
        .select("id, anuncio_id, status, pacote, catalog_snapshot, created_at, direct_checkout")
        .eq("customer_user_id", user.id);
      const { data: orders, error } = await (body.orderId ? query.eq("id", body.orderId) : query)
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const ids = orders.map((order) => order.id);
      const ads = orders.flatMap((order) => order.anuncio_id ? [order.anuncio_id] : []);
      const [quotes, payments, eligibleAds, customer] = await Promise.all([
        ids.length ? db.from("campaign_order_operations").select("order_id, package_snapshot, contracted_cents, started_at, scheduled_end_at, review_note, review_reply, refund_state, refund_url, actual_reach, impressions").in("order_id", ids) : { data: [], error: null },
        ids.length ? db.from("campaign_payments").select("order_id, environment, method, issuance, financial_status, due_date, card_attempt_id").in("order_id", ids) : { data: [], error: null },
        ads.length ? db.from("anuncios_aves_perdidas").select("id,status").eq("user_id", user.id).in("status", ["aprovado","pendente"]).in("id", ads) : { data: [], error: null },
        environment ? db.from("asaas_customers").select("asaas_customer_id").match({ user_id: user.id, environment }).maybeSingle() : { data: null, error: null },
      ]);
      if (quotes.error || payments.error || eligibleAds.error || customer.error) throw new Error("list_failed");
      return reply({ methods, hasCustomer: Boolean(customer.data?.asaas_customer_id), orders: orders.map((order) => {
        const quote = quotes.data?.find((entry) => entry.order_id === order.id);
        const payment = payments.data?.find((entry) => entry.order_id === order.id && entry.environment === environment);
        const snapshot = quote?.package_snapshot ?? order.catalog_snapshot;
        const ad = eligibleAds.data?.find((ad) => ad.id === order.anuncio_id);
        const eligible = eligibleAd(ad?.status, order.direct_checkout);
        const payable = enabled && Boolean(quote?.contracted_cents && eligible && order.status === "aguardando_pagamento");
        return { id: order.id, status: order.status, createdAt: order.created_at,
          name: snapshot?.name ?? order.pacote, durationDays: snapshot?.duration_days ?? null,
          radiusKm: snapshot?.radius_km ?? null, totalCents: quote?.contracted_cents ?? null, payable,
          reachLabel: order.direct_checkout ? order.catalog_snapshot?.reach_label : null,
          reachMin: order.direct_checkout ? order.catalog_snapshot?.reach_min : null,
          reachMax: order.direct_checkout ? order.catalog_snapshot?.reach_max : null,
          startedAt: quote?.started_at, endsAt: quote?.scheduled_end_at, reviewNote: quote?.review_note, reviewReply: quote?.review_reply,
          refundState: quote?.refund_state, refundUrl: quote?.refund_url, reach: quote?.actual_reach, impressions: quote?.impressions,
          payment: payment ? { status: payment.financial_status, method: payment.method, issuance: payment.issuance,
            dueDate: payment.due_date, cardInProgress: Boolean(payment.card_attempt_id) && payment.financial_status === "pending" } : null };
      }) });
    }

    if (body.action === "details") {
      if (typeof body.orderId !== "string" || !uuid.test(body.orderId)) return reply({ code: "invalid_input" }, 422);
      const { data: order, error } = await db.from("solicitacoes_campanhas_aves").select("status,anuncio_id,direct_checkout")
        .match({ id: body.orderId, customer_user_id: user.id }).maybeSingle();
      if (error) throw error;
      if (!order) return reply({ code: "not_found" }, 404);
      const config = getAsaasConfiguration();
      const { data: charge, error: chargeError } = await db.from("campaign_payments").select(columns)
        .match({ order_id: body.orderId, environment: config.environment, issuance: "issued" }).maybeSingle();
      if (chargeError) throw chargeError;
      if (!charge) return reply({ code: "payment_pending" }, 409);
      const ad = order.anuncio_id ? await db.from("anuncios_aves_perdidas").select("status")
        .match({ id: order.anuncio_id, user_id: user.id }).maybeSingle() : { data: null, error: null };
      if (ad.error) throw ad.error;
      const allowInstructions = enabled && order.status === "aguardando_pagamento" && eligibleAd(ad.data?.status, order.direct_checkout);
      return await displayPayment(charge, allowInstructions);
    }

    if (!enabled) return reply({ code: "unavailable" }, 503);
    if (typeof body.orderId !== "string" || !uuid.test(body.orderId) || !Number.isSafeInteger(body.totalCents)) {
      return reply({ code: "invalid_input" }, 422);
    }
    if (!methods.includes(body.method)) return reply({ code: "method_unavailable" }, 422);
    const card = body.method === "CREDIT_CARD" ? readCard(body.card, user.email) : null;
    const config = getAsaasConfiguration();
    const key = { order_id: body.orderId, environment: config.environment };
    const { data: payment, error } = await db.rpc("prepare_campaign_payment", {
      p_order: key.order_id, p_user: user.id, p_environment: key.environment,
      p_amount: body.totalCents, p_method: body.method, p_due: paymentDueDate(),
    });
    if (error || !payment) throw error ?? new Error("prepare_failed");
    if (payment.code) return reply({ code: payment.code }, payment.code === "not_found" ? 404 : 409);

    await issuePayment({ id: payment.order_id, customerId: payment.customer_id,
      totalCents: payment.amount_cents, paymentMethod: payment.method, dueDate: payment.due_date,
      state: payment.issuance, payment: payment.issuance === "issued" ? { id: payment.asaas_payment_id, invoiceUrl: payment.invoice_url } : null,
      reference: campaignReference(payment.order_id), description: `Campanha AvesPet ${payment.order_id}` }, {
      async claim() {
        const { data, error } = await db.rpc("claim_campaign_payment", {
          p_order: key.order_id, p_user: user.id, p_environment: key.environment,
        });
        if (error) throw error;
        return data === true;
      },
      async save(issued) {
        const { data, error } = await db.from("campaign_payments").update({ issuance: "issued", asaas_payment_id: issued.id,
          invoice_url: issued.invoiceUrl, updated_at: new Date().toISOString() }).match(key)
          .or(`asaas_payment_id.is.null,asaas_payment_id.eq.${issued.id}`).select("order_id").maybeSingle();
        if (error || !data) throw new Error("save_failed");
      },
      async release() {
        const { error } = await db.from("campaign_payments").update({ issuance: "ready" }).match({ ...key, issuance: "issuing" });
        if (error) throw error;
      },
    }, asaasRequest, async () => {
      const customer = await asaasRequest<{ id?: string; notificationDisabled?: boolean }>(
        `/customers/${encodeURIComponent(payment.customer_id)}`, {
          method: "PUT", body: JSON.stringify({ notificationDisabled: true }),
        });
      if (customer.id !== payment.customer_id || customer.notificationDisabled !== true) {
        throw new CheckoutPaymentError("payment_review");
      }
    });

    const saved = await db.from("campaign_payments").select(columns).match(key).single();
    if (saved.error || !saved.data) throw new Error("payment_not_saved");
    if (card) {
      const verified = await payIssuedCard(db, saved.data, user.id, card);
      return reply({ orderId: key.order_id, status: verified.status });
    }
    return await displayPayment(saved.data, true);
  } catch (error) {
    if (error instanceof CheckoutPaymentError) return reply({ code: error.code }, error.code === "payment_pending" ? 503 : 409);
    if (error instanceof AsaasApiError) return reply({ code: error.status === 400 ? "payment_rejected" : "unavailable" }, 503);
    console.error("Campaign checkout failed", { code: error && typeof error === "object" && "code" in error ? error.code : "internal" });
    return reply({ code: "unavailable" }, 500);
  }
});
