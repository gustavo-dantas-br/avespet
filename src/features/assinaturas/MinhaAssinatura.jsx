import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { PayerForm } from "../checkout/Checkout";
import { CampaignCardForm } from "../campanhas/pages/CampaignPayment";
import { money, panel, PlanSelection, PlanSummary, primaryButton, ReturnButton, secondaryButton, SubscriptionFrame } from "./SubscriptionViews";

const brDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const date = (value) => value ? brDate.format(new Date(value)) : "—";
const dueDate = (value) => value ? value.split("-").reverse().join("/") : "—";
const states = { pending: "Aguardando pagamento", active: "Ativa", past_due: "Pagamento em atraso", canceled: "Cancelada", expired: "Encerrada" };
const paymentStates = { pending: "Pendente", paid: "Paga", failed: "Recusada", overdue: "Vencida", refunded: "Estornada", disputed: "Em disputa", canceled: "Cancelada" };
const messages = {
  plan_change_not_applied: "A cobrança do período avançou antes da troca. O plano atual foi mantido.",
  payment_reversed: "O Asaas sinalizou uma reversão de pagamento. Verifique o histórico.",
  payment_after_cancel: "Uma cobrança está em revisão. Você pode acompanhar a situação no histórico.",
};

async function billing(action, body = {}) {
  const { data, error } = await supabase.functions.invoke("creator-billing", { body: { action, ...body } });
  if (error || data?.error) {
    const details = await error?.context?.json?.().catch(() => null);
    throw new Error(details?.error || data?.error || "Não foi possível consultar a assinatura.");
  }
  return data;
}

function useCheckoutDetails(needed, user) {
  const [details, setDetails] = useState(null);
  const loaded = details !== null;
  useEffect(() => {
    if (!needed || loaded) return;
    let current = true;
    billing("checkout_details").then((result) => {
      if (current) setDetails({ ...result.details, email: user.email });
    }).catch(() => {
      if (current) setDetails({ email: user.email });
    });
    return () => { current = false; };
  }, [loaded, needed, user.email]);
  return [details, setDetails];
}

function PaymentStep({ plan, changeOn, busy, onBack, children }) {
  return <div className="mx-auto mt-3 grid max-w-[1320px] gap-5 xl:grid-cols-[minmax(0,0.67fr)_minmax(0,1.65fr)_minmax(0,1fr)]">
    <div className="min-w-0 self-start xl:pr-3">
      <ReturnButton onClick={onBack} disabled={busy}>Voltar aos planos</ReturnButton>
      <h1 className="subscription-serif mt-3 max-w-[24ch] text-3xl font-bold leading-tight text-[#113E2D] xl:text-4xl">
        {changeOn ? "Agende sua troca de plano" : "Finalize sua assinatura"}
      </h1>
      <p className="mt-3 max-w-[36ch] text-sm leading-relaxed text-[#486356]">
        {changeOn
          ? "A troca está prevista para " + date(changeOn) + ". O novo plano fica disponível após a confirmação da próxima cobrança."
          : "Confira os dados do titular e informe o cartão para a cobrança mensal."}
      </p>
    </div>
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:col-span-2">
      <section className={panel}>{children}</section>
      <PlanSummary plan={plan} today={!changeOn} />
    </div>
  </div>;
}

function Confirmation({ confirmed, sub, plan, busy, onRefresh, onDone }) {
  const Icon = confirmed ? CheckCircle2 : Clock3;
  return <section className={panel + " mx-auto mt-8 max-w-xl text-center"}>
    <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#E6F3E9] text-[#126440]"><Icon size={30} aria-hidden="true" /></span>
    <h1 className="subscription-serif mt-4 text-3xl font-bold text-[#113E2D] sm:text-4xl">
      {confirmed ? "Assinatura confirmada" : "Aguardando confirmação"}
    </h1>
    <p className="mt-3 text-sm leading-relaxed text-[#486356]">
      {confirmed
        ? "Seu plano " + plan?.name + " foi ativado. Você já pode usar os módulos liberados."
        : "Recebemos sua contratação. Confira o status aqui enquanto o pagamento é processado."}
    </p>
    {confirmed && sub?.ends_at && <p className="mt-2 text-sm text-[#486356]">Próximo ciclo previsto para {date(sub.ends_at)}.</p>}
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      {!confirmed && <button type="button" disabled={busy} className={primaryButton} onClick={onRefresh}>Consultar pagamento</button>}
      <button type="button" className={confirmed ? primaryButton : secondaryButton} disabled={busy} onClick={onDone}>Ver minha assinatura</button>
    </div>
  </section>;
}

