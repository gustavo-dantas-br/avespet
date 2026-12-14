import React, { useEffect, useState } from "react";
import { Barcode, CalendarDays, CheckCircle2, CreditCard, Diamond, LockKeyhole, MapPin, ShieldCheck, Users } from "lucide-react";
import { Link } from "../../../publico/roteador";
import { CheckoutFrame, panel, primaryButton, secondaryButton } from "../../checkout/CheckoutFrame";
import { PayerForm } from "../../checkout/Checkout";
import { formatarAlcance } from "../config/alcance";
import { CampaignCardForm, CampaignPaymentInstructions } from "./CampaignPayment";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const steps = ["Pacote", "Pagamento", "Confirmação"];
const paymentMethods = [
  { key: "CREDIT_CARD", name: "Cartão de crédito", icon: CreditCard },
  { key: "PIX", name: "Pix", icon: Diamond },
  { key: "BOLETO", name: "Boleto", icon: Barcode },
];

function PaymentSelector({ available, selected, onChange, locked, busy }) {
  return <fieldset className="min-w-0">
    <legend className="mb-3 flex w-full items-center gap-2 border-t border-[#E0EBE3] pt-4 text-lg font-bold text-[#123C2E]">
      <CreditCard size={19} aria-hidden="true" /> Forma de pagamento
    </legend>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
      {paymentMethods.filter(({ key }) => available.includes(key)).map(({ key, name, icon: Icon }) => <button key={key} type="button"
        aria-pressed={selected === key} disabled={busy || locked && selected !== key} onClick={() => onChange(key)}
        className={"flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167342] disabled:opacity-50 " +
          (selected === key ? "border-[#2D9160] bg-[#E9F6EB] text-[#0C5636]" : "border-[#DDE8E0] bg-[#F5F8F6] text-[#395B49] hover:border-[#92BC9F]")}>
        <Icon size={21} aria-hidden="true" /> {name}
      </button>)}
    </div>
  </fieldset>;
}

function CampaignSummary({ order, confirmed }) {
  const radius = order.reachLabel || (order.radiusKm == null ? null : order.radiusKm > 0 ? "Até " + order.radiusKm + " km" : "Destaque no site Avespet");
  const estimate = Number.isInteger(order.reachMin) && order.reachMax >= order.reachMin && order.reachMax > 0;
  return <aside className={panel + " order-first self-start lg:sticky lg:top-5 lg:order-none"} aria-label="Resumo da campanha">
    <h2 className="subscription-serif text-2xl font-bold text-[#153D2D]">Resumo da campanha</h2>
    <div className="mt-4 flex items-center gap-3 border-b border-[#DFEBE2] pb-4">
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#DFF0E2]" aria-hidden="true">
        <img src="/avespet-ringneck-assinatura.webp" alt="" className="h-full w-full scale-125 object-cover object-top" />
      </span>
      <div className="min-w-0">
        <p className="break-words font-semibold text-[#1D4633]">{order.name}</p>
        <p className="mt-0.5 text-sm text-[#4D6758]">Pagamento único</p>
      </div>
    </div>
    <ul className="mt-4 space-y-2.5 text-sm text-[#345346]">
      {order.durationDays != null && <li className="flex gap-2"><CalendarDays size={17} className="shrink-0 text-[#136440]" aria-hidden="true" />{order.durationDays} dias de divulgação</li>}
      {radius && <li className="flex gap-2"><MapPin size={17} className="shrink-0 text-[#136440]" aria-hidden="true" />{radius}</li>}
      {estimate && <li className="rounded-xl bg-[#F0F8F1] px-3 py-2.5">
        <p className="flex items-center gap-2 text-xs font-semibold text-[#136440]"><Users size={16} aria-hidden="true" /> Pessoas alcançadas (estimativa)</p>
        <p className="subscription-serif mt-1 text-xl font-bold text-[#17392C]">{formatarAlcance({ min: order.reachMin, max: order.reachMax })}</p>
      </li>}
    </ul>
    {order.totalCents != null && <dl className="mt-5 border-t border-[#DFEBE2] pt-4">
      <dt className="font-semibold text-[#244B37]">{confirmed ? "Total pago" : "Total a pagar"}</dt>
      <dd className="subscription-serif mt-1 text-3xl font-bold text-[#10603F]">{money.format(order.totalCents / 100)}</dd>
    </dl>}
    <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#EBF6ED] p-3 text-sm text-[#315946]">
      <ShieldCheck size={20} className="shrink-0 text-[#12613D]" aria-hidden="true" /> Pagamento processado pelo Asaas
    </p>
  </aside>;
}

