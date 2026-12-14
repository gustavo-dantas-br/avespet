import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../supabaseClient";
import { Link } from "../../../publico/roteador";
import { listarMinhasAvesPerdidas } from "../../aves-perdidas/services/avesPerdidasService";
import CampaignCheckout from "./CampaignCheckout";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const states = { solicitada: "Solicitada", em_orcamento: "Em orçamento", aguardando_pagamento: "Aguardando pagamento",
  paga: "Pago · Em análise", em_execucao: "Em execução", concluida: "Encerrada", cancelada: "Cancelada" };
const paymentStates = { pending: "Aguardando pagamento", paid: "Pagamento confirmado", under_review: "Pagamento em análise",
  overdue: "Pagamento vencido", canceled: "Cobrança cancelada", refunded: "Pagamento estornado", disputed: "Pagamento em revisão" };
const errors = { total_changed: "Confira o valor do pacote antes de tentar novamente.",
  customer_required: "Cadastre os dados do pagador para continuar.", not_payable: "O pedido ainda não está disponível para pagamento.",
  payment_locked: "Já existe uma tentativa com outro meio de pagamento. Confira a cobrança deste pedido.",
  payment_pending: "A emissão ainda está em processamento. Consulte novamente em instantes.",
  payment_review: "A cobrança precisa de revisão. Informe o número do pedido ao suporte.",
  payment_rejected: "O Asaas recusou a cobrança. Confira os dados do pagador.",
  method_unavailable: "Esse meio de pagamento está indisponível.", review_unavailable: "Este pedido não aguarda uma resposta.",
  invalid_card: "Confira os dados do cartão e do titular.",
  not_found: "Este pedido não está disponível para sua conta.",
  card_declined: "O cartão foi recusado. Confira os dados ou use outro cartão.",
  payment_details_unavailable: "Os dados para pagamento ainda não estão disponíveis. Consulte novamente em instantes." };

const actionClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174B3B] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";

async function commerce(body) {
  const { data, error } = await supabase.functions.invoke("campaign-checkout", { body });
  if (!error && data) return data;
  const details = typeof error?.context?.json === "function" ? await error.context.json().catch(() => null) : null;
  throw new Error(errors[details?.code] ?? "Não foi possível concluir agora. Tente novamente.");
}

function CampaignOrder({ order, sending, onReply }) {
  const [note, setNote] = useState("");
  const payment = order.payment;
  const issued = payment?.issuance === "issued";
  const awaiting = order.status === "aguardando_pagamento" && (!issued || ["pending","under_review","overdue"].includes(payment.status));

  return <article className="min-w-0 rounded-2xl border border-[#DCE7E0] bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-semibold text-[#183B2E]">{order.name}</h2>
      <span className="rounded-full bg-[#EEF6F0] px-3 py-1 text-xs font-semibold text-[#174B3B]">
        {order.refundState === "requested" ? "Estorno em andamento" : order.refundState === "confirmed" ? "Cancelada · Estornada"
          : order.status === "paga" && order.reviewNote && !order.reviewReply ? "Aguardando ajustes" : states[order.status] ?? order.status}
      </span>
    </div>
    <p className="mt-2 break-all text-xs text-[#526A5B]">Pedido {order.id}</p>
    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {order.durationDays != null && <div><dt>Duração</dt><dd className="font-semibold">{order.durationDays} dias</dd></div>}
      {order.radiusKm != null && <div><dt>Alcance</dt><dd className="font-semibold">{order.radiusKm ? `Até ${order.radiusKm} km` : "No site AvesPet"}</dd></div>}
      {order.totalCents != null && <div><dt>Valor do pedido</dt><dd className="font-semibold">{money.format(order.totalCents / 100)}</dd></div>}
      {order.startedAt && <div><dt>Início</dt><dd className="font-semibold">{date.format(new Date(order.startedAt))}</dd></div>}
      {order.endsAt && <div><dt>Término</dt><dd className="font-semibold">{date.format(new Date(order.endsAt))}</dd></div>}
    </dl>
    {payment && <p role="status" className="mt-4 text-sm font-semibold">
      {payment.cardInProgress ? "Pagamento no cartão em processamento" : payment.issuance === "issuing" ? "Emissão em processamento" : paymentStates[payment.status]}
    </p>}
    {awaiting && (order.payable || issued) && <Link para={`/checkout?pedido=${encodeURIComponent(order.id)}`}
      className={`${actionClass} mt-4`}>Abrir checkout</Link>}
    {order.refundState === "requested" && order.refundUrl && <a href={order.refundUrl} target="_blank" rel="noopener noreferrer" className={`${actionClass} mt-4`}>
      Preencher dados para estorno no Asaas
    </a>}
    {order.status === "paga" && order.refundState !== "requested" && order.reviewNote && <section className="mt-4 rounded-xl bg-[#EEF6F0] p-4 text-sm">
      <p className="font-semibold">Ajustes solicitados</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{order.reviewNote}</p>
      {order.reviewReply ? <p className="mt-3 whitespace-pre-wrap break-words">Sua resposta: {order.reviewReply}</p>
        : <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); onReply(order.id, note); }}>
          <label className="font-medium">Sua resposta
            <textarea className="mt-1 block w-full rounded-lg border border-[#C6D8CC] p-2" minLength={5} maxLength={1000} required value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <button disabled={sending} className={`${actionClass} justify-self-start`}>Enviar resposta</button>
        </form>}
    </section>}
    {order.status === "concluida" && (order.reach != null || order.impressions != null) && <p className="mt-4 text-sm">
      {[order.reach != null && `Pessoas alcançadas: ${order.reach.toLocaleString("pt-BR")}`,
        order.impressions != null && `Impressões: ${order.impressions.toLocaleString("pt-BR")}`].filter(Boolean).join(" · ")}
    </p>}
  </article>;
}

