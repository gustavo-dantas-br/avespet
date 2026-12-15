import React, { useEffect, useState } from "react";
import { CalendarDays, Check, MapPin, Megaphone, Users } from "lucide-react";
import ReencontrosVitrine from "../../aves-perdidas/components/ReencontrosVitrine";
import { formatarAlcance } from "../config/alcance";
import { iniciarCompraCampanha, listarPacotesPublicos } from "../services/campanhasService";
import { CheckoutFrame, panel, primaryButton, secondaryButton } from "../../checkout/CheckoutFrame";
import { Link, navegar } from "../../../publico/roteador";
import { listarMinhasAvesPerdidas } from "../../aves-perdidas/services/avesPerdidasService";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const input = "mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#CCDCD3] bg-white px-3 text-sm text-[#183B2E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#18714B]";
const fields = [
  { key: "cidade", label: "Cidade de referência", limit: 80, autoComplete: "address-level2" },
  { key: "uf", label: "Estado (UF)", limit: 2, autoComplete: "address-level1" },
  { key: "areaAlvo", label: "Bairros ou cidades da divulgação", limit: 240, full: true, placeholder: "Ex.: Centro e bairros vizinhos" },
  { key: "nome", label: "Nome do responsável", limit: 100, autoComplete: "name" },
  { key: "whatsapp", label: "WhatsApp com DDD", limit: 20, autoComplete: "tel" },
];

function PackageCard({ item, selected, onSelect }) {
  const estimate = Number.isInteger(item.reach_min) && item.reach_max >= item.reach_min && item.reach_max > 0;
  const Icon = selected ? Check : null;
  return <label className={"relative flex min-w-0 cursor-pointer flex-col gap-3 rounded-2xl border p-4 shadow-[0_12px_30px_-26px_#24523991] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#176642] sm:p-5 " +
    (selected ? "border-[#258451] bg-[#EFF8F0]" : "border-[#DEEBE2] bg-white hover:border-[#A9CCB5]")}>
    <div className="flex items-start justify-between gap-3">
      <h2 className="subscription-serif break-words text-xl font-bold text-[#183C2C] sm:text-2xl">{item.name}</h2>
      <input type="radio" name="pacote" value={item.code} aria-label={item.name}
        className="mt-1 size-4 shrink-0 accent-[#0C6040]" checked={selected} onChange={onSelect} />
    </div>
    <div>
      <p className="subscription-serif text-3xl font-bold leading-none text-[#143729]">{money.format(item.price_cents / 100)}</p>
      <p className="mt-1 text-xs text-[#51665B]">Pagamento único</p>
    </div>
    {estimate && <div className="rounded-xl border border-[#CBE6D2] bg-[#F3FAF4] p-3">
      <p className="flex items-center gap-2 text-xs font-semibold text-[#196140]"><Users size={15} aria-hidden="true" /> Pessoas alcançadas (estimativa)</p>
      <p className="subscription-serif mt-0.5 text-xl font-bold text-[#17392C]">{formatarAlcance({ min: item.reach_min, max: item.reach_max })}</p>
      <p className="mt-0.5 text-xs text-[#51665B]">Faixa de planejamento, sem garantia de alcance.</p>
    </div>}
    <ul className="space-y-1.5 text-sm font-medium text-[#263F32]">
      <li className="flex gap-2"><CalendarDays size={17} className="shrink-0 text-[#0C7542]" aria-hidden="true" /> {item.duration_days} dias de divulgação</li>
      <li className="flex gap-2"><MapPin size={17} className="shrink-0 text-[#0C7542]" aria-hidden="true" /> {item.reach_label}</li>
    </ul>
    {item.description && <p className="text-sm leading-relaxed text-[#51665B]">{item.description}</p>}
    <span aria-hidden="true" className={"mt-auto flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold " +
      (selected ? "bg-[#0C6040] text-white" : "bg-[#E0F4E4] text-[#105437]")}>
      {Icon && <Icon size={16} />} {selected ? "Pacote selecionado" : "Escolher pacote"}
    </span>
  </label>;
}

