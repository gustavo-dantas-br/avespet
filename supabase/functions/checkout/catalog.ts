export const products = [
  { id: "comedouro", name: "Comedouro para aves", unitCents: 3990 },
  { id: "poleiro", name: "Poleiro de madeira", unitCents: 2990 },
] as const;

export function quoteCart(cart: unknown) {
  if (!Array.isArray(cart) || cart.length > products.length) return null;
  const quantities = new Map<string, number>();
  for (const item of cart) {
    if (!item || typeof item !== "object" || !products.some((p) => p.id === item.id) ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10 || quantities.has(item.id)) {
      return null;
    }
    quantities.set(item.id, item.quantity);
  }

  const items = products.flatMap((product) => {
    const quantity = quantities.get(product.id);
    return quantity ? [{ ...product, quantity, lineCents: quantity * product.unitCents }] : [];
  });
  const subtotalCents = items.reduce((sum, item) => sum + item.lineCents, 0);
  const discountCents = subtotalCents >= 6000 ? Math.round(subtotalCents / 10) : 0;
  const shippingCents = items.length ? 1290 : 0;
  return { items, subtotalCents, discountCents, shippingCents,
    totalCents: subtotalCents - discountCents + shippingCents };
}

export function paymentDueDate(today = new Date()): string {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(today);
  const future = new Date(`${date}T00:00:00.000Z`);
  future.setUTCDate(future.getUTCDate() + 3);
  return future.toISOString().slice(0, 10);
}
