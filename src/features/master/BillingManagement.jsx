import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabaseClient";
import EntitlementsManagement from "./EntitlementsManagement";
const IACommercial = React.lazy(() => import("./IACommercial"));
const CampaignOrders = React.lazy(() => import("./CampaignOrders"));
const CampaignCatalog = React.lazy(() => import("./CampaignCatalog"));
const AsaasConnectionCheck = React.lazy(() => import("./AsaasConnectionCheck"));
const CreatorBillingManagement = React.lazy(() => import("./CreatorBillingManagement"));
import {
  BadgeCheck, Bird, Check, CircleDollarSign, Crown, Edit3, Infinity,
  Loader2, Plus, RefreshCw, Save, ShieldCheck, ToggleLeft, ToggleRight, X,
} from "lucide-react";

const FEATURE_LABELS = [
  ["basic_profile", "Perfil básico", "Cadastro e apresentação do criador"],
  ["basic_bird_management", "Gestão básica do plantel", "Cadastro e consulta das aves"],
  ["basic_ads", "Anúncios básicos", "Acesso aos recursos básicos de anúncios"],
  ["advanced_genetics", "Genética avançada", "Calculadora e recursos avançados de genética"],
  ["reproduction_management", "Gestão de reprodução", "Casais, posturas e acompanhamento reprodutivo"],
  ["financial_management", "Gestão financeira", "Controle financeiro do criatório"],
  ["after_sales", "Pós-venda", "Acompanhamento de clientes e vendas"],
  ["avespet_ia", "Avespet IA", "Conversação generativa, sujeita aos limites do servidor"],
];
const emptyPlan = () => ({
  code: "", name: "", description: "", benefits: "", price_reais: "0,00",
  billing_interval: "monthly", max_birds: "10",
  is_free: false, is_active: false, sort_order: 10,
  features: Object.fromEntries(FEATURE_LABELS.map(([key]) => [key, false])),
});
const money = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((Number(cents) || 0) / 100);
const intervalLabel = (value) => ({ monthly: "Mensal", yearly: "Anual", one_time: "Pagamento único" }[value] || value);
const inputClass = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#58799e] focus:ring-2 focus:ring-blue-50";

