import React from "react";
import { ArrowLeft, CalendarCheck, Check, ShieldCheck, Zap } from "lucide-react";
import { CheckoutFrame, primaryButton, secondaryButton, panel } from "../checkout/CheckoutFrame";

export { CheckoutFrame as SubscriptionFrame, primaryButton, secondaryButton, panel };

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const money = (cents) => currency.format((cents ?? 0) / 100);
const features = [
  ["basic_profile", "Perfil do criador"],
  ["basic_bird_management", "Gestão do plantel"],
  ["basic_ads", "Anúncios de aves"],
  ["advanced_genetics", "Genética avançada"],
  ["reproduction_management", "Gestão de reprodução"],
  ["financial_management", "Gestão financeira"],
  ["after_sales", "Pós-venda"],
  ["avespet_ia", "Avespet IA"],
];
const birdLimit = (plan) => plan.max_birds === null ? "Aves ilimitadas" : `Até ${plan.max_birds} aves no plantel`;

export function TrustNotes() {
  const notes = [
    [ShieldCheck, "Pagamento processado pelo Asaas"],
    [Zap, "Acesso após a confirmação"],
    [CalendarCheck, "Cancele a renovação quando quiser"],
  ];
  return <ul className="mx-auto mt-7 flex max-w-4xl flex-wrap justify-center gap-x-6 gap-y-3 text-sm font-medium text-[#315747]">
    {notes.map(([Icon, label]) => <li key={label} className="flex items-center gap-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#E7F3E9] text-[#176541]"><Icon size={19} aria-hidden="true" /></span>
      {label}
    </li>)}
  </ul>;
}

function Benefits({ plan }) {
  const benefits = plan.benefits?.length ? plan.benefits : features.filter(([key]) => plan.features?.[key]).map(([, label]) => label);
  if (!benefits.length) return null;
  return <ul className="space-y-2 border-t border-[#D9E8DD] pt-4 text-sm font-medium text-[#264B39]">
    {benefits.map((benefit) => <li key={benefit} className="flex min-w-0 items-start gap-2.5">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#E1F1E3] text-[#137340]"><Check size={14} strokeWidth={2.75} aria-hidden="true" /></span>
      <span className="min-w-0 break-words">{benefit}</span>
    </li>)}
  </ul>;
}

export function PlanSelection({ plans, onPick, changing, busy }) {
  return <>
    <div className="mx-auto max-w-3xl py-6 text-center sm:py-9">
      <h1 className="subscription-serif text-3xl font-bold leading-tight text-[#113E2D] sm:text-5xl">
        {changing ? "Escolha seu próximo plano" : "Escolha o plano ideal para o seu criatório"}
      </h1>
      <p className="mt-3 text-base text-[#4A6457]">
        {changing ? "A troca entra em vigor no próximo ciclo, após a confirmação do pagamento."
          : "Compare os benefícios, os módulos e o limite de aves de cada plano mensal."}
      </p>
    </div>
    <div className={`mx-auto grid gap-4 ${plans.length > 1 ? "max-w-4xl md:grid-cols-2" : "max-w-md"}`}>
      {plans.map((plan) => {
        const highlight = plan.code === "profissional";
        return <article key={plan.id} className={`flex min-w-0 flex-col gap-5 rounded-[1.4rem] border p-6 shadow-[0_10px_35px_-25px_#23523990] sm:p-8 ${highlight ? "border-[#49916A] bg-[#F1F8F0]" : "border-[#DFEBE2] bg-white"}`}>
          <div>
            <h2 className="subscription-serif break-words text-3xl font-bold text-[#133D2B]">{plan.name}</h2>
            {plan.description && <p className="mt-2 break-words text-sm leading-relaxed text-[#4A6457]">{plan.description}</p>}
          </div>
          <div>
            <p className="text-3xl font-bold tracking-tight text-[#173E2E] sm:text-4xl">{money(plan.price_cents)}
              <span className="ml-1 text-sm font-medium tracking-normal text-[#517061]">/mês</span>
            </p>
            <p className="mt-1.5 text-sm text-[#4A6457]">{birdLimit(plan)}</p>
          </div>
          <Benefits plan={plan} />
          <button type="button" disabled={busy} className={`${highlight ? primaryButton : secondaryButton} mt-auto w-full`} onClick={() => onPick(plan)}>
            Selecionar plano
          </button>
        </article>;
      })}
    </div>
    <TrustNotes />
  </>;
}

export function PlanSummary({ plan, today = true }) {
  return <aside className={`${panel} self-start lg:sticky lg:top-5`} aria-label="Resumo da assinatura">
    <h2 className="subscription-serif text-2xl font-bold text-[#133D2B]">Resumo da assinatura</h2>
    <div className="mt-5 flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="break-words text-base font-semibold text-[#213E30]">{plan.name}</p>
        {Number.isFinite(plan.max_birds) || plan.max_birds === null ? <p className="mt-1 text-[#4D6758]">{birdLimit(plan)}</p> : null}
      </div>
      <p className="shrink-0 font-semibold text-[#234C38]">{money(plan.price_cents)}/mês</p>
    </div>
    <dl className="my-5 border-t border-[#DFEBE2] pt-4">
      <div className="flex items-center justify-between gap-3">
        <dt className="font-semibold text-[#213E30]">{today ? "Total hoje" : "Valor mensal"}</dt>
        <dd className="text-2xl font-bold text-[#105C3F]">{money(plan.price_cents)}</dd>
      </div>
    </dl>
    <Benefits plan={plan} />
  </aside>;
}

export function ReturnButton({ onClick, disabled, children }) {
  return <button type="button" disabled={disabled} onClick={onClick}
    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#125B3D] hover:underline disabled:opacity-50">
    <ArrowLeft size={17} aria-hidden="true" /> {children}
  </button>;
}
