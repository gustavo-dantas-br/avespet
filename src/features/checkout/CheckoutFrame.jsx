import React from "react";
import { ArrowLeft, Check, Feather } from "lucide-react";
import { Link } from "../../publico/roteador";
import "../assinaturas/assinatura.css";

export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0C6040] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#08492F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126C46] disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#BDD8C7] bg-white/80 px-4 py-2.5 text-sm font-semibold text-[#0D5036] transition hover:bg-[#EDF6EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126C46] disabled:cursor-not-allowed disabled:opacity-50";
export const panel = "min-w-0 rounded-[1.35rem] border border-[#DFEBE2] bg-white p-5 shadow-[0_10px_35px_-25px_#23523980] sm:p-7";

export function CheckoutFrame({
  stage, children, steps = ["Plano", "Pagamento", "Confirmação"],
  backTo = "/", backLabel = "Voltar ao painel", decoration = true,
}) {

  return <div className={`subscription-shell ${stage ? "subscription-shell--checkout" : ""}`}>
    {stage && decoration && <div aria-hidden="true" className="subscription-decoration" />}
    <header className="relative mx-auto grid max-w-[1440px] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-4 px-5 py-5 sm:px-8 lg:grid-cols-3">
      <Link para="/" className="subscription-serif col-start-1 row-start-1 inline-flex w-fit items-center gap-2 text-xl font-bold text-[#105437] sm:text-2xl" aria-label="Avespet, início">
        <Feather size={26} aria-hidden="true" /> Avespet
      </Link>
      <Link para={backTo} className={`${secondaryButton} col-start-2 row-start-1 justify-self-end whitespace-nowrap px-3 lg:col-start-3`}>
        <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
      </Link>
      {stage && <ol className="col-span-2 row-start-2 mx-auto flex w-full max-w-sm items-center justify-between lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-center" aria-label="Etapas da contratação">
        {steps.map((label, index) => <li key={label} aria-current={stage === index + 1 ? "step" : undefined}
          className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#52665B] sm:gap-2 sm:text-sm lg:[&:not(:last-child)]:after:mx-2 lg:[&:not(:last-child)]:after:h-px lg:[&:not(:last-child)]:after:w-8 lg:[&:not(:last-child)]:after:bg-[#CDDCD2]">
          <span className={`grid size-7 shrink-0 place-items-center rounded-full sm:size-8 ${stage >= index + 1 ? "bg-[#0F6142] text-white" : "bg-[#E7ECE8]"}`}>
            {stage > index + 1 ? <Check size={15} aria-hidden="true" /> : index + 1}
          </span>
          <span className={stage === index + 1 ? "text-[#0D5337]" : undefined}>{label}</span>
        </li>)}
      </ol>}
    </header>
    <main className="relative mx-auto max-w-[1440px] px-5 pb-12 sm:px-8">{children}</main>
  </div>;
}