export default function BillingManagement() {
  const [activeTab, setActiveTab] = useState("catalog");
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyPlan);

  const load = useCallback(async () => {
    setLoading(true); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("master-manage-billing", { body: { action: "list_plans" } });
      if (invokeError || data?.error || !data?.success) throw new Error(data?.error || "Não foi possível carregar os planos.");
      setPlans(data.plans || []);
    } catch (err) {
      setError(err.message || "Não foi possível carregar os planos.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const activeCount = useMemo(() => plans.filter((plan) => plan.is_active).length, [plans]);
  const freeCount = useMemo(() => plans.filter((plan) => plan.is_free).length, [plans]);

  function startNew() { setEditingId(null); setForm(emptyPlan()); setError(""); setNotice(""); }
  function startEdit(plan) {
    setEditingId(plan.id);
    setForm({
      code: plan.code || "", name: plan.name || "", description: plan.description || "",
      benefits: (plan.benefits || []).join("\n"),
      price_reais: (plan.price_cents / 100).toFixed(2).replace(".",","),
      billing_interval: plan.billing_interval || "monthly",
      max_birds: plan.max_birds == null ? "" : String(plan.max_birds),
      is_free: Boolean(plan.is_free), is_active: Boolean(plan.is_active), sort_order: Number(plan.sort_order || 0),
      features: Object.fromEntries(FEATURE_LABELS.map(([key]) => [key, plan.features?.[key] === true])),
    });
    setError(""); setNotice("");
    document.getElementById("billing-plan-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updateField(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  function updateFeature(key, checked) {
    setForm((current) => ({ ...current, features: { ...current.features, [key]: checked } }));
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    const reais = form.price_reais.trim().replace(",",".");
    const price = form.code==="free"?0:/^\d+(\.\d{1,2})?$/.test(reais)?Math.round(Number(reais)*100):NaN;
    if (!Number.isSafeInteger(price) || (form.is_active && form.code!=="free" && price<=0)) {
      setError("Informe um preço válido para o plano."); setSaving(false); return;
    }
    const maxBirds = form.max_birds.trim() === "" ? null : Number(form.max_birds);
    if (maxBirds !== null && (!Number.isSafeInteger(maxBirds) || maxBirds < 0)) {
      setError("O limite de aves deve ser um número inteiro positivo ou ficar vazio para ilimitado."); setSaving(false); return;
    }
    const benefits = [...new Set(form.benefits.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))];
    if (benefits.length > 12 || benefits.some((item) => item.length > 120)) {
      setError("Informe até 12 benefícios de até 120 caracteres cada."); setSaving(false); return;
    }
    try {
      const payload = {
        action: "save_plan", ...(editingId ? { id: editingId } : {}),
        code: form.code, name: form.name, description: form.description, benefits,
        price_cents: price, billing_interval: "monthly",
        max_birds: maxBirds, is_free: form.code === "free", is_active: form.code === "free" || form.is_active,
        sort_order: Number(form.sort_order), features: form.features,
      };
      const { data, error: invokeError } = await supabase.functions.invoke("master-manage-billing", { body: payload });
      if (invokeError || data?.error || !data?.success) {
        const details=await invokeError?.context?.json?.().catch(()=>null);
        throw new Error(details?.error || data?.error || "Não foi possível salvar o plano.");
      }
      setNotice(editingId ? "Plano atualizado com sucesso." : "Plano criado com sucesso.");
      setEditingId(null); setForm(emptyPlan());
      await load();
    } catch (err) { setError(err.message || "Não foi possível salvar o plano."); }
    finally { setSaving(false); }
  }


  return (
    <section className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2" role="tablist" aria-label="Gestão de planos">
        <button type="button" role="tab" aria-selected={activeTab === "catalog"} onClick={() => setActiveTab("catalog")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "catalog" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Catálogo de planos</button>
        <button type="button" role="tab" aria-selected={activeTab === "subscriptions"} onClick={() => setActiveTab("subscriptions")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "subscriptions" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Assinaturas e piloto</button>
        <button type="button" role="tab" aria-selected={activeTab === "entitlements"} onClick={() => setActiveTab("entitlements")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "entitlements" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Permissões especiais</button>
        <button type="button" role="tab" aria-selected={activeTab === "ia"} onClick={()=>setActiveTab("ia")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "ia" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Avespet IA</button>
        <button type="button" role="tab" aria-selected={activeTab === "campaigns"} onClick={()=>setActiveTab("campaigns")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "campaigns" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Pacotes de divulgação</button>
        <button type="button" role="tab" aria-selected={activeTab === "orders"} onClick={()=>setActiveTab("orders")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "orders" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Pedidos de campanhas</button>
        <button type="button" role="tab" aria-selected={activeTab === "asaas"} onClick={()=>setActiveTab("asaas")} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === "asaas" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Integração Asaas</button>
      </div>
      <div role="tabpanel">
      {activeTab === "catalog" ? <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-amber-700">Gestão comercial</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">Planos e assinaturas</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">Configure os preços mensais, limites e recursos dos planos.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar</button>
      </div>

      {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border p-3.5 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between text-xs text-slate-500">Planos cadastrados <BadgeCheck size={17} /></div><p className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : plans.length}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between text-xs text-slate-500">Planos ativos <Check size={17} /></div><p className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : activeCount}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between text-xs text-slate-500">Planos gratuitos <Crown size={17} /></div><p className="mt-2 text-2xl font-bold text-slate-900">{loading ? "—" : freeCount}</p></div>
      </div>

      <div className="grid items-start gap-5 2xl:grid-cols-[1.05fr_.95fr]">
        <div className="space-y-3">
          <div className="flex items-center justify-between"><div><h2 className="font-semibold text-slate-800">Catálogo de planos</h2><p className="mt-1 text-xs text-slate-400">Planos cadastrados para a plataforma</p></div><button type="button" onClick={startNew} className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white hover:opacity-90" style={{ background: "#1d3553" }}><Plus size={15} /> Novo plano</button></div>
          {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400"><Loader2 className="mx-auto mb-2 animate-spin" />Carregando planos...</div> :
            plans.length ? plans.map((plan) => <article key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{plan.name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${plan.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{plan.is_active ? "Ativo" : "Inativo"}</span>{plan.is_free && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">Gratuito</span>}</div><p className="mt-1 text-xs text-slate-400">{plan.code} · {intervalLabel(plan.billing_interval)}</p></div>
                <div className="text-right"><p className="text-lg font-bold tabular-nums text-slate-900">{money(plan.price_cents)}</p><p className="text-[10px] text-slate-400">{plan.max_birds == null ? "Aves ilimitadas" : `Até ${plan.max_birds} aves`}</p></div>
              </div>
              {plan.description && <p className="mt-3 text-sm leading-5 text-slate-500">{plan.description}</p>}
              {plan.benefits?.length > 0 && <ul aria-label="Benefícios exibidos na assinatura" className="mt-3 space-y-1.5">
                {plan.benefits.map((benefit) => <li key={benefit} className="flex items-start gap-2 break-words text-sm text-slate-700">
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" /><span className="min-w-0">{benefit}</span>
                </li>)}
              </ul>}
              <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => startEdit(plan)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Edit3 size={13} /> Editar</button><span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">{plan.is_active ? "Disponível" : "Aguardando definição"}</span></div>
            </article>) : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Nenhum plano retornado. Verifique se a migração foi aplicada no banco.</div>}
        </div>

        <form id="billing-plan-form" onSubmit={save} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-700">Configuração</p><h2 className="mt-1 text-lg font-bold text-slate-900">{editingId ? "Editar plano" : "Cadastrar plano"}</h2><p className="mt-1 text-xs text-slate-400">Os recursos podem ser alterados pelo Master.</p></div>{editingId && <button type="button" onClick={startNew} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Cancelar edição"><X size={17} /></button>}</div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">Nome do plano<input className={inputClass} value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Ex.: Essencial" maxLength={80} required /></label>
            <label className="text-xs font-semibold text-slate-600">Código interno<input className={inputClass} value={form.code} onChange={(e) => updateField("code", e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))} placeholder="ex.: essencial" maxLength={40} required /></label>
            <label className="text-xs font-semibold text-slate-600">Preço mensal (R$)<input className={inputClass} value={form.code==="free"?"0,00":form.price_reais} readOnly={form.code==="free"} inputMode="decimal" onChange={(e)=>updateField("price_reais",e.target.value)} required /></label>
            <label className="text-xs font-semibold text-slate-600">Limite de aves<input className={inputClass} value={form.max_birds} onChange={(e) => updateField("max_birds", e.target.value.replace(/[^0-9]/g, ""))} placeholder="Vazio = ilimitado" inputMode="numeric" /><span className="mt-1 block text-[10px] font-normal text-slate-400">Deixe vazio para não limitar a quantidade.</span></label>
            <label className="text-xs font-semibold text-slate-600">Ordem de exibição<input className={inputClass} type="number" value={form.sort_order} onChange={(e) => updateField("sort_order", e.target.value)} /></label>
          </div>

          <label className="mt-4 block text-xs font-semibold text-slate-600">Descrição<textarea className={inputClass} rows={2} maxLength={500} value={form.description} onChange={(e) => updateField("description", e.target.value)} placeholder="Explique o que este plano oferece." /></label>
          <label className="mt-4 block text-xs font-semibold text-slate-600">Benefícios exibidos na assinatura
            <textarea className={inputClass} rows={4} value={form.benefits} onChange={(event) => updateField("benefits", event.target.value)}
              aria-describedby="plan-benefits-help" placeholder="Ex.: Acompanhamento de posturas" />
          </label>
          <p id="plan-benefits-help" className="mt-1 text-xs text-slate-600">Até 12 benefícios com 120 caracteres cada. Use uma linha por item, na ordem de exibição no plano.</p>

          <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <div className="mb-3 flex items-center gap-2"><ShieldCheck size={16} className="text-slate-500" /><h3 className="text-sm font-semibold text-slate-800">Recursos liberados</h3></div>
            <div className="space-y-3">{FEATURE_LABELS.map(([key, label, description]) => <label key={key} className="flex cursor-pointer items-start gap-3"><input type="checkbox" checked={Boolean(form.features[key])} onChange={(e) => updateFeature(key, e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#1d3553]" /><span className="min-w-0"><span className="block text-xs font-semibold text-slate-700">{label}</span><span className="mt-0.5 block text-[10px] leading-4 text-slate-400">{description}</span></span></label>)}</div>
          </div>

          <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
            {form.code==="free"?<p className="text-xs font-semibold text-slate-700">Plano gratuito principal</p>:<label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_active} onChange={(e)=>updateField("is_active",e.target.checked)} /> Publicar para o piloto
            </label>}
          </div>

          <button type="submit" disabled={saving} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60" style={{ background: "#1d3553" }}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{saving ? "Salvando..." : editingId ? "Salvar alterações" : "Cadastrar plano"}</button>
        </form>
      </div>

      </div> : activeTab === "subscriptions" ? <React.Suspense fallback={<p>Carregando assinaturas...</p>}><CreatorBillingManagement /></React.Suspense> : activeTab === "campaigns" ? <React.Suspense fallback={<p>Carregando catálogo...</p>}><CampaignCatalog /></React.Suspense> : activeTab === "orders" ? <React.Suspense fallback={<p>Carregando pedidos...</p>}><CampaignOrders /></React.Suspense> : activeTab === "ia" ? <React.Suspense fallback={<p>Carregando controle da IA...</p>}><IACommercial /></React.Suspense> : activeTab === "asaas" ? <React.Suspense fallback={<p>Carregando integração...</p>}><AsaasConnectionCheck /></React.Suspense> : <EntitlementsManagement />}
      </div>
    </section>
  );
}
