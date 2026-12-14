import React, { useEffect, useState } from "react";
import { supabase } from "../../supabaseClient";

const field="rounded-lg border border-slate-300 bg-white px-3 py-2";
const button="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const states={pending:"Aguardando pagamento",active:"Ativa",past_due:"Atrasada",canceled:"Cancelada",expired:"Encerrada"};
const notices={pending:"Pendente",preview:"Prévia",sent:"Aceito pelo provedor",delivered:"Entregue",failed:"Falhou",
  sending:"Em envio",review:"Requer conferência"};
const issues={enrollment_pending:"Contratação em conciliação",reconciliation_pending:"Conciliação pendente",
  verify_cycle_amount:"Valor do ciclo em revisão",duplicate_cycle:"Cobranças do ciclo em revisão",
  plan_change_not_applied:"Troca de plano não aplicada",payment_reversed:"Pagamento revertido",
  payment_after_cancel:"Pagamento após cancelamento em revisão",checkout_refused:"Contratação recusada"};
const date=(value)=>value?new Date(value).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—";
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});

async function request(action, values={}) {
  const {data,error}=await supabase.functions.invoke("master-manage-billing",{body:{action,...values}});
  if (error || !data?.success) {
    const details=await error?.context?.json?.().catch(()=>null);
    throw new Error(details?.error || "Não foi possível concluir a operação.");
  }
  return data;
}