export default function MinhasCampanhas({ user, checkout = false }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [instructions, setInstructions] = useState(null);
  const selectedId = new URLSearchParams(window.location.search).get("pedido");

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const campaigns = await commerce({ action: "list", ...(checkout && selectedId && { orderId: selectedId }) });
      const ads = !checkout && campaigns.orders.length === 0 ? await listarMinhasAvesPerdidas(user.id).catch(() => []) : [];
      const eligibleAds = ads.filter(({ status }) => status === "aprovado" || status === "pendente");
      setData({ ...campaigns, eligibleAds });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }, [checkout, selectedId, user.id]);

  useEffect(() => { load(); }, [load]);

  async function pay(order, method, card) {
    if (busy || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      const result = await commerce({ action: "pay", orderId: order.id, method, totalCents: order.totalCents, ...(card && { card }) });
      setInstructions(result.instructions || null);
    } catch (error) {
      setMessage(error.message);
    } finally {
      await load();
      setSubmitting(false);
    }
  }

  async function verifyPayment(orderId) {
    if (busy || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      const result = await commerce({ action: "details", orderId });
      setInstructions(result.instructions || null);
    } catch (error) {
      setMessage(error.message);
    } finally {
      await load();
      setSubmitting(false);
    }
  }

  async function reply(orderId, note) {
    if (busy || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      await commerce({ action: "review_reply", orderId, note });
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  const orders = data?.orders ?? [];
  const selected = orders.find((order) => order.id === selectedId);
  if (checkout) return <CampaignCheckout key={selectedId} user={user} order={selected} available={data?.methods ?? []}
    hasCustomer={data?.hasCustomer} busy={busy || submitting} loading={!data && !message} message={message}
    instructions={instructions} onPay={pay} onVerify={verifyPayment} onRefresh={load} request={commerce} />;

  return <div className="min-h-screen bg-[#F4F7F4] text-[#364B41]">
    <header className="bg-[#174B3B] text-white"><div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link para="/" className="text-sm font-semibold">AvesPet · Meu painel</Link>
      <Link para="/campanha-ave-perdida" className="text-sm font-medium underline underline-offset-4">Solicitar divulgação</Link>
    </div></header>
    <main className="mx-auto grid max-w-4xl gap-5 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-[#183B2E]">Minhas campanhas</h1>
          {user.email && <p className="mt-1 break-all text-sm text-[#526A5B]">{user.email}</p>}
        </div>
        <button type="button" disabled={busy || submitting} onClick={() => { setMessage(""); load(); }}
          className="min-h-11 rounded-xl border border-[#C6D8CC] bg-white px-4 text-sm font-semibold">Atualizar</button>
      </div>
      {busy && <p role="status" className="text-sm">Atualizando campanhas…</p>}
      {message && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{message}</p>}
      {data && data.orders.length === 0 && <section className="rounded-2xl border border-[#DCE7E0] bg-white p-5">
        <p className="text-sm">Você ainda não tem pedidos de campanha.</p>
        {data.eligibleAds.length > 0 ? <ul className="mt-3 divide-y divide-[#DCE7E0]">
          {data.eligibleAds.map((ad) => <li key={ad.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words font-semibold text-[#183B2E]">{ad.data?.nomeAve || "Minha ave"}</p>
              <p className="text-sm text-[#526A5B]">{ad.status === "pendente" ? "Anúncio em análise" : "Anúncio publicado"}</p>
            </div>
            <Link para={`/campanha-ave-perdida?anuncio=${encodeURIComponent(ad.id)}`} className={actionClass}>Escolher campanha</Link>
          </li>)}
        </ul> : <Link para="/campanha-ave-perdida" className={`${actionClass} mt-3`}>Solicitar divulgação</Link>}
      </section>}
      {orders.map((order) => <CampaignOrder key={order.id} order={order} sending={busy || submitting} onReply={reply} />)}
    </main>
  </div>;
}
