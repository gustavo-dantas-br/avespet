import { AsaasApiError } from "../_shared/asaasClient.ts";

export const paymentMethods = ["PIX", "CREDIT_CARD", "BOLETO"] as const;
export type PaymentMethod = typeof paymentMethods[number];

export function campaignReference(orderId: string) {
  return `avespet:campaign:${orderId}`;
}

type PaymentTerms = {
  customerId: string;
  paymentMethod: PaymentMethod;
  totalCents: number;
};

type Order = PaymentTerms & {
  id: string;
  dueDate: string;
  state: "ready" | "issuing" | "issued";
  payment: Payment | null;
  reference?: string;
  description?: string;
};

type Payment = { id: string; invoiceUrl: string };
type RequestAsaas = (path: string, init?: RequestInit) => Promise<unknown>;
type Store = {
  claim: () => Promise<boolean>;
  save: (payment: Payment) => Promise<void>;
  release: () => Promise<void>;
};

export class CheckoutPaymentError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function readPayment(value: unknown, order: PaymentTerms, reference: string): Payment {
  if (!value || typeof value !== "object") throw new CheckoutPaymentError("payment_review");
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !/^pay_[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)*$/.test(item.id) ||
    item.customer !== order.customerId || item.billingType !== order.paymentMethod ||
    typeof item.value !== "number" || Math.round(item.value * 100) !== order.totalCents ||
    item.externalReference !== reference || typeof item.invoiceUrl !== "string") {
    throw new CheckoutPaymentError("payment_review");
  }

  let invoice: URL;
  try {
    invoice = new URL(item.invoiceUrl);
  } catch {
    throw new CheckoutPaymentError("payment_review");
  }
  if (invoice.protocol !== "https:" || invoice.username || invoice.password ||
    !["asaas.com", "www.asaas.com", "sandbox.asaas.com"].includes(invoice.hostname)) {
    throw new CheckoutPaymentError("payment_review");
  }
  return { id: item.id, invoiceUrl: invoice.href };
}

export async function issuePayment(order: Order, store: Store, request: RequestAsaas, beforeCreate?: () => Promise<void>): Promise<Payment> {
  if (order.payment) return order.payment;

  const reference = order.reference ?? `avespet:checkout:${order.id}`;
  const filter = new URLSearchParams({ externalReference: reference, limit: "2" });
  const matches = await request(`/payments?${filter}`) as { data?: unknown; hasMore?: unknown } | null;
  if (!Array.isArray(matches?.data) || matches.hasMore !== false || matches.data.length > 1) {
    throw new CheckoutPaymentError("payment_review");
  }
  if (matches.data.length === 1) {
    const payment = readPayment(matches.data[0], order, reference);
    await store.save(payment);
    return payment;
  }

  if (order.state !== "ready") throw new CheckoutPaymentError("payment_pending");
  await beforeCreate?.();
  if (!(await store.claim())) throw new CheckoutPaymentError("payment_pending");

  try {
    const result = await request("/payments", {
      method: "POST",
      body: JSON.stringify({
        customer: order.customerId,
        billingType: order.paymentMethod,
        value: order.totalCents / 100,
        dueDate: order.dueDate,
        externalReference: reference,
        description: order.description ?? `Pedido AvesPet ${order.id}`,
      }),
    });
    const payment = readPayment(result, order, reference);
    await store.save(payment);
    return payment;
  } catch (error) {
    if (error instanceof AsaasApiError && [400, 401, 403, 429].includes(error.status ?? 0)) {
      await store.release();
      throw error;
    }
    if (error instanceof CheckoutPaymentError) throw error;
    throw new CheckoutPaymentError("payment_pending");
  }
}
