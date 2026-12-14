import React, { useEffect, useState } from "react";
import { supabase } from "../../supabaseClient";
import { Link } from "../../publico/roteador";

const methodNames = { PIX: "Pix", CREDIT_CARD: "Cartão de crédito", BOLETO: "Boleto" };
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const money = (cents) => currency.format(cents / 100);
const initialItems = [{ id: "comedouro", quantity: 1 }, { id: "poleiro", quantity: 1 }];

const messages = {
  customer_required: "Cadastre os dados do pagador para continuar.",
  invalid_cart: "Confira as quantidades do pedido.",
  invalid_input: "Confira os dados do pagador.",
  method_unavailable: "O meio escolhido não está disponível.",
  total_changed: "O total foi atualizado. Confira o resumo antes de confirmar.",
  order_locked: "Este pedido já tem uma forma de pagamento definida.",
  payment_pending: "O Asaas ainda está confirmando a emissão. Consulte o mesmo pedido em instantes.",
  payment_review: "A emissão precisa de revisão. Guarde o número do pedido e fale com o suporte.",
  payment_rejected: "O Asaas recusou a emissão. Confira o cadastro do pagador antes de tentar de novo.",
  document_locked: "Procure o suporte para corrigir o CPF ou CNPJ.",
  customer_conflict: "Não foi possível vincular o pagador. Procure o suporte.",
};

const card = "min-w-0 rounded-2xl border border-[#DCE7E0] bg-white p-5 sm:p-6";
const field = "mt-1.5 w-full rounded-lg border border-[#C6D8CC] px-3 py-2.5 text-sm text-[#183B2E]";
const action = "rounded-lg bg-[#174B3B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#113C2F] disabled:cursor-not-allowed disabled:opacity-50";

function newCart() {
  return { requestId: crypto.randomUUID(), items: initialItems, method: "" };
}

function readCart(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.requestId && Array.isArray(saved.items)) return saved;
  } catch {
    // O checkout também pode ser usado quando o navegador bloqueia armazenamento local.
  }
  return newCart();
}

async function invoke(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  const details = await error.context?.json?.().catch(() => null);
  throw Object.assign(new Error(messages[details?.code] || "Não foi possível concluir agora. Tente novamente."), { details });
}