export default function CampaignCheckout({ order, user, available, hasCustomer, busy, loading, message,
  instructions, onPay, onVerify, onRefresh, request }) {
  const [method, setMethod] = useState("");
  const [details, setDetails] = useState(null);
  const payment = order?.payment;
  const issued = payment?.issuance === "issued";
  const secure = globalThis.isSecureContext;
  const defaultMethod = secure && available.includes("CREDIT_CARD") ? "CREDIT_CARD" : available.find((item) => item !== "CREDIT_CARD") || available[0];
  const selected = payment?.method || (available.includes(method) ? method : defaultMethod);
  const confirmed = order && ["paga", "em_execucao", "concluida"].includes(order.status) && !order.refundState && (!payment || payment.status === "paid");
  const awaiting = order?.status === "aguardando_pagamento" && (!issued || ["pending", "under_review", "overdue"].includes(payment.status));
  const canCharge = order?.payable && hasCustomer && available.includes(selected);
  const canShowCard = canCharge && selected === "CREDIT_CARD" && secure && (!issued || payment.status === "pending") && !payment?.cardInProgress;
  const needsDetails = Boolean(order?.payable && (!hasCustomer || canShowCard || !issued && selected !== "CREDIT_CARD"));

  useEffect(() => {
    if (!needsDetails || !order?.id || details) return;
    let active = true;
    request({ action: "checkout_details", orderId: order.id }).then((result) => {
      if (active) setDetails({ ...result.details, email: user.email || "" });
    }).catch(() => {
      if (active) setDetails({ email: user.email || "" });
    });
    return () => { active = false; };
  }, [details, needsDetails, order?.id, request, user.email]);

  const selector = <PaymentSelector available={available} selected={selected} onChange={setMethod} locked={Boolean(payment)} busy={busy} />;
  const total = order?.totalCents != null ? money.format(order.totalCents / 100) : "";
  const payTitle = total ? "Pagar " + total : "Pagar";

  return <CheckoutFrame stage={confirmed ? 3 : 2} steps={steps} backTo="/minhas-campanhas" backLabel="Voltar" decoration={false}>
    <div className="ui-sans mx-auto max-w-6xl pt-2 sm:pt-4">
      <header className="mb-5">
        <h1 className="subscription-serif text-3xl font-bold leading-tight text-[#113E2D] sm:text-4xl">
          {confirmed ? "Pagamento confirmado" : "Finalizar campanha"}
        </h1>
        <p className="mt-2 text-sm text-[#486356]">
          {confirmed ? "Acompanhe a revisão e as datas da divulgação em Minhas campanhas."
            : "Confira seus dados e escolha a forma de pagamento da divulgação."}
        </p>
      </header>
      {message && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{message}</p>}
      {!order && <section className={panel}>
        {loading && !message ? <p role="status">Carregando pedido…</p> : <p>Para abrir o checkout, selecione um pedido em <Link para="/minhas-campanhas" className="font-semibold underline">Minhas campanhas</Link>.</p>}
      </section>}

      {order && <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className={panel + " space-y-4"}>
          {confirmed ? <>
            <div className="flex items-start gap-3">
              <CheckCircle2 size={28} className="shrink-0 text-[#176942]" aria-hidden="true" />
              <div>
                <h2 className="subscription-serif text-xl font-bold text-[#173D2A]">
                  {order.status === "concluida" ? "Divulgação encerrada" : order.status === "em_execucao" ? "Divulgação em andamento" : "Campanha em análise"}
                </h2>
                <p className="mt-1 text-sm text-[#486356]">{order.status === "paga" ? "O prazo começa quando a equipe iniciar a divulgação." : order.name}</p>
              </div>
            </div>
            <Link para="/minhas-campanhas" className={primaryButton}>Minhas campanhas</Link>
          </> : <>
            {order.refundState && <p role="status" className="text-sm text-[#486356]">
              {order.refundState === "confirmed" ? "Pagamento estornado." : order.refundState === "requested" ? "Estorno em andamento." : "Consulte o estorno em Minhas campanhas."}
            </p>}
            {awaiting && payment?.cardInProgress && <p role="status" className="rounded-xl bg-[#EEF6F0] p-3 text-sm">Pagamento no cartão em processamento.</p>}
            {awaiting && payment?.status === "under_review" && <p role="status" className="rounded-xl bg-[#EEF6F0] p-3 text-sm">Pagamento em análise no Asaas.</p>}
            {awaiting && order.payable && !hasCustomer && (details
              ? <PayerForm email={user.email} defaults={details} className="min-w-0" onSaved={async (payer) => {
                setDetails((previous) => ({ ...previous, ...payer, email: user.email || "" }));
                await onRefresh();
              }} />
              : <p role="status" className="text-sm">Carregando dados do responsável…</p>)}
            {awaiting && canShowCard && (details
              ? <CampaignCardForm details={details} detailsHeading="Dados do responsável" busy={busy} buttonClass={primaryButton + " w-full"}
                paymentSelector={selector} submitLabel={payTitle} onSubmit={(card) => onPay(order, selected, card)} />
              : <p role="status" className="text-sm">Carregando dados do responsável…</p>)}
            {awaiting && canCharge && !issued && selected !== "CREDIT_CARD" && <>
              {details && <div>
                <h2 className="subscription-serif text-xl font-bold text-[#173D2A]">Dados do responsável</h2>
                <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                  {details.name && <div><dt className="font-semibold">Nome</dt><dd className="break-words">{details.name}</dd></div>}
                  {details.email && <div><dt className="font-semibold">E-mail</dt><dd className="break-all">{details.email}</dd></div>}
                </dl>
              </div>}
              {selector}
              <p className="text-sm text-[#486356]">{selected === "PIX" ? "Gere o QR Code e o código Pix para pagar." : "Gere a linha digitável para pagar o boleto."}</p>
              <button type="button" disabled={busy} className={primaryButton + " w-full"} onClick={() => onPay(order, selected)}>
                <LockKeyhole size={17} aria-hidden="true" /> {busy ? "Preparando…" : payment?.issuance === "issuing" ? "Consultar emissão" : (selected === "PIX" ? "Gerar Pix" : "Gerar boleto") + (total ? " · " + total : "")}
              </button>
            </>}
            {awaiting && canCharge && selected === "CREDIT_CARD" && !secure && <>
              {selector}
              <p role="status" className="text-sm">Abra o checkout em uma conexão segura para pagar com cartão.</p>
            </>}
            {awaiting && instructions && <CampaignPaymentInstructions instructions={instructions} buttonClass={primaryButton} />}
            {awaiting && issued && <button type="button" disabled={busy} onClick={() => onVerify(order.id)} className={secondaryButton}>
              {payment.method === "CREDIT_CARD" || instructions ? "Verificar pagamento" : payment.method === "PIX" ? "Ver Pix" : "Ver boleto"}
            </button>}
            {!order.payable && !issued && !order.refundState && <p className="text-sm">Consulte o estado deste pedido em Minhas campanhas.</p>}
            {!awaiting && !order.refundState && issued && <p className="text-sm">Acompanhe o estado da cobrança em Minhas campanhas.</p>}
            {!awaiting && <Link para="/minhas-campanhas" className={secondaryButton}>Minhas campanhas</Link>}
          </>}
        </section>
        <CampaignSummary order={order} confirmed={confirmed} />
      </div>}
    </div>
  </CheckoutFrame>;
}
