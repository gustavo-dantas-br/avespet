import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { getAsaasConfiguration, type AsaasEnvironment } from "./asaasClient.ts";
import { cancelCreatorSubscription, handleCreatorBillingWebhook, refreshCreatorSubscription, syncCreatorPlanChange, type Subscription } from "./creatorBilling.ts";

const emailSubjects = {
  activated: "AvesPet | Sua assinatura está ativa",
  renewed: "AvesPet | Renovação confirmada",
  payment_failed: "AvesPet | Atualize o pagamento da sua assinatura",
  canceled: "AvesPet | Sua assinatura foi cancelada",
};
type Notice = {
  id: number; kind: keyof typeof emailSubjects; recipient: string;
  details: { plan: string; amount_cents?: number; until?: string; due_on?: string; reason?: string };
};
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const brDate = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"});
const sender = "suporte@avespet.com.br";

export function creatorBillingEmail(notice: Notice) {
  const { plan, amount_cents, until, due_on, reason } = notice.details;
  const date = until ? brDate.format(new Date(until)) : null;
  const messages = {
    activated: "O primeiro pagamento foi confirmado e seu plano está ativo.",
    renewed: reason ? "O pagamento foi confirmado e seu acesso segue até o fim do período pago. A renovação foi encerrada ou está em encerramento."
      : "O pagamento da renovação foi confirmado.",
    payment_failed: "Não conseguimos confirmar o pagamento. Acesse sua assinatura para atualizar o cartão ou pagar a cobrança.",
    canceled: reason==="overdue" ? "A assinatura foi encerrada após o prazo de regularização."
      : "A renovação da sua assinatura foi cancelada.",
  };
  const lines = [messages[notice.kind], `Plano: ${plan}`];
  if (amount_cents!=null) lines.push(`Valor: ${money.format(amount_cents/100)}`);
  if (notice.kind==="payment_failed" && due_on) lines.push(`Vencimento: ${due_on.split("-").reverse().join("/")}`);
  if (date && (notice.kind==="activated"||notice.kind==="renewed"||notice.kind==="canceled"&&reason!=="overdue")) lines.push(`Período pago até: ${date}`);
  lines.push("Minha assinatura: https://www.avespet.com.br/minha-assinatura");
  return {subject:emailSubjects[notice.kind],text:lines.join("\n\n")};
}


type InboxEntry = { environment: AsaasEnvironment; event_id: string; event_type: string;
  subscription_ref: string; payment_ref: string | null; local_ref: string | null; attempts: number };
type WorkItem = Subscription & { reconcile_after: string };
const minutesFromNow = (minutes: number) => new Date(Date.now()+minutes*60_000).toISOString();

async function processInbox(db: SupabaseClient, env: AsaasEnvironment) {
  const claim = crypto.randomUUID();
  const { data, error } = await db.rpc("claim_creator_billing_inbox",{p_env:env,p_claim:claim});
  if (error) throw error;
  let failures = 0;
  for (const group of [(data as InboxEntry[]).slice(0,5),(data as InboxEntry[]).slice(5)]) {
    await Promise.all(group.map(async (item) => {
      let values;
      try {
        await handleCreatorBillingWebhook(db,env,{
          id:item.event_id,event:item.event_type,
          ...(item.payment_ref ? {payment:{id:item.payment_ref,subscription:item.subscription_ref}}
            : {subscription:{id:item.subscription_ref,externalReference:item.local_ref??undefined}}),
        });
        values={processed_at:new Date().toISOString(),last_error:null,claim_id:null};
      } catch {
        failures++;
        values={available_at:minutesFromNow(Math.min(item.attempts,30)),last_error:"verification_pending",claim_id:null};
      }
      const {error:saveError}=await db.from("creator_billing_inbox").update(values)
        .match({environment:env,event_id:item.event_id,claim_id:claim});
      if (saveError) throw saveError;
    }));
  }
  return failures;
}

async function checkEmailDelivery(db: SupabaseClient, env: AsaasEnvironment, key: string) {
  const {data,error}=await db.from("creator_billing_emails").select("id,delivery_id,creator_subscriptions!inner(environment)")
    .eq("creator_subscriptions.environment",env)
    .eq("state","sent").not("delivery_id","is",null)
    .or("delivery_checked_at.is.null,delivery_checked_at.lt."+minutesFromNow(-5))
    .order("delivery_checked_at",{ascending:true,nullsFirst:true}).limit(4);
  if (error) throw error;
  let failures=0;
  for (const item of data) {
    const response=await fetch("https://api.resend.com/emails/"+encodeURIComponent(item.delivery_id),{
      signal:AbortSignal.timeout(5000),headers:{Authorization:"Bearer "+key},
    }).catch(()=>null);
    const remote=response?.ok ? await response.json().catch(()=>null) : null;
    const event=remote?.last_event;
    const state=event==="delivered"||event==="opened"||event==="clicked" ? "delivered"
      : ["bounced","complained","failed","suppressed"].includes(event) ? "review" : "sent";
    if(!event) failures++;
    const {error:saveError}=await db.from("creator_billing_emails")
      .update({state,delivery_checked_at:new Date().toISOString()}).eq("id",item.id).eq("state","sent");
    if(saveError) throw saveError;
  }
  return failures;
}

