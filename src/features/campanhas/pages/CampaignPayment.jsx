import React, { useEffect, useId, useState } from "react";
import { CreditCard, Home, LockKeyhole, Search, UserRound } from "lucide-react";

const field = "mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#CCDCD3] bg-white px-3 font-normal text-[#183B2E] outline-none placeholder:text-[#667970] focus:border-[#18714B] focus:ring-2 focus:ring-[#18714B]/20";
const digits = (value) => String(value ?? "").replace(/\D/g, "").slice(0, 8);
const addressFields = [
  { key: "street", responseKey: "logradouro", label: "Logradouro", autoComplete: "billing address-line1", length: 120, className: "sm:col-span-2" },
  { key: "district", responseKey: "bairro", label: "Bairro", autoComplete: "billing address-level3", length: 80 },
  { key: "city", responseKey: "localidade", label: "Cidade", autoComplete: "billing address-level2", length: 80 },
  { key: "state", responseKey: "uf", label: "UF", autoComplete: "billing address-level1", length: 2 },
];

function BillingAddressFields({ defaults, showComplement }) {
  const initialCep = digits(defaults?.postalCode);
  const initialComplete = addressFields.every(({ key }) => defaults?.[key]);
  const [cep, setCep] = useState(initialCep);
  const [address, setAddress] = useState(() => Object.fromEntries(
    addressFields.filter(({ key }) => defaults?.[key]).map(({ key }) => [key, defaults[key]]),
  ));
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const [status, setStatus] = useState(initialCep.length === 8 && !initialComplete ? "Consultando CEP…" : "");
  const statusId = useId();

  useEffect(() => {
    if (cep.length !== 8 || (!lookupAttempt && cep === initialCep && initialComplete)) return;

    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), 5000);
    let current = true;

    async function lookup() {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
          signal: request.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (!response.ok) throw new Error("CEP lookup failed");
        const result = await response.json();
        if (!current) return;
        if (result.erro === true || result.erro === "true") {
          setStatus("CEP não encontrado. Confira o CEP ou preencha o endereço manualmente.");
          return;
        }
        if (typeof result.cep !== "string" || result.cep.replace(/\D/g, "") !== cep) {
          throw new Error("Unexpected CEP lookup result");
        }
        setAddress((previous) => {
          const filled = { ...previous };
          for (const { key, responseKey, length } of addressFields) {
            if (!(key in previous) && typeof result[responseKey] === "string") {
              filled[key] = result[responseKey].slice(0, length);
            }
          }
          return filled;
        });
        setStatus("Endereço encontrado. Confira os dados de cobrança.");
      } catch {
        if (current) setStatus("Não foi possível consultar o CEP. Você pode preencher o endereço manualmente.");
      } finally {
        window.clearTimeout(timeout);
      }
    }

    lookup();
    return () => {
      current = false;
      window.clearTimeout(timeout);
      request.abort();
    };
  }, [cep, initialCep, initialComplete, lookupAttempt]);

  function changeCep(event) {
    const next = digits(event.target.value);
    if (next === cep) return;
    if (cep.length === 8) setAddress({});
    setStatus(next.length === 8 ? "Consultando CEP…" : "");
    setLookupAttempt((value) => value + 1);
    setCep(next);
  }

  return <>
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1">CEP de cobrança
        <input className={field} name="postalCode" inputMode="numeric" autoComplete="billing postal-code"
          value={cep.replace(/^(\d{5})(\d)/, "$1-$2")} onChange={changeCep} maxLength={9} placeholder="00000-000"
          pattern="[0-9]{5}-?[0-9]{3}" aria-describedby={statusId} required />
      </label>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg border border-[#D1E5D7] bg-[#ECF6EF] text-[#176342] hover:bg-[#DCEFE2] disabled:opacity-50"
        aria-label="Consultar CEP" disabled={cep.length !== 8 || status === "Consultando CEP…"} onClick={() => {
          setStatus("Consultando CEP…");
          setLookupAttempt((value) => value + 1);
        }}><Search size={18} aria-hidden="true" /></button>
    </div>
    <label>Número do endereço
      <input className={field} name="addressNumber" maxLength={20} defaultValue={defaults?.number} required />
    </label>
    <p id={statusId} role="status" className={`text-xs text-[#3B5549] sm:col-span-2 ${status ? "" : "sr-only"}`}>{status}</p>
    {addressFields.map(({ key, label, autoComplete, length, className }) => <label key={key} className={className}>{label}
      <input className={field} autoComplete={autoComplete} maxLength={length}
        value={address[key] ?? ""} onChange={(event) => {
          const value = event.target.value;
          setAddress((previous) => ({ ...previous, [key]: value }));
        }} />
    </label>)}
    {showComplement && <label>Complemento <span className="font-normal text-[#567063]">(opcional)</span>
      <input className={field} name="addressComplement" autoComplete="billing address-line2" maxLength={120} defaultValue={defaults?.complement} />
    </label>}
  </>;
}

