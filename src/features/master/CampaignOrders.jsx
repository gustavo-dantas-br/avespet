import React,{useEffect,useState} from "react";
import {supabase} from "../../supabaseClient";
import {fichaMeta,fichaTexto} from "../campanhas/config/fichaMeta";
const money=n=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const status={solicitada:"Solicitada",em_orcamento:"Em orçamento",aguardando_pagamento:"Aguardando pagamento",paga:"Paga · Em análise",em_execucao:"Em execução",concluida:"Encerrada",cancelada:"Cancelada"};
const financeiro={pending:"Aguardando pagamento",paid:"Confirmado",under_review:"Em análise",overdue:"Vencido",canceled:"Cancelado",refunded:"Estornado",disputed:"Em revisão"};
const emailStatus={pending:"Pendente",sending:"Enviando",failed:"Falha no envio",uncertain:"Envio a confirmar",sent:"Enviado",preview:"Prévia local",review:"Confira no Resend"};
const btn="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white disabled:opacity-50";
const field="mt-1 w-full rounded-lg border p-2.5 text-base";
const date=s=>s?new Date(s).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—";
const metric=v=>v===""?null:Number(v);
async function api(body){const {data,error}=await supabase.functions.invoke("master-manage-billing",{body});if(error||!data?.success){const detail=typeof error?.context?.json==="function"?await error.context.json().catch(()=>null):null;throw new Error(detail?.error||data?.error||"Não foi possível concluir a operação.");}return data;}
export default function CampaignOrders(){
 const [rows,setRows]=useState([]),[selected,setSelected]=useState(""),[filter,setFilter]=useState("all"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[price,setPrice]=useState(""),[metrics,setMetrics]=useState({}),[events,setEvents]=useState([]);
 const order=rows.find(x=>x.id===selected),op=order?.operation;
 const [adId,setAdId]=useState("");
 const [reviewNote,setReviewNote]=useState("");
 const [emails,setEmails]=useState([]);
 const onlinePayment=order?.payment && order.payment.issuance!=="ready";
 async function load(){setBusy(true);setError("");try{setRows((await api({action:"list_campaign_orders"})).orders);}catch(e){setError(e.message);}finally{setBusy(false);}}
 useEffect(()=>{load();},[]);
 useEffect(()=>{let active=true;setEvents([]);setEmails([]);if(selected)api({action:"campaign_order_history",id:selected}).then(x=>{if(active){setEvents(x.events);setEmails(x.emails||[]);}}).catch(()=>{});return()=>{active=false;};},[selected,rows]);
 async function retryEmails() {
   if (busy) return;
   setBusy(true);
   setError("");
   try {
     await api({ action: "retry_campaign_emails", id: selected });
     await load();
   } catch (error) {
     setError(error.message);
   } finally {
     setBusy(false);
   }
 }
 function choose(o){setReviewNote("");setSelected(o.id);setAdId(o.anuncio_id||"");setPrice(o.valor!=null?String(o.valor):o.catalog_price_cents!=null?(o.catalog_price_cents/100).toFixed(2):"");const x=o.operation;setMetrics({spend:x?.actual_media_cents==null?"":(x.actual_media_cents/100).toFixed(2),reach:x?.actual_reach??"",impressions:x?.impressions??"",recovered:x?.recovered==null?"":String(x.recovered),notes:x?.notes||""});}
 async function linkBuyer(event){event.preventDefault();if(busy||!window.confirm("Você conferiu que o titular desse anúncio pode receber este pedido?"))return;setBusy(true);setError("");setNotice("");try{await api({action:"link_campaign_buyer",id:selected,anuncio_id:adId.trim()});await load();setNotice("Pedido vinculado à conta do titular.");}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function step(action,confirmation){
  if (busy || (confirmation && !window.confirm(confirmation))) return;
  setBusy(true);setError("");setNotice("");
  try {
   const payload={action:"campaign_order_action",id:selected,step:action};
   if(action==="quote"){
    if(price.trim()==="")throw Error("Informe o valor contratado.");
    payload.contracted_cents=Math.round(Number(price)*100);
   }
   if(action==="request_changes")payload.note=reviewNote;
   if(action==="metrics"||action==="finish")Object.assign(payload,{actual_media_cents:metrics.spend===""?null:Math.round(Number(metrics.spend)*100),actual_reach:metric(metrics.reach),impressions:metric(metrics.impressions),recovered:metrics.recovered===""?null:metrics.recovered==="true",notes:metrics.notes});
   const result=await api(payload);
   if(action==="request_changes")setReviewNote("");
   await load();setNotice(result.notice||"Operação registrada.");
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const reviewingPaidOrder=order?.direct_checkout&&order.status==="paga"&&order.payment?.financial_status==="paid"&&op?.refund_state!=="requested";
 const waitingForReply=op?.review_note&&!op.review_reply;
 return <section className="space-y-4"><h2 className="text-xl font-bold text-slate-900">Pedidos de campanhas</h2><p className="text-sm text-slate-600">Acompanhe os pagamentos, revise os anúncios e registre o início da divulgação.</p>{error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}{notice&&<p role="status" className="text-emerald-800">{notice}</p>}
 <div className="flex flex-wrap gap-2"><select aria-label="Filtrar situação" className="rounded-lg border p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas as situações</option>{Object.entries(status).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button disabled={busy} onClick={load} className="rounded-lg border px-3">Atualizar</button></div>
 <div className="grid gap-3 lg:grid-cols-[1fr_1.5fr]"><div className="space-y-2">{rows.filter(o=>filter==="all"||o.status===filter).map(o=><button key={o.id} type="button" onClick={()=>choose(o)} className={"w-full rounded-xl border p-4 text-left "+(selected===o.id?"border-emerald-700 bg-emerald-50":"bg-white")}><p className="font-bold">{o.nome_contato}</p><p className="text-sm">{o.catalog_snapshot?.name||o.pacote} · {o.cidade}/{o.uf}</p><p className="text-xs text-slate-600">{status[o.status]} · {date(o.created_at)}</p></button>)}{!rows.length&&!busy&&<p className="text-sm">Nenhum pedido encontrado.</p>}</div>
 {order&&<article className="space-y-4 rounded-xl border bg-white p-4"><h3 className="text-lg font-bold">{order.nome_contato}</h3><p className="text-sm">{order.whatsapp} · {order.email||"Sem e-mail"}</p><p className="text-sm"><strong>Região:</strong> {order.area_alvo} — {order.cidade}/{order.uf}</p><p className="whitespace-pre-wrap break-words text-sm">{order.descricao_ave}</p><p className="font-semibold">{status[order.status]}</p>
 {(!order.customer_user_id||!order.anuncio_id)&&["solicitada","em_orcamento","aguardando_pagamento"].includes(order.status)&&<form className="space-y-2" onSubmit={linkBuyer}><label className="block text-sm">ID do anúncio aprovado<input className={field} value={adId} required onChange={event=>setAdId(event.target.value)}/></label><button className={btn} disabled={busy}>Vincular ao titular</button></form>}
 {!op&&["solicitada","em_orcamento","aguardando_pagamento"].includes(order.status)&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();step("quote","Registrar o valor contratado e congelar a ficha com a verba vigente do catálogo? Confirme os valores antes de continuar.");}}><p className="text-sm">A ficha usará a verba vigente do catálogo na confirmação. A duração e raio do pedido original serão preservados quando disponíveis. Pedidos antigos exigem conferência manual.</p><label className="block text-sm">Valor contratado (R$)<input required type="number" min="0" step=".01" className={field} value={price} onChange={e=>setPrice(e.target.value)}/></label><button className={btn} disabled={busy}>Registrar orçamento acordado</button></form>}
 {op&&<><div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1"><p>Contratado: <strong>{money(op.contracted_cents)}</strong></p><p>Meta líquido previsto: <strong>{money(fichaMeta(op.package_snapshot).net)}</strong></p><p>Pagamento confirmado: {date(op.payment_confirmed_at)}</p><p>Início: {date(op.started_at)}</p><p>Encerramento: {date(op.ended_at)}</p></div><details className="rounded-xl border p-3"><summary className="cursor-pointer font-bold">Ficha operacional congelada</summary><pre className="mt-2 whitespace-pre-wrap break-words text-sm">{fichaTexto(op.package_snapshot,money)}</pre><button className={btn+" mt-2"} onClick={async()=>{try{await navigator.clipboard.writeText(fichaTexto(op.package_snapshot,money)+"\nRegião: "+order.area_alvo+" — "+order.cidade+"/"+order.uf);setNotice("Ficha copiada.");}catch{setError("Não foi possível copiar.");}}}>Copiar ficha</button></details>
 {onlinePayment&&<p className="text-sm font-semibold">Asaas · {order.payment.issuance==="issuing"?"Emissão em processamento":financeiro[order.payment.financial_status]}</p>}
 {order.ad&&<section className="space-y-1 rounded-xl border p-3 text-sm">
   <h4 className="font-bold">{order.ad.data?.nomeAve||"Anúncio vinculado"}</h4>
   <p>{order.ad.status==="pendente"?"Anúncio em análise":order.ad.status==="aprovado"?"Anúncio publicado":order.ad.status} · {order.ad.data?.especie}</p>
   {order.ad.data?.foto&&<img src={order.ad.data.foto} alt={order.ad.data.nomeAve||"Ave da campanha"} referrerPolicy="no-referrer"
     className="max-h-48 w-auto rounded-lg object-contain" loading="lazy"/>}
   <p className="whitespace-pre-wrap break-words">{order.ad.data?.descricao}</p>
 </section>}
 {op?.scheduled_end_at&&<p className="text-sm">Término programado: <strong>{date(op.scheduled_end_at)} (Brasília)</strong></p>}
 {order.status==="aguardando_pagamento"&&<div className="flex flex-wrap gap-2">{!order.direct_checkout&&!onlinePayment&&<button className={btn} disabled={busy} onClick={()=>step("pay","Confirmar que o pagamento foi recebido e conferido?")}>Confirmar pagamento manual</button>}{(!onlinePayment||order.payment.financial_status==="canceled")&&<button className="rounded-xl border p-3" disabled={busy} onClick={()=>step("cancel","Cancelar pedido ainda não pago?")}>Cancelar</button>}</div>}
 {order.status==="paga"&&!order.direct_checkout&&<button className={btn} disabled={busy||(onlinePayment&&order.payment.financial_status!=="paid")} onClick={()=>step("start","Aprovar o início da divulgação após conferir os dados?")}>Aprovar início da divulgação</button>}
 {reviewingPaidOrder&&<section className="space-y-3 rounded-xl border p-3">
   {op.review_note&&<p className="whitespace-pre-wrap break-words text-sm">Ajustes solicitados: {op.review_note}</p>}
   {op.review_reply&&<p className="whitespace-pre-wrap break-words text-sm">Resposta do criador: {op.review_reply}</p>}
   <div className="flex flex-wrap gap-2">
     <button className={btn} disabled={busy||Boolean(waitingForReply)||!["aprovado","pendente"].includes(order.ad?.status)}
       onClick={()=>step("start","A divulgação começa agora? O prazo do pacote começa hoje e o criador recebe as datas por e-mail.")}>Iniciar campanha</button>
     <button className="rounded-xl border px-3 text-sm font-semibold text-rose-900" disabled={busy}
       onClick={()=>step("refund","Solicitar o estorno integral no Asaas? O pedido será cancelado após a confirmação.")}>{op.refund_state==="failed"?"Tentar estorno novamente":"Cancelar e estornar"}</button>
   </div>
   <form key={selected} className="space-y-2" onSubmit={event=>{event.preventDefault();step("request_changes");}}>
     <label className="block text-sm">O que o criador precisa corrigir?
       <textarea value={reviewNote} onChange={event=>setReviewNote(event.target.value)} minLength={5} maxLength={1000} required className={field}/>
     </label>
     <button className="rounded-xl border p-3 text-sm font-semibold" disabled={busy}>Solicitar ajustes</button>
   </form>
 </section>}
 {op?.refund_state==="requested"&&<div className="flex items-center gap-3">
   <p className="text-sm">Estorno em andamento</p><button className="rounded-xl border p-3 text-sm font-semibold" disabled={busy} onClick={()=>step("refund")}>Consultar estorno</button>
 </div>}
 {["em_execucao","concluida"].includes(order.status)&&<div className="space-y-2"><h4 className="font-bold">Resultados reais</h4>{order.status==="em_execucao"?<form onSubmit={e=>{e.preventDefault();step("metrics","Salvar métricas informadas?");}} className="space-y-2">{[["spend","Investimento líquido realizado (R$)"],["reach","Pessoas alcançadas"],["impressions","Impressões"]].map(([k,label])=><label key={k} className="block text-sm">{label}<input type="number" min="0" step={k==="spend"?".01":"1"} className={field} value={metrics[k]} onChange={e=>setMetrics({...metrics,[k]:e.target.value})}/></label>)}<label className="block text-sm">Ave recuperada?<select className={field} value={metrics.recovered} onChange={e=>setMetrics({...metrics,recovered:e.target.value})}><option value="">Não informado</option><option value="true">Sim</option><option value="false">Não</option></select></label><label className="block text-sm">Observações<textarea maxLength={2000} className={field} value={metrics.notes} onChange={e=>setMetrics({...metrics,notes:e.target.value})}/></label><button className={btn} disabled={busy}>Salvar métricas</button>{!order.direct_checkout&&<button type="button" className="ml-2 rounded-xl border p-3" disabled={busy} onClick={()=>step("finish","Confirmar encerramento da campanha com as métricas atuais?")}>Concluir campanha</button>}</form>:<div className="text-sm space-y-1"><p>Investimento: {op.actual_media_cents==null?"Não informado":money(op.actual_media_cents)}</p><p>Alcance: {op.actual_reach??"Não informado"}</p><p>Impressões: {op.impressions??"Não informado"}</p><p>Recuperada: {op.recovered==null?"Não informado":op.recovered?"Sim":"Não"}</p><p>{op.notes}</p></div>}{op.actual_reach>0&&op.impressions!=null&&<p className="text-sm">Frequência registrada: {(op.impressions/op.actual_reach).toFixed(2)}</p>}</div>}</>}
 <h4 className="font-bold">Histórico operacional</h4>{events.map(e=><p key={e.id} className="text-xs text-slate-600">{date(e.created_at)} · {status[e.details?.to]||e.event_type}</p>)}
 {emails.length > 0 && <section className="space-y-2 border-t pt-3">
   <h4 className="font-bold">E-mails da campanha</h4>
   {emails.map(email => <div key={email.kind} className="rounded-lg bg-slate-50 p-3 text-sm">
     <p className="font-semibold">{email.subject}</p>
     <p>{emailStatus[email.status] || email.status}</p>
     {email.preview && <details className="mt-2"><summary className="cursor-pointer">Ver prévia</summary>
       <p className="mt-2 whitespace-pre-wrap break-words">{email.preview}</p>
     </details>}
   </div>)}
   {emails.some(email => email.canRetry) && <button type="button" className="rounded-xl border p-3 text-sm" disabled={busy} onClick={retryEmails}>Tentar enviar e-mails pendentes</button>}
 </section>}
 </article>}</div><p className="text-xs text-slate-500">Exibindo até 100 pedidos mais recentes.</p></section>;
}
