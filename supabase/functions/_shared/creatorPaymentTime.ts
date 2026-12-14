const calendarDate = /^\d{4}-\d{2}-\d{2}$/;
const zonedTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;

export function creatorPaymentTime(payment: { confirmedDate?: unknown; paymentDate?: unknown }) {
  for (const value of [payment.confirmedDate, payment.paymentDate]) {
    if (typeof value === "string" && zonedTimestamp.test(value) && Number.isFinite(Date.parse(value))) {
      return { p_paid_at: new Date(value).toISOString(), p_paid_on: null };
    }
  }
  for (const value of [payment.confirmedDate, payment.paymentDate]) {
    if (typeof value === "string" && calendarDate.test(value)) {
      const point = new Date(value + "T00:00:00Z");
      if (Number.isFinite(point.getTime()) && point.toISOString().startsWith(value)) {
        return { p_paid_at: null, p_paid_on: value };
      }
    }
  }
  return { p_paid_at: null, p_paid_on: null };
}
