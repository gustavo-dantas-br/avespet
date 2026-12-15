import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { products, quoteCart, paymentDueDate } from "./catalog.ts";
import { issuePayment, paymentMethods, CheckoutPaymentError } from "./payment.ts";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fields = "id, customer_id, items, subtotal_cents, discount_cents, shipping_cents, total_cents, payment_method, due_date, state, asaas_payment_id, invoice_url";

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function fail(code: string, status: number) {
  return json({ code }, status);
}

function view(row: Record<string, unknown>) {
  return {
    id: row.id, state: row.state, method: row.payment_method, invoiceUrl: row.invoice_url,
    summary: { items: row.items, subtotalCents: row.subtotal_cents, discountCents: row.discount_cents,
      shippingCents: row.shipping_cents, totalCents: row.total_cents },
  };
}

Deno.serve(async (req) => {
  if (Deno.env.get("ASAAS_CHECKOUT_DEV") !== "true" || Deno.env.get("ASAAS_ENV") !== "sandbox") {
    return fail("checkout_unavailable", 404);
  }
  if (req.method !== "POST") return fail("method_not_allowed", 405);
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return fail("unauthorized", 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return fail("checkout_unavailable", 503);
  const requestId = crypto.randomUUID();

  try {
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const { data: { user }, error: authError } = await createClient(url, anon, options).auth.getUser(token);
    if (authError || !user) return fail("unauthorized", 401);
    const db = createClient(url, service, options);
    const body = await req.json().catch(() => null);
    if (!body || typeof body.requestId !== "string" || !uuid.test(body.requestId) ||
      !["quote", "confirm"].includes(body.action)) return fail("invalid_checkout", 422);

    const enabled = (Deno.env.get("ASAAS_CHECKOUT_METHODS") ?? "").split(",").map((value) => value.trim());
    const methods = paymentMethods.filter((method) => enabled.includes(method));
    const key = { user_id: user.id, client_request_id: body.requestId };
    const orders = () => db.from("checkout_orders");
    const loadOrder = async () => {
      const { data, error } = await orders().select(fields).match(key).maybeSingle();
      if (error) throw error;
      return data;
    };
    let order = await loadOrder();

    if (body.action === "quote" && order) {
      const saved = view(order);
      return json({ order: saved, summary: saved.summary, products, methods, hasCustomer: true });
    }
    const summary = quoteCart(body.items);
    if (!summary) return fail("invalid_cart", 422);

    if (!order) {
      const { data: customer, error } = await db.from("asaas_customers").select("asaas_customer_id")
        .match({ user_id: user.id, environment: "sandbox" }).maybeSingle();
      if (error) throw error;
      const hasCustomer = Boolean(customer?.asaas_customer_id);
      if (body.action === "quote") return json({ order: null, summary, products, methods, hasCustomer });

      if (!summary.items.length || !Number.isInteger(body.totalCents)) return fail("invalid_cart", 422);
      if (!methods.includes(body.method)) return fail("method_unavailable", 422);
      if (body.totalCents !== summary.totalCents) return json({ code: "total_changed", summary }, 409);
      if (!hasCustomer) return fail("customer_required", 409);
      getAsaasConfiguration();

      const { error: insertError } = await orders().upsert({ ...key, customer_id: customer!.asaas_customer_id,
        items: summary.items, subtotal_cents: summary.subtotalCents, discount_cents: summary.discountCents,
        shipping_cents: summary.shippingCents, total_cents: summary.totalCents, payment_method: body.method,
        due_date: paymentDueDate() }, { onConflict: "user_id,client_request_id", ignoreDuplicates: true });
      if (insertError) throw insertError;
      order = await loadOrder();
      if (!order) throw new Error("order_not_found");
    }

    if (order.payment_method !== body.method || order.total_cents !== body.totalCents ||
      order.items.length !== summary.items.length ||
      order.items.some((item: { id: string; quantity: number }, index: number) =>
        item.id !== summary.items[index].id || item.quantity !== summary.items[index].quantity)) {
      return json({ code: "order_locked", order: view(order) }, 409);
    }
    if (order.state === "issued") return json({ order: view(order) });
    if (order.state === "ready" && !methods.includes(order.payment_method)) return fail("method_unavailable", 422);

    const id = order.id;
    await issuePayment({ id, customerId: order.customer_id, paymentMethod: order.payment_method,
      totalCents: order.total_cents, dueDate: order.due_date, state: order.state, payment: null }, {
      async claim() {
        const { data, error } = await orders().update({ state: "issuing" }).match({ ...key, id, state: "ready" })
          .select("id").maybeSingle();
        if (error) throw error;
        return Boolean(data);
      },
      async save(payment) {
        const { data, error } = await orders().update({ state: "issued", asaas_payment_id: payment.id,
          invoice_url: payment.invoiceUrl }).match({ ...key, id })
          .or(`asaas_payment_id.is.null,asaas_payment_id.eq.${payment.id}`).select("id").maybeSingle();
        if (error || !data) throw new Error("payment_write_failed");
      },
      async release() {
        const { error } = await orders().update({ state: "ready" }).match({ ...key, id, state: "issuing" });
        if (error) throw error;
      },
    }, asaasRequest);

    const saved = await loadOrder();
    if (!saved) throw new Error("order_not_found");
    return json({ order: view(saved) });
  } catch (error) {
    const code = error instanceof CheckoutPaymentError ? error.code :
      error instanceof AsaasApiError ? error.category : "internal_error";
    console.info(JSON.stringify({ event: "checkout_error", requestId, code }));
    if (error instanceof CheckoutPaymentError) return fail(code, code === "payment_review" ? 409 : 503);
    if (error instanceof AsaasApiError) return fail(error.status === 400 ? "payment_rejected" : "provider_unavailable", 503);
    return fail("internal_error", 500);
  }
});
