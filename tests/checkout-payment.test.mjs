import assert from "node:assert/strict";
import { test } from "node:test";
import { AsaasApiError } from "../supabase/functions/_shared/asaasClient.ts";
import { issuePayment, paymentMethods } from "../supabase/functions/checkout/payment.ts";
import { paymentDueDate, quoteCart } from "../supabase/functions/checkout/catalog.ts";

const id = "f42fa125-0d47-4e4f-940b-b780552b75de";
const reference = `avespet:checkout:${id}`;
const order = { id, customerId: "cus_demo1", paymentMethod: "PIX", totalCents: 6150,
  dueDate: "2026-12-12", state: "ready", payment: null };
const invoiceUrl = "https://sandbox.asaas.com/i/fatura-demo";
const result = { id: "pay_s_demo1", customer: order.customerId, billingType: "PIX",
  value: 61.5, externalReference: reference, invoiceUrl };

test("recalcula preços, desconto e frete a partir dos itens e das quantidades", () => {
  const summary = quoteCart([{ id: "poleiro", quantity: 1, unitCents: 1 }, { id: "comedouro", quantity: 1 }]);
  assert.deepEqual([summary.subtotalCents, summary.discountCents, summary.shippingCents, summary.totalCents],
    [6980, 698, 1290, 7572]);
  assert.equal(quoteCart([{ id: "poleiro", quantity: 2 }]).discountCents, 0);
  assert.equal(quoteCart([{ id: "poleiro", quantity: 0 }]), null);
  assert.equal(quoteCart([{ id: "poleiro", quantity: 1 }, { id: "poleiro", quantity: 1 }]), null);
  assert.equal(quoteCart([{ id: "outro", quantity: 1 }]), null);
  assert.equal(quoteCart([]).totalCents, 0);
  assert.equal(paymentDueDate(new Date("2026-12-31T02:30:00.000Z")), "2027-01-02");
});

function fixture() {
  const state = { claimed: false, payment: null };
  const store = {
    claim: async () => {
      if (state.claimed) return false;
      state.claimed = true;
      return true;
    },
    save: async (payment) => { state.payment = payment; },
    release: async () => { state.claimed = false; },
  };
  return { state, store };
}

test("envia os três meios com o total e o cliente do pedido", async () => {
  for (const method of paymentMethods) {
    const { state, store } = fixture();
    const request = async (path, init) => {
      if (!init) return { data: [], hasMore: false };
      assert.equal(state.claimed, true);
      assert.deepEqual([path, init.method, JSON.parse(init.body)], ["/payments", "POST", {
        customer: order.customerId, billingType: method, value: 61.5, dueDate: order.dueDate,
        externalReference: reference, description: `Pedido AvesPet ${id}`,
      }]);
      return { ...result, billingType: method };
    };
    assert.deepEqual(await issuePayment({ ...order, paymentMethod: method }, store, request), { id: result.id, invoiceUrl });
    assert.deepEqual(state.payment, { id: result.id, invoiceUrl });
  }
});

test("duas confirmações concorrentes enviam um único POST", async () => {
  const { store } = fixture();
  let posted = 0;
  const request = async (_path, init) => {
    if (!init) return { data: [], hasMore: false };
    posted++;
    return result;
  };
  const attempts = await Promise.allSettled([issuePayment(order, store, request), issuePayment(order, store, request)]);
  assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
  assert.equal(attempts.find((attempt) => attempt.status === "rejected").reason.code, "payment_pending");
  assert.equal(posted, 1);
});

test("recupera a cobrança por referência após perder a resposta", async () => {
  const { state, store } = fixture();
  let visible = false;
  let posted = 0;
  const request = async (path, init) => {
    if (!init) {
      assert.equal(new URLSearchParams(path.split("?")[1]).get("externalReference"), reference);
      return { data: visible ? [result] : [], hasMore: false };
    }
    posted++;
    throw new AsaasApiError("unavailable");
  };
  await assert.rejects(issuePayment(order, store, request), { code: "payment_pending" });
  assert.equal(state.claimed, true);
  await assert.rejects(issuePayment({ ...order, state: "issuing" }, store, request), { code: "payment_pending" });
  visible = true;
  assert.deepEqual(await issuePayment({ ...order, state: "issuing" }, store, request), { id: result.id, invoiceUrl });
  assert.equal(posted, 1);
});

test("rejeita cobrança incompatível e libera retentativa após recusa explícita", async () => {
  const { state, store } = fixture();
  const mismatch = async () => ({ data: [{ ...result, value: 1 }], hasMore: false });
  await assert.rejects(issuePayment(order, store, mismatch), { code: "payment_review" });
  assert.equal(state.payment, null);
  const rejected = async (_path, init) => {
    if (init) throw new AsaasApiError("provider_error", 400);
    return { data: [], hasMore: false };
  };
  await assert.rejects(issuePayment(order, store, rejected), { status: 400 });
  assert.equal(state.claimed, false);
});
