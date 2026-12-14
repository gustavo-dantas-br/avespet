import assert from "node:assert/strict";
import { test } from "node:test";
import { AsaasApiError } from "../supabase/functions/_shared/asaasClient.ts";
import { syncCustomer } from "../supabase/functions/asaas-customer/sync.ts";
import { validatePayer } from "../supabase/functions/asaas-customer/validation.ts";

const payer = {
  name: "Pagador de Teste", cpfCnpj: "24971563792", email: "pagador@example.test", mobilePhone: "11999998888",
};
const reference = "avespet:sandbox:test-user";
const customer = { id: "cus_123", cpfCnpj: payer.cpfCnpj, externalReference: reference };
const list = (...data) => ({ data, hasMore: false });

test("normaliza CPF, CNPJ, e-mail e telefone e rejeita dados inválidos", () => {
  assert.deepEqual(validatePayer({ ...payer, name: "  Pagador  de Teste", cpfCnpj: "249.715.637-92",
    email: "Pagador@EXAMPLE.TEST ", mobilePhone: "+55 (11) 99999-8888" }), { payer });
  for (const [input, expected] of [["11.222.333/0001-81", "11222333000181"], ["12.abc.345/01de-35", "12ABC34501DE35"]]) {
    assert.equal(validatePayer({ ...payer, cpfCnpj: input }).payer?.cpfCnpj, expected);
  }
  assert.equal(validatePayer({ ...payer, mobilePhone: undefined, phone: "(11) 3456-7890" }).payer?.phone, "1134567890");
  for (const cpfCnpj of ["11111111111", "24971563793", "12ABC34501DE36", "@24971563792"]) {
    assert.ok(validatePayer({ ...payer, cpfCnpj }).fields.cpfCnpj);
  }
  const { fields } = validatePayer({ name: "12", email: "a..b@example.test", mobilePhone: "+1 202 555 0100" });
  assert.deepEqual(Object.keys(fields), ["name", "cpfCnpj", "email", "mobilePhone"]);
});

test("registra a tentativa antes do POST e usa PUT com o ID armazenado", async () => {
  const steps = [];
  const save = async (changes) => { steps.push(changes); };
  const request = async (path, init) => {
    if (!init) return list();
    steps.push([path, init.method, JSON.parse(init.body)]);
    return customer;
  };
  const created = await syncCustomer({ payer, reference, customerId: null, createPending: false, request, save });
  assert.deepEqual(created, { customerId: customer.id, status: "created" });
  assert.deepEqual(steps[0], { create_pending: true });
  assert.deepEqual(steps[1], ["/customers", "POST", { ...payer, externalReference: reference, notificationDisabled: true }]);
  assert.equal(steps[2].create_pending, false);
  assert.equal(steps[2].asaas_customer_id, customer.id);

  const updated = await syncCustomer({ payer, reference, customerId: created.customerId, createPending: false, request, save });
  assert.deepEqual(updated, { customerId: customer.id, status: "updated" });
  const [path, method, data] = steps[3];
  assert.deepEqual([path, method], ["/customers/cus_123", "PUT"]);
  assert.equal(data.cpfCnpj, undefined);
});

for (const scenario of ["timeout", "storage_failure"]) {
  test(`reconcilia ${scenario} sem repetir a criação`, async () => {
    const state = { createPending: false, customerId: null };
    let created = 0;
    let visible = false;
    const request = async (_path, init) => {
      if (init?.method === "POST") {
        created += 1;
        if (scenario === "timeout") throw new AsaasApiError("unavailable");
        return customer;
      }
      if (init?.method === "PUT") return customer;
      return visible ? list(customer) : list();
    };
    const save = async (changes) => {
      if (!visible && changes.asaas_customer_id) throw new Error("write failed");
      if (changes.asaas_customer_id) state.customerId = changes.asaas_customer_id;
      if (changes.create_pending !== undefined) state.createPending = changes.create_pending;
    };
    const sync = () => syncCustomer({ payer, reference, request, save, ...state });
    await assert.rejects(sync(), { code: "reconciliation_pending" });
    await assert.rejects(sync(), { code: "reconciliation_pending" });
    visible = true;
    assert.deepEqual(await sync(), { status: "updated", customerId: customer.id });
    assert.equal(created, 1);
    assert.deepEqual(state, { createPending: false, customerId: customer.id });
  });
}

test("não adota cliente sem vínculo comprovado ou com resultados múltiplos", async () => {
  for (const matches of [list({ ...customer, externalReference: "outra-conta" }), list(customer, { ...customer, id: "cus_456" })]) {
    const request = async (path, init) => {
      assert.equal(init, undefined);
      return path.includes("cpfCnpj=") ? matches : list();
    };
    await assert.rejects(syncCustomer({ payer, reference, customerId: null, createPending: false, request,
      save: async () => assert.fail("não deve associar o cliente") }), { code: "customer_conflict" });
  }
});

test("libera nova tentativa após rejeição definitiva do Asaas", async () => {
  const changes = [];
  await assert.rejects(syncCustomer({ payer, reference, customerId: null, createPending: false,
    request: async (_path, init) => {
      if (init) throw new AsaasApiError("provider_error", 400);
      return list();
    }, save: async (change) => { changes.push(change); } }), { status: 400 });
  assert.deepEqual(changes, [{ create_pending: true }, { create_pending: false }]);
});