export function PayerForm({ email, onSaved, defaults, className = card }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  async function submit(event) {
    event.preventDefault();
    const { name, cpfCnpj, email, mobilePhone } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFailure(null);
    try {
      await invoke("asaas-customer", { name, cpfCnpj, email, mobilePhone });
      await onSaved({ name, cpfCnpj, email, mobilePhone });
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }

  return <form className={className} onSubmit={submit}>
    <h2 className="text-lg font-semibold text-[#183B2E]">Dados do pagador</h2>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium">Nome ou razão social<input className={field} name="name" autoComplete="name" defaultValue={defaults?.name} required /></label>
      <label className="text-sm font-medium">CPF ou CNPJ<input className={field} name="cpfCnpj" defaultValue={defaults?.cpfCnpj} required /></label>
      <label className="text-sm font-medium">E-mail<input className={field} name="email" type="email" defaultValue={email} required /></label>
      <label className="text-sm font-medium">Celular com DDD<input className={field} name="mobilePhone" type="tel" autoComplete="tel" defaultValue={defaults?.mobilePhone} required /></label>
    </div>
    {failure && <div role="alert" className="mt-3 text-sm text-red-800">
      <p>{failure.message}</p>
      {Object.values(failure.details?.fields || {}).map((message) => <p key={message}>{message}</p>)}
    </div>}
    <button className={`${action} mt-4`} type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar dados do pagador"}</button>
  </form>;
}

function OrderSummary({ summary }) {
  return <>
    <h2 className="text-lg font-semibold text-[#183B2E]">Resumo do pedido</h2>
    <ul className="mt-3 space-y-2 text-sm">
      {summary.items.map((item) => <li key={item.id} className="flex justify-between gap-3">
        <span>{item.quantity} × {item.name}</span><span className="shrink-0 tabular-nums">{money(item.lineCents)}</span>
      </li>)}
    </ul>
    <dl className="mt-4 space-y-2 border-t border-[#E4ECE6] pt-4 text-sm">
      <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{money(summary.subtotalCents)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Desconto</dt><dd>{summary.discountCents ? `− ${money(summary.discountCents)}` : money(0)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Frete simulado</dt><dd>{money(summary.shippingCents)}</dd></div>
      <div className="flex justify-between gap-3 border-t border-[#E4ECE6] pt-3 text-lg font-semibold text-[#183B2E]"><dt>Total</dt><dd>{money(summary.totalCents)}</dd></div>
    </dl>
  </>;
}

export default function Checkout({ user }) {
  const storageKey = `avespet:checkout:${user.id}`;
  const [cart, setCart] = useState(() => readCart(storageKey));
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(true);
  const [creating, setCreating] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const { items, requestId } = cart;
  const order = quote?.order;
  const method = order?.method || cart.method;

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* sessão sem armazenamento local */ }
  }, [cart, storageKey]);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setLoadError("");
    invoke("checkout", { action: "quote", requestId, items })
      .then((data) => { if (active) setQuote(data); })
      .catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [items, requestId, refresh]);

  function setQuantity(id, quantity) {
    setCart((current) => ({ ...current, items: [
      ...current.items.filter((item) => item.id !== id),
      ...(quantity ? [{ id, quantity }] : []),
    ] }));
    setSubmitError("");
  }

  async function confirm() {
    if (!quote || busy || creating || loadError || !method || !quote.summary.items.length) return;
    setCreating(true);
    setSubmitError("");
    try {
      const selectedItems = (order?.summary.items ?? items).map(({ id, quantity }) => ({ id, quantity }));
      const { order: issuedOrder } = await invoke("checkout", { action: "confirm", requestId, items: selectedItems, method, totalCents: quote.summary.totalCents });
      setQuote((current) => ({ ...current, order: issuedOrder, summary: issuedOrder.summary }));
    } catch (error) {
      setSubmitError(error.message);
      setRefresh((value) => value + 1);
    } finally {
      setCreating(false);
    }
  }

  return <div className="min-h-screen bg-[#F4F7F4] text-[#364B41]">
    <header className="bg-[#174B3B] text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <span className="text-lg font-bold">AvesPet</span>
        <Link className="text-sm font-medium underline underline-offset-4" para="/">Voltar ao painel</Link>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
      <h1 className="text-3xl font-bold tracking-tight text-[#183B2E] sm:text-4xl">Checkout</h1>
      <p className="mt-2 text-sm">Ambiente de teste com produtos fictícios e pagamento no Asaas Sandbox.</p>
      {loadError && <div role="alert" className={`${card} mt-5`}><p>{loadError}</p>
        <button className={`${action} mt-3`} type="button" onClick={() => setRefresh((value) => value + 1)}>Tentar novamente</button></div>}
      {busy && <p className="mt-5 text-sm" role="status">Atualizando pedido…</p>}
      {quote && <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="grid min-w-0 gap-5">
          {!order && <section className={card}>
            <h2 className="text-lg font-semibold text-[#183B2E]">Produtos</h2>
            {quote.products.map((product) => <label key={product.id} className="mt-4 flex items-center justify-between gap-2 text-sm">
              <span><strong className="block font-medium">{product.name}</strong>{money(product.unitCents)} por unidade</span>
              <select aria-label={`Quantidade de ${product.name}`} className="rounded-lg border border-[#C6D8CC] bg-white px-3 py-2"
                value={items.find((item) => item.id === product.id)?.quantity || 0}
                disabled={creating} onChange={(event) => setQuantity(product.id, Number(event.target.value))}>
                {Array.from({ length: 11 }, (_, count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>)}
          </section>}
          {!quote.hasCustomer && <PayerForm email={user.email} onSaved={() => setRefresh((value) => value + 1)} />}
          <fieldset className={card} disabled={Boolean(order) || creating}>
            <legend className="px-1 text-lg font-semibold text-[#183B2E]">Forma de pagamento</legend>
            {!quote.methods.length && !order && <p className="text-sm">Nenhum meio de pagamento está habilitado.</p>}
            <div className="grid gap-2 sm:grid-cols-3">
              {(order ? [order.method] : quote.methods).map((name) => <label key={name} className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${method === name ? "border-[#174B3B] bg-[#EEF7F0]" : "border-[#DCE7E0]"}`}>
                <input type="radio" name="paymentMethod" value={name} checked={method === name}
                  className="accent-[#174B3B]" onChange={() => setCart((current) => ({ ...current, method: name }))} />
                {methodNames[name]}
              </label>)}
            </div>
          </fieldset>
        </div>
        <section className={card} aria-label="Resumo e confirmação">
          <OrderSummary summary={quote.summary} />
          {order && <div className="mt-4 rounded-lg bg-[#EEF7F0] p-3 text-sm">
            <p>Pedido <strong className="break-all font-mono">{order.id}</strong></p>
            <p className="mt-1">{order.state === "issued" ? "Aguardando pagamento" : "Emissão pendente"}</p>
          </div>}
          {submitError && <p role="alert" className="mt-3 text-sm text-red-800">{submitError}</p>}
          {order?.invoiceUrl ? <a className={`${action} mt-4 block text-center`} href={order.invoiceUrl} target="_blank" rel="noopener noreferrer">Abrir pagamento no Asaas</a> :
            <button className={`${action} mt-4 w-full`} type="button" onClick={confirm}
              disabled={busy || creating || Boolean(loadError) || !quote.hasCustomer || !method || !quote.summary.items.length || (!order && !quote.methods.includes(method))}>
              {creating ? "Consultando o Asaas…" : order?.state === "issuing" ? "Consultar emissão" : "Confirmar pedido"}
            </button>}
          {order?.invoiceUrl && <button type="button" className="mt-3 min-h-11 w-full rounded-lg border border-[#C6D8CC] px-4 text-sm font-semibold text-[#174B3B]"
            onClick={() => { setQuote(null); setSubmitError(""); setCart(newCart()); }}>Novo pedido de teste</button>}
        </section>
      </div>}
    </main>
  </div>;
}