export function CampaignCardForm({
  busy, onSubmit, buttonClass, submitLabel = "Pagar com cartão", canSubmit = true, details,
  detailsHeading = "Dados do titular", paymentSelector, children,
}) {
  function submit(event) {
    event.preventDefault();
    if (busy || !canSubmit) return;
    const form = event.currentTarget;
    const card = Object.fromEntries(new FormData(form));
    form.elements.namedItem("number").value = "";
    form.elements.namedItem("ccv").value = "";
    onSubmit(card);
  }

  const layout = "grid min-w-0 gap-3 sm:grid-cols-2";
  const legend = "mb-3 flex items-center gap-2 text-lg font-bold text-[#123C2E]";

  return <form className={`space-y-5 text-sm font-medium text-[#26463A] ${details ? "" : "mt-4 rounded-xl border border-[#DCE7E0] p-4"}`} onSubmit={submit}>
    <fieldset className={layout}>
      {details && <legend className={legend}><UserRound size={19} aria-hidden="true" /> {detailsHeading}</legend>}
      {details && <label>Nome completo
        <input className={field} name="payerName" autoComplete="name" defaultValue={details.name} maxLength={100} required />
      </label>}
      <label>CPF ou CNPJ do titular
        <input className={field} name="cpfCnpj" maxLength={18} defaultValue={details?.cpfCnpj} required />
      </label>
      {details && <label>E-mail da conta
        <input className={`${field} bg-[#F3F7F4]`} type="email" autoComplete="email" value={details.email} readOnly />
      </label>}
      <label>Celular com DDD
        <input className={field} name="mobilePhone" type="tel" autoComplete="tel-national" maxLength={19} defaultValue={details?.mobilePhone} required />
      </label>
    </fieldset>
    <fieldset className={layout}>
      {details && <legend className={`${legend} w-full border-t border-[#E0EBE3] pt-4`}><Home size={19} aria-hidden="true" /> Endereço de cobrança</legend>}
      <BillingAddressFields defaults={details?.address} showComplement={Boolean(details)} />
    </fieldset>
    {paymentSelector}
    <fieldset className={layout}>
      {!paymentSelector && <legend className={`${legend} w-full border-t border-[#E0EBE3] pt-4`}><CreditCard size={19} aria-hidden="true" /> Cartão de crédito</legend>}
      <label className="sm:col-span-2">Número do cartão
        <input className={field} name="number" inputMode="numeric" autoComplete="cc-number" maxLength={23} required />
      </label>
      <label className="sm:col-span-2">Nome no cartão
        <input className={field} name="holderName" autoComplete="cc-name" defaultValue={details?.name} maxLength={100} required />
      </label>
      <label>Mês de validade
        <input className={field} name="expiryMonth" inputMode="numeric" autoComplete="cc-exp-month" maxLength={2} placeholder="MM" required />
      </label>
      <label>Ano de validade
        <input className={field} name="expiryYear" inputMode="numeric" autoComplete="cc-exp-year" maxLength={4} placeholder="AAAA" required />
      </label>
      <label>Código de segurança
        <input className={field} name="ccv" type="password" inputMode="numeric" autoComplete="off" maxLength={4} required />
      </label>
    </fieldset>
    {children}
    <button type="submit" className={buttonClass} disabled={busy || !canSubmit}>
      {details && <LockKeyhole size={17} aria-hidden="true" />}
      {busy ? "Processando…" : submitLabel}
    </button>
  </form>;
}

export function CampaignPaymentInstructions({ instructions, buttonClass }) {
  const [copied, setCopied] = useState("");
  const pix = instructions.method === "PIX";
  const value = pix ? instructions.payload : instructions.line;
  const label = pix ? "Pix copia e cola" : "Linha digitável do boleto";
  const deadline = pix ? instructions.expiresAt : instructions.dueDate;

  return <section className="mt-4 space-y-3 rounded-xl bg-[#EEF6F0] p-4 text-sm">
    <p className="font-semibold text-[#183B2E]">{pix ? "Pague via Pix" : "Pague o boleto"}</p>
    <p>{pix ? "Escaneie o QR Code ou copie o código para pagar no app do seu banco." : "Copie a linha digitável para pagar no app do seu banco."}</p>
    {pix && <img className="h-44 w-44 rounded-lg bg-white p-2" src={`data:image/png;base64,${instructions.encodedImage}`} alt="QR Code Pix da campanha" />}
    {deadline && <p>{pix ? "Validade do código" : "Vencimento"} {String(deadline).replace(/^(\d{4})-(\d{2})-(\d{2})T?/, "$3/$2/$1 ")}</p>}
    <label className="block font-medium">{label}
      <textarea rows={pix ? 3 : 2} className={`${field} resize-none break-all py-2 font-mono text-xs`} readOnly value={value}
        onFocus={(event) => event.currentTarget.select()} />
    </label>
    <button type="button" className={buttonClass} onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setCopied("Código copiado.");
      } catch {
        setCopied("Selecione e copie o código acima.");
      }
    }}>{pix ? "Copiar código Pix" : "Copiar linha digitável"}</button>
    <p role="status">{copied}</p>
  </section>;
}