export default function CreatorBillingManagement(){
  const [overview,setOverview]=useState(null);
  const [settings,setSettings]=useState(null);
  const [email,setEmail]=useState("");
  const [selected,setSelected]=useState(null);
  const [emails,setEmails]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState({search:"",filter:"all",page:0});

  async function load(next=query){
    const result=await request("subscription_overview",next);
    setOverview(result);
    setSettings(result.settings);
    setQuery(next);
  }
  useEffect(()=>{load().catch((reason)=>setError(reason.message));},[]);

  async function run(work,success){
    setBusy(true);setError("");setNotice("");
    try{await work();if(success)setNotice(success);}
    catch(reason){setError(reason.message);}
    finally{setBusy(false);}
  }
  async function setPilot(value,enabled){
    await request("subscription_pilot",{email:value,enabled});
    setEmail("");
    await load();
  }
  async function openNotices(id){
    const result=await request("subscription_notices",{id});
    setSelected(id);
    setEmails(result.emails);
  }
  async function reviewPayment(id,decision){
    const confirmedNoCapture=decision==="release_recovery" && window.confirm(
      "Você conferiu no painel do Asaas que a tentativa anterior terminou sem captura e que nenhum pagamento está em processamento?");
    if(decision==="release_recovery"&&!confirmedNoCapture)return;
    if(decision==="honor_cycle"&&!window.confirm("Preservar o acesso pelo ciclo pago e registrar esta decisão no histórico administrativo?"))return;
    await run(async()=>{await request("subscription_review_payment",{id,decision,confirmedNoCapture});await load();},"Cobrança conferida.");
  }

  return <div className="space-y-5 text-slate-800">
    <div className="flex justify-between gap-3"><h2 className="text-xl font-bold">Assinaturas e piloto</h2>
      <button type="button" className={button} disabled={busy} onClick={()=>run(load)}>Atualizar</button>
    </div>
    {error&&<p role="alert" className="text-sm text-rose-800">{error}</p>}
    {notice&&<p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {(overview?.late_events>0||overview?.late_subscriptions>0)&&<p role="alert" className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">
      Conciliação atrasada em {overview.late_events} evento(s) e {overview.late_subscriptions} assinatura(s).
    </p>}
    <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4" onSubmit={event=>{
      event.preventDefault();run(()=>load({search:search.trim(),filter:query.filter,page:0}));
    }}>
      <label className="grid gap-1 text-sm">Buscar por e-mail
        <input className={field} type="search" maxLength={254} value={search} onChange={event=>setSearch(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">Mostrar assinaturas
        <select className={field} value={query.filter} disabled={busy}
          onChange={event=>run(()=>load({search:search.trim(),filter:event.target.value,page:0}))}>
          <option value="all">Todas</option>
          <option value="payment">Cobranças em revisão</option>
          <option value="recovery">Regularizações inconclusivas</option>
          <option value="email">Falhas de e-mail</option>
        </select>
      </label>
      <button className={button} disabled={busy}>Buscar</button>
    </form>
    {settings&&<form className="flex flex-wrap items-end gap-4 rounded-xl border bg-white p-4" onSubmit={event=>{
      event.preventDefault();
      run(async()=>{await request("subscription_settings",{...settings,grace_days:Number(settings.grace_days)});await load();},"Configuração salva.");
    }}>
      <label className="grid gap-1 text-sm">Carência para os próximos ciclos, em dias
        <input className={field} type="number" min={0} max={30} required value={settings.grace_days}
          onChange={event=>setSettings({...settings,grace_days:event.target.value})}/>
      </label>
      <label className="flex items-center gap-2 py-2 text-sm">
        <input type="checkbox" checked={settings.enrollment_enabled} onChange={event=>setSettings({...settings,enrollment_enabled:event.target.checked})}/>
        Permitir novas contratações
      </label>
      <button className={button} disabled={busy}>Salvar</button>
    </form>}
    <section className="space-y-3 rounded-xl border bg-white p-4">
      <h3 className="font-semibold">Contas piloto</h3>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();run(()=>setPilot(email,true),"Conta habilitada.");}}>
        <label className="grid gap-1 text-sm">E-mail do criador<input className={field} type="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label>
        <button className={button} disabled={busy}>Habilitar no piloto</button>
      </form>
      {query.filter==="all" && overview?.pilots.map((pilot)=><div key={pilot.email} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
        <span className="break-all">{pilot.email}</span>
        <button className={field} type="button" disabled={busy}
          onClick={()=>run(()=>setPilot(pilot.email,!pilot.enabled),"Acesso de contratação atualizado.")}>
          {pilot.enabled?"Desabilitar contratação":"Habilitar contratação"}
        </button>
      </div>)}
    </section>
    <section className="space-y-3 rounded-xl border bg-white p-4">
      <h3 className="font-semibold">Histórico de assinaturas</h3>
      {overview?.subscriptions.length===0&&<p className="text-sm">Nenhuma assinatura registrada.</p>}
      {overview?.subscriptions.map((row)=><article key={row.id} className="space-y-2 border-b py-3 text-sm">
        <p className="break-all font-semibold">{row.email} · {row.plan}</p>
        <p>{row.closing_reason&&!row.closed_at?"Encerramento em andamento":row.provider_state==="inactive"&&!row.closed_at?"Renovação suspensa":states[row.status]||row.status} · Período pago até {date(row.ends_at)}</p>
        {row.latest_payment&&<p>Cobrança mais recente · {({paid:"Paga",overdue:"Vencida",pending:"Pendente",failed:"Recusada",canceled:"Cancelada",refunded:"Estornada",disputed:"Em disputa"})[row.latest_payment]||row.latest_payment}</p>}
        {row.next_plan&&!row.closing_reason&&<p>Troca para {row.next_plan} · {row.change_synced?"Agendada":"Em conciliação"}</p>}
        {row.billing_issue&&<p className="font-medium text-amber-900">{issues[row.billing_issue]||"Revisão pendente"}</p>}
        {row.reviews?.map((payment)=><div key={payment.id} className="space-y-2 rounded-lg bg-amber-50 p-3">
          <p>{payment.reason==="after_cancel"?"Pagamento posterior ao pedido de cancelamento":payment.reason?
            "Horário do pagamento em revisão":"Tentativa de regularização inconclusiva"} · {money.format(payment.amount/100)}
            {payment.cycle && " · "+payment.cycle.split("-").reverse().join("/")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={field} disabled={busy} onClick={()=>reviewPayment(payment.id,"check")}>Conferir no Asaas</button>
            {payment.reason&&payment.status==="paid"&&<button type="button" className={field} disabled={busy} onClick={()=>reviewPayment(payment.id,"honor_cycle")}>Reconhecer ciclo pago</button>}
            {payment.recovery&&<button type="button" className={field} disabled={busy} onClick={()=>reviewPayment(payment.id,"release_recovery")}>Liberar nova tentativa</button>}
          </div>
          {payment.reason&&<p className="text-xs text-slate-700">Se optar pelo estorno, faça a operação no Asaas e use Conferir no Asaas para atualizar o registro.</p>}
        </div>)}
        <button type="button" className={field} disabled={busy} onClick={()=>run(()=>openNotices(row.id))}>Ver avisos</button>
        {selected===row.id&&<div className="space-y-2">
          {emails.length===0&&<p>Sem avisos registrados.</p>}
          {emails.map(item=><div key={item.id}><p>{item.subject} · {notices[item.state]}</p>
            {item.preview&&<details><summary className="cursor-pointer font-semibold">Ver prévia</summary><p className="whitespace-pre-wrap">{item.preview}</p></details>}
            {item.canRequeue&&<button type="button" className={field} disabled={busy} onClick={()=>run(async()=>{
              await request("subscription_retry_notice",{id:item.id});await openNotices(row.id);await load();
            },"Aviso reenfileirado.")}>Reenfileirar e-mail</button>}
          </div>)}
        </div>}
      </article>)}
    </section>
    {overview&&(query.page>0||overview.has_more)&&<nav className="flex items-center gap-3" aria-label="Páginas das assinaturas">
      <button type="button" className={field} disabled={busy||query.page===0} onClick={()=>run(()=>load({...query,page:query.page-1}))}>Anterior</button>
      <span>Página {query.page+1}</span>
      <button type="button" className={field} disabled={busy||!overview.has_more} onClick={()=>run(()=>load({...query,page:query.page+1}))}>Próxima</button>
    </nav>}
  </div>;
}