async function processEmail(db: SupabaseClient, env: AsaasEnvironment) {
  const preview=Deno.env.get("CREATOR_BILLING_EMAIL_MODE")==="preview";
  const testRecipient=Deno.env.get("CREATOR_BILLING_EMAIL_TEST_RECIPIENT")?.trim();
  const key=Deno.env.get("RESEND_API_KEY");
  const stale=await db.from("creator_billing_emails").update({state:"review",attempt_id:null})
    .in("state",["failed","sending"]).lt("first_attempt_at",minutesFromNow(-23*60));
  if(stale.error) throw stale.error;

  // Sandbox defaults to preview. An explicit test inbox is required for delivery tests.
  const usePreview=preview || env==="sandbox" && !testRecipient;
  if (!usePreview && !key) {
    const pending=await db.from("creator_billing_emails").select("id",{head:true,count:"exact"})
      .in("state",["pending","failed","sending"]);
    if (pending.error) throw pending.error;
    return (pending.count??0)>0 ? 1 : 0;
  }
  let failures=0;
  for (let i=0;i<4;i++) {
    const attempt=crypto.randomUUID();
    const {data,error}=await db.rpc("claim_creator_billing_email",{p_env:env,p_attempt:attempt}).maybeSingle();
    if (error) throw error;
    if (!data) break;
    const notice=data as Notice;
    let state=usePreview?"preview":"failed";
    let deliveryId: string|null=null;
    let httpStatus: number|null=null;
    if (!usePreview) {
      const sent=await fetch("https://api.resend.com/emails",{
        method:"POST",signal:AbortSignal.timeout(5000),headers:{Authorization:"Bearer "+key,
          "Content-Type":"application/json","Idempotency-Key":"avespet-subscription-"+notice.id},
        body:JSON.stringify({from:"AvesPet <"+sender+">",to:[env==="sandbox" ? testRecipient : notice.recipient],reply_to:sender,...creatorBillingEmail(notice)}),
      }).catch(()=>null);
      httpStatus=sent?.status??null;
      const result=sent?.ok ? await sent.json().catch(()=>null) : null;
      if(typeof result?.id==="string") {
        deliveryId=result.id;
        state="sent";
      } else {
        failures++;
      }
    }
    const {error:saveError}=await db.from("creator_billing_emails")
      .update({state,attempt_id:null,delivery_id:deliveryId,last_http_status:httpStatus})
      .match({id:notice.id,attempt_id:attempt});
    if(saveError) throw saveError;
  }
  if (!usePreview && key) failures+=await checkEmailDelivery(db,env,key);
  return failures;
}

async function reconcileSubscriptions(db: SupabaseClient, env: AsaasEnvironment) {
  const {data,error}=await db.rpc("claim_creator_billing_work",{p_env:env});
  if(error) throw error;
  let failures=0;
  await Promise.all((data as WorkItem[]).map(async (sub)=>{
    try {
      if (sub.closing_reason && sub.asaas_subscription_id) {
        await cancelCreatorSubscription(db,sub,sub.closing_reason);
        return;
      }
      const current=await refreshCreatorSubscription(db,sub);
      if (current.closed_at) return;
      if (current.provider_state!=="inactive") {
        if (current.change_on && !current.change_synced) await syncCreatorPlanChange(db,current);
        if (current.asaas_subscription_id || Date.now()-Date.parse(current.created_at)>=30*60*1000) {
          const {data:expired,error:expireError}=await db.rpc("expire_creator_subscription",{p_sub:sub.id,p_env:env});
          if(expireError) throw expireError;
          if(expired) {
            if(!await cancelCreatorSubscription(db,current,"overdue")){
              const closed=await db.rpc("close_creator_subscription",{p_sub:sub.id,p_env:env,p_reason:"overdue"});
              if(closed.error) throw closed.error;
            }
            return;
          }
        }
      }
      const {data:recovery,error:recoveryError}=await db.from("platform_payment_records").select("id")
        .eq("subscription_id",sub.id).not("card_attempt_id","is",null).limit(1);
      if (recoveryError) throw recoveryError;
      const dueSoon=!current.ends_at || Date.parse(current.ends_at)<=Date.now()+10*60_000;
      const delay=recovery.length || !current.asaas_subscription_id ? 2 : dueSoon ? 5 : 60;
      const saved=await db.from("creator_subscriptions").update({reconcile_after:minutesFromNow(delay)})
        .eq("id",sub.id).eq("reconcile_after",sub.reconcile_after).is("closed_at",null).is("closing_reason",null);
      if (saved.error) throw saved.error;
      await db.from("creator_subscriptions").update({billing_issue:null})
        .eq("id",sub.id).eq("billing_issue","reconciliation_pending");
    } catch {
      failures++;
      await db.from("creator_subscriptions").update({billing_issue:"reconciliation_pending"})
        .eq("id",sub.id).is("billing_issue",null).is("closed_at",null);
    }
  }));
  return failures;
}

export async function runCreatorBilling(db: SupabaseClient) {
  const {environment}=getAsaasConfiguration();
  const results=await Promise.allSettled([
    processInbox(db,environment),
    reconcileSubscriptions(db,environment),
    processEmail(db,environment),
  ]);
  const failures=results.reduce((sum,item)=>sum+(item.status==="fulfilled"?item.value:1),0);
  if (failures) console.error("Creator billing tasks require attention",{failures,environment});
  return {failures};
}
