import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignReference, issuePayment, readPayment } from "../supabase/functions/checkout/payment.ts";
import { campaignFinancialStatus, matchesWebhookToken } from "../supabase/functions/asaas-webhook/campaignStatus.ts";

const id = "98f25080-054e-4efb-8c89-33ac5ae72c07";
const reference = campaignReference(id);
const order = { id, reference, customerId: "cus_test1", paymentMethod: "PIX", totalCents: 2990,
  dueDate: "2026-12-14", state: "ready", payment: null };
const remote = { id: "pay_s_test1", externalReference: reference, customer: order.customerId, billingType: "PIX",
  value: 29.9, invoiceUrl: "https://sandbox.asaas.com/i/demo", status: "CONFIRMED" };

test("a cobrança de campanha usa a referência, o titular e o orçamento aprovado", async () => {
  let claimed = false;
  const payments = [];
  const store = { claim: async () => (claimed = true), save: async (payment) => payments.push(payment), release: async () => {} };
  const request = async (path, init) => {
    if (!init) {
      assert.equal(new URLSearchParams(path.split("?")[1]).get("externalReference"), reference);
      return { data: [], hasMore: false };
    }
    const body = JSON.parse(init.body);
    assert.equal(claimed, true);
    assert.equal(body.externalReference, reference);
    assert.equal(body.customer, order.customerId);
    assert.equal(body.value, 29.9);
    return remote;
  };
  await issuePayment(order, store, request);
  assert.deepEqual(payments, [{ id: remote.id, invoiceUrl: remote.invoiceUrl }]);
});

test("conciliação rejeita cobrança de outro titular, valor, referência ou link", () => {
  for (const fields of [{ customer: "cus_other" }, { value: 2.99 }, { externalReference: id },
    { billingType: "CREDIT_CARD" }, { invoiceUrl: "https://outro.example/fatura" }]) {
    assert.throws(() => readPayment({ ...remote, ...fields }, order, reference), { code: "payment_review" });
  }
});

test("assinatura do webhook e situação verificada da cobrança governam a confirmação", () => {
  assert.equal(matchesWebhookToken("token-correto", "token-correto"), true);
  assert.equal(matchesWebhookToken("token-correto", "token-erradoo"), false);
  assert.equal(matchesWebhookToken("token-correto", "curto"), false);
  assert.equal(campaignFinancialStatus({ status: "PENDING" }, "PAYMENT_CONFIRMED"), "pending");
  assert.equal(campaignFinancialStatus({ status: "AUTHORIZED" }, "PAYMENT_AUTHORIZED"), "under_review");
  assert.equal(campaignFinancialStatus({ status: "CONFIRMED" }, "PAYMENT_CONFIRMED"), "paid");
  assert.equal(campaignFinancialStatus({ status: "RECEIVED" }, "PAYMENT_RECEIVED"), "paid");
  assert.equal(campaignFinancialStatus({ status: "RECEIVED_IN_CASH" }, "PAYMENT_RECEIVED"), null);
  assert.equal(campaignFinancialStatus({ status: "RECEIVED" }, "PAYMENT_PARTIALLY_REFUNDED"), "disputed");
  assert.equal(campaignFinancialStatus({ status: "REFUNDED" }, "PAYMENT_REFUNDED"), "refunded");
});