export default function SolicitarCampanha({ userId, onEntrar }) {
  const query = new URLSearchParams(window.location.search);
  const [anuncioId, setAnuncioId] = useState(query.get("anuncio") || "");
  const [anuncios, setAnuncios] = useState(null);
  const [adError, setAdError] = useState(false);
  const [pacote, setPacote] = useState(query.get("pacote") || "cidade");
  const [form, setForm] = useState({});
  const [pacotes, setPacotes] = useState(null);
  const [catalogError, setCatalogError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [openOrder, setOpenOrder] = useState(null);
  const selected = pacotes?.find(({ code }) => code === pacote);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setAdError(false);
    listarMinhasAvesPerdidas(userId).then((rows) => {
      if (!active) return;
      const eligible = rows.filter((row) => ["aprovado", "pendente"].includes(row.status));
      setAnuncios(eligible);
      setAnuncioId((current) => eligible.some((row) => row.id === current) ? current : eligible.length === 1 ? eligible[0].id : "");
    }).catch(() => { if (active) setAdError(true); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    let active = true;
    listarPacotesPublicos().then((rows) => {
      if (!active) return;
      setPacotes(rows);
      if (rows.length) setPacote((current) => rows.some((item) => item.code === current) ? current : rows[0].code);
    }).catch(() => { if (active) setCatalogError(true); });
    return () => { active = false; };
  }, []);

  const ad = anuncios?.find((row) => row.id === anuncioId)?.data;
  const defaults = { cidade: ad?.cidade, uf: ad?.uf, nome: ad?.contatoNome, whatsapp: ad?.whatsapp, areaAlvo: ad?.bairro };
  const alterar = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function enviar(event) {
    event.preventDefault();
    if (loading || !userId || !anuncioId || !selected?.price_cents) return;
    setErro("");
    setOpenOrder(null);
    setLoading(true);
    try {
      const result = await iniciarCompraCampanha({ ...defaults, ...form, anuncioId, pacote, priceCents: selected.price_cents });
      if (result.code === "existing_order") setOpenOrder(result.orderId);
      else navegar("/checkout?pedido=" + encodeURIComponent(result.orderId));
    } catch (error) {
      setErro(error.message || "Não foi possível abrir o pagamento. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  const content = <div className="ui-sans mx-auto max-w-5xl text-[#29493A]">
    <header className="relative isolate mb-5 overflow-hidden rounded-[1.4rem] border border-[#E1EFE4] bg-gradient-to-br from-[#F7FBF8] to-[#E8F5E9] p-5 sm:py-8 sm:pl-8 sm:pr-48 lg:pr-60">
      <img src="/avespet-ringneck-assinatura.webp" alt="" className="pointer-events-none absolute -bottom-7 -right-2 -z-10 hidden h-60 w-56 -scale-x-100 object-contain object-bottom sm:block lg:h-72 lg:w-64" />
      <p className="text-xs font-bold uppercase tracking-wide text-[#176340]">Campanha de aves perdidas</p>
      <h1 className="subscription-serif mt-2 text-3xl font-bold leading-tight text-[#123E2D] sm:text-4xl lg:text-5xl">Divulgue sua ave perdida</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#456356] sm:text-base">Escolha um pacote para ampliar a divulgação do anúncio da sua ave.</p>
      <Link para="/aves-perdidas" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[#12613D] underline underline-offset-4">Cadastrar ou consultar um anúncio gratuito</Link>
    </header>

    <form className="space-y-5" onSubmit={enviar} aria-label="Contratar campanha">
      {catalogError && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">Não foi possível consultar os pacotes. Atualize a página para tentar novamente.</p>}
      {!pacotes && !catalogError && <p role="status" className="text-sm">Carregando pacotes de divulgação…</p>}
      {pacotes?.length === 0 && <p role="status" className={panel}>Nenhum pacote disponível para contratação no momento.</p>}
      {pacotes?.length > 0 && <>
        <fieldset className="min-w-0 border-0 p-0">
          <legend className="sr-only">Pacotes de divulgação</legend>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {pacotes.map((item) => <PackageCard key={item.code} item={item} selected={pacote === item.code} onSelect={() => { setPacote(item.code); setOpenOrder(null); setErro(""); }} />)}
          </div>
        </fieldset>
        <p className="flex gap-3 rounded-xl bg-[#E9F4EB] p-4 text-sm leading-relaxed text-[#355948]">
          <Megaphone size={20} className="mt-0.5 shrink-0 text-[#11633D]" aria-hidden="true" />
          Após o pagamento, a equipe revisa o anúncio. A duração do pacote começa quando a divulgação é iniciada.
        </p>
        {userId && <section className={panel} aria-labelledby="campaign-data">
          <h2 id="campaign-data" className="subscription-serif mb-4 text-2xl font-bold text-[#153E2C]">Dados da divulgação</h2>
          {adError && <p role="alert" className="text-sm text-rose-900">Não foi possível consultar seus anúncios. Atualize a página para tentar novamente.</p>}
          {!adError && !anuncios && <p role="status" className="text-sm">Carregando seus anúncios…</p>}
          {anuncios?.length === 0 && <p className="text-sm">Para contratar, cadastre sua ave em <Link para="/aves-perdidas" className="font-semibold underline">Aves perdidas</Link>.</p>}
          {anuncios?.length > 0 && <div className="grid gap-4 text-sm font-medium sm:grid-cols-2">
            <label className="sm:col-span-2">Anúncio da sua ave
              <select required className={input} value={anuncioId} onChange={(event) => {setAnuncioId(event.target.value);setForm({});setErro("");setOpenOrder(null);}}>
                <option value="">Selecione sua ave</option>
                {anuncios.map((anuncio) => <option key={anuncio.id} value={anuncio.id}>
                  {anuncio.data?.nomeAve || anuncio.data?.especie || "Minha ave"}{anuncio.status === "pendente" ? " (em análise)" : ""}
                </option>)}
              </select>
            </label>
            {anuncioId && <>
              {fields.map(({ key, label, limit, full, autoComplete, placeholder }) => <label key={key} className={full ? "sm:col-span-2" : undefined}>{label}
                <input className={input} required maxLength={limit} minLength={key === "uf" ? 2 : undefined} autoComplete={autoComplete}
                  type={key === "whatsapp" ? "tel" : "text"} value={form[key] ?? defaults[key] ?? ""} placeholder={placeholder}
                  onChange={(event) => alterar(key, key === "uf" ? event.target.value.toUpperCase() : event.target.value)} />
              </label>)}
              <label className="sm:col-span-2">Informações adicionais <span className="font-normal text-[#51665B]">(opcional)</span>
                <textarea className={input + " py-2.5"} rows={3} maxLength={1000} value={form.descricaoAve || ""}
                  onChange={(event) => alterar("descricaoAve", event.target.value)} />
              </label>
            </>}
          </div>}
        </section>}
        {erro && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{erro}</p>}
        {openOrder && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm">Já existe uma campanha para esta ave. <Link para={"/minhas-campanhas?pedido=" + encodeURIComponent(openOrder)} className="font-semibold underline">Abrir pedido</Link></p>}
        {userId ? <button type="submit" className={primaryButton + " w-full"} disabled={loading || !anuncioId || !selected?.price_cents}>
          {loading ? "Abrindo pagamento…" : selected ? "Continuar para pagamento · " + money.format(selected.price_cents / 100) : "Continuar para pagamento"}
        </button> : <button type="button" onClick={onEntrar} className={primaryButton + " w-full"}>Entrar para contratar</button>}
      </>}
    </form>
    {!userId && <div className="mt-10"><ReencontrosVitrine variant="campaign" /></div>}
  </div>;

  return userId ? <CheckoutFrame stage={1} steps={["Pacote", "Pagamento", "Confirmação"]} decoration={false}>{content}</CheckoutFrame>
    : <div className="bg-[#F6FAF7] px-4 py-5 sm:px-8 sm:py-8">{content}</div>;
}