export default function MinhaAssinatura({ user }) {
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState(null);
  const [selecting, setSelecting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [cardAction, setCardAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    const next = await billing("list");
    setData(next);
    return next;
  }, []);
  useEffect(() => { load().catch((reason) => setError(reason.message)); }, [load]);

  const sub = data?.subscription;
  const terms = sub?.plan_snapshot;
  const history = data?.payments || [];
  const hasPaymentReview = history.some((payment) => Boolean(payment.review_reason));
  const options = data?.plans.filter((plan) => plan.price_cents > 0 && plan.id !== sub?.plan_id) || [];
  const confirmationPlan = terms || confirmation;
  const selectingPlan = !choice && !confirmation && !hasPaymentReview && options.length > 0 && (selecting || (data?.available && !sub));
  const canChange = sub?.status === "active" && sub.provider_state !== "inactive" && !sub.closing_reason && !sub.change_on &&
    sub.ends_at && Date.parse(sub.ends_at) > Date.now() && options.length > 0;
  const [billingDetails, setBillingDetails] = useCheckoutDetails(Boolean((choice && !sub) || cardAction), user);
  const upcoming = history.filter((item) => item.subscription_id === sub?.id && item.status === "pending")
    .sort((a, b) => a.cycle_on.localeCompare(b.cycle_on))[0];
  const futurePlan = sub && data.access?.plan_id && data.access.plan_id !== terms?.id
    ? history.find((item) => item.subscription_id === sub.id && item.status === "paid" && item.cycle_on > localDate.format())
    : null;
  const termsFor = (plan) => ({ planId: plan.id, priceCents: plan.price_cents, version: plan.updated_at, acceptRenewal: accepted });

  async function act(action, body, message) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await billing(action, body);
      if (action === "create") setConfirmation(choice);
      if (action !== "refresh") {
        setChoice(null);
        setSelecting(false);
        setAccepted(false);
        setCardAction(null);
      }
      await load();
      if (action !== "create" && !confirmation) setNotice(result.pending ? "Solicitação registrada. Atualize para acompanhar." : message);
    } catch (reason) {
      const next = await load().catch(() => null);
      if (action === "create" && next?.subscription) {
        setChoice(null);
        setAccepted(false);
      }
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  function refresh() {
    if (sub && !sub.closed_at) return act("refresh", { subscriptionId: sub.id }, "Assinatura atualizada.");
    setError("");
    return load().catch((reason) => setError(reason.message));
  }

  function selectPlan(plan) {
    setChoice(plan);
    setAccepted(false);
    setError("");
    setNotice("");
    window.scrollTo(0, 0);
  }

  function backFromPayment() {
    setChoice(null);
    setAccepted(false);
    setError("");
  }

  function startCard(mode, paymentId) {
    setCardAction({ mode, paymentId });
    setError("");
    setNotice("");
  }

  const renewal = (plan) => <label className="flex items-start gap-3 rounded-xl bg-[#F0F7F2] p-3 text-sm text-[#26463A]">
    <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[#126040]" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
    <span>Aceito a renovação automática de <strong>{money(plan.price_cents)}/mês</strong> no cartão.</span>
  </label>;

  const stage = confirmation ? 3 : choice ? 2 : selectingPlan ? 1 : null;
  return <SubscriptionFrame stage={stage}>
    {error && <p role="alert" className="mx-auto mb-3 max-w-4xl rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
    {notice && <p role="status" className="mx-auto mb-3 max-w-4xl rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {!data && !error && <p role="status" className="mx-auto max-w-4xl px-4 py-8 text-sm">Carregando assinatura…</p>}

    {confirmation && <Confirmation
      confirmed={sub?.status === "active" && history.some((item) => item.subscription_id === sub.id && item.status === "paid")}
      sub={sub} plan={confirmationPlan} busy={busy} onRefresh={refresh} onDone={() => setConfirmation(null)} />}

    {selectingPlan && <>
      {sub && <div className="mx-auto max-w-4xl"><ReturnButton onClick={() => setSelecting(false)}>Minha assinatura</ReturnButton></div>}
      <PlanSelection plans={options} busy={busy} changing={Boolean(sub)} onPick={selectPlan} />
    </>}

    {choice && <PaymentStep plan={choice} changeOn={sub?.ends_at} busy={busy} onBack={backFromPayment}>
      {sub ? <div className="space-y-5">
        <h2 className="subscription-serif text-2xl font-bold text-[#113E2D]">Condições da troca</h2>
        {renewal(choice)}
        <button type="button" className={primaryButton + " w-full"} disabled={busy || !accepted}
          onClick={() => act("change_plan", { subscriptionId: sub.id, ...termsFor(choice) })}>Agendar troca</button>
      </div> : !billingDetails ? <p role="status" className="text-sm">Carregando dados do cadastro…</p>
        : !data?.hasCustomer ? <PayerForm email={user.email} defaults={billingDetails} onSaved={async (payer) => {
          setBillingDetails((previous) => ({ ...previous, ...payer, email: user.email }));
          await load();
        }} />
          : <>
            {!globalThis.isSecureContext && <p role="alert" className="mb-4 text-sm text-rose-900">Abra a página por HTTPS para pagar com cartão.</p>}
            <CampaignCardForm details={billingDetails} busy={busy} canSubmit={accepted && globalThis.isSecureContext}
              buttonClass={primaryButton + " w-full"} submitLabel={"Assinar agora — " + money(choice.price_cents) + "/mês"}
              onSubmit={(card) => act("create", { ...termsFor(choice), card })}>
              {renewal(choice)}
            </CampaignCardForm>
          </>}
    </PaymentStep>}

    {!stage && data && <div className="mx-auto grid max-w-4xl gap-5 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="subscription-serif text-3xl font-bold text-[#113E2D] sm:text-4xl">Minha assinatura</h1>
        <button type="button" className={secondaryButton} onClick={refresh} disabled={busy}><RefreshCw size={16} aria-hidden="true" /> Atualizar</button>
      </div>
      <section className={panel}>
        <h2 className="subscription-serif text-2xl font-bold text-[#133D2B]">{data.access?.plan || "Gratuito"}</h2>
        {sub ? <div className="mt-3 space-y-2 text-sm">
          <p>{futurePlan ? data.access.plan : terms?.name} · {money(futurePlan ? data.access.price_cents : terms?.price_cents)} por mês</p>
          <p className="font-semibold">{sub.closed_at ? "Renovação cancelada" : sub.closing_reason ? "Encerramento em andamento" :
            sub.provider_state === "inactive" ? "Renovação suspensa" : states[sub.status]}</p>
          {sub.ends_at && <p>Período pago até {date(sub.ends_at)}</p>}
          {!sub.closing_reason && sub.provider_state !== "inactive" && upcoming && <p>Próxima cobrança em {dueDate(upcoming.cycle_on)}</p>}
          {!sub.closing_reason && sub.provider_state !== "inactive" && !upcoming && sub.ends_at && <p>Próximo ciclo previsto para {date(sub.ends_at)}</p>}
          {sub.status === "past_due" && !sub.closing_reason && <p>Carência de {sub.grace_days} dias após o fim do período pago.</p>}
          {!sub.closing_reason && sub.change_on && <p>Troca para {sub.change_snapshot?.name} em {dueDate(sub.change_on)} · {sub.change_synced ? "Agendada" : "Em conciliação"}</p>}
          {futurePlan && <p>{terms?.name} disponível a partir de {dueDate(futurePlan.cycle_on)}</p>}
          {sub.billing_issue && <p>{messages[sub.billing_issue] || "Estamos conferindo a situação da assinatura no Asaas."}</p>}
          {!sub.closing_reason && !sub.closed_at && <div className="flex flex-wrap gap-2 pt-3">
            {canChange && <button type="button" className={primaryButton} disabled={busy} onClick={() => setSelecting(true)}>Trocar de plano</button>}
            <button type="button" className={secondaryButton} disabled={busy || !sub.providerLinked} onClick={() => startCard("update_card")}>Atualizar cartão</button>
            <button type="button" className={secondaryButton} disabled={busy || !sub.providerLinked} onClick={() => {
              if (window.confirm("Cancelar a renovação? Você pode usar o plano até o fim do período pago.")) act("cancel", { subscriptionId: sub.id });
            }}>Cancelar renovação</button>
          </div>}
        </div> : <>
          {data.lastSubscription?.status === "expired" && <p className="mt-2 text-sm">A última assinatura foi encerrada.</p>}
          <p className="mt-2 text-sm">{hasPaymentReview ? "Uma cobrança está em revisão. Acompanhe a situação no histórico." :
            data.available ? "Nenhum plano pago está publicado no momento." : "A contratação de planos está indisponível para esta conta."}</p>
        </>}
      </section>
      {cardAction && sub && <section className={panel}>
        <h2 className="subscription-serif text-2xl font-bold text-[#133D2B]">
          {cardAction.mode === "update_card" ? "Atualizar cartão da assinatura" : "Regularizar pagamento"}
        </h2>
        <div className="mt-5">
          {billingDetails ? <CampaignCardForm details={billingDetails} busy={busy} canSubmit={globalThis.isSecureContext}
            buttonClass={primaryButton}
            submitLabel={cardAction.mode === "update_card" ? "Salvar novo cartão" : "Pagar cobrança"}
            onSubmit={(card) => act(cardAction.mode, { subscriptionId: sub.id, paymentId: cardAction.paymentId, card }, "Operação registrada no Asaas.")} />
            : <p role="status" className="text-sm">Carregando dados do cadastro…</p>}
        </div>
        <ReturnButton disabled={busy} onClick={() => setCardAction(null)}>Voltar</ReturnButton>
      </section>}
      {history.length > 0 && <section className={panel}>
        <h2 className="subscription-serif text-2xl font-bold text-[#133D2B]">Histórico de cobranças</h2>
        <ul className="mt-3 divide-y divide-[#DCE7E0]">{history.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span>{dueDate(item.cycle_on)} · {money(item.amount_cents)} · {item.review_reason ? "Em revisão" : paymentStates[item.status] || item.status}</span>
          {item.subscription_id === sub?.id && !sub.closing_reason && ["failed", "overdue"].includes(item.status) &&
            <button type="button" className={secondaryButton} disabled={busy || item.processing}
              onClick={() => startCard("recover_payment", item.id)}>{item.recoveryReview ? "Em revisão pelo suporte" :
                item.processing ? "Pagamento em conferência" : "Regularizar"}</button>}
        </li>)}</ul>
      </section>}
    </div>}
  </SubscriptionFrame>;
}
