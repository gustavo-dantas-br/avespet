const statuses: Record<string, string> = {
  PENDING: "pending",
  AWAITING_RISK_ANALYSIS: "under_review",
  AUTHORIZED: "under_review",
  OVERDUE: "overdue",
  CONFIRMED: "paid",
  RECEIVED: "paid",
  CANCELED: "canceled",
  REFUNDED: "refunded",
  REFUND_IN_PROGRESS: "disputed",
  REFUND_REQUESTED: "disputed",
  CHARGEBACK_REQUESTED: "disputed",
  CHARGEBACK_DISPUTE: "disputed",
  AWAITING_CHARGEBACK_REVERSAL: "disputed",
};

export function campaignFinancialStatus(payment: { status?: string; deleted?: boolean }, event: string) {
  if (payment.deleted === true) return "canceled";
  const status = payment.status && Object.hasOwn(statuses, payment.status) ? statuses[payment.status] : null;
  if (status === "paid" && event === "PAYMENT_PARTIALLY_REFUNDED") return "disputed";
  return status;
}

export function matchesWebhookToken(expected: string, supplied: string) {
  const encoder = new TextEncoder();
  const left = encoder.encode(expected);
  const right = encoder.encode(supplied);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}
