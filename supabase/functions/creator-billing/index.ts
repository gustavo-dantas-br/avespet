import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isIP } from "node:net";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { applyCreatorPayment, BillingError, findProviderSubscription, linkSubscription, loadSubscription, refreshCreatorSubscription, subscriptionReference, type Subscription, uuid } from "../_shared/creatorBilling.ts";
import { readCard } from "../campaign-checkout/paymentDetails.ts";
import { CheckoutPaymentError } from "../checkout/payment.ts";
import { loadCheckoutDetails } from "../_shared/checkoutDetails.ts";

const origins = new Set(["https://avespet.com.br","https://www.avespet.com.br"]);
const errorMessages: Record<string,string> = {
  existing_subscription:"Já existe uma assinatura ou uma contratação em andamento.",
  enrollment_disabled:"A contratação de planos está pausada para esta conta.",
  plan_changed:"O plano foi atualizado. Confira as condições e tente novamente.",
  payer_required:"Cadastre os dados do pagador para continuar.",
  change_unavailable:"A troca de plano não está disponível neste momento.",
  invalid_card:"Confira os dados do cartão e do titular.",
  provider_mismatch:"A assinatura está em conciliação. Consulte a situação antes de tentar novamente.",
  review_pending:"Existe uma cobrança em revisão. Consulte o histórico da assinatura antes de contratar novamente.",
  recovery_pending:"Já existe uma tentativa de pagamento. Atualize a situação da cobrança.",
  consent_required:"Confirme as condições da renovação para continuar.",
};

Deno.serve(async (request) => {
  const origin=request.headers.get("origin");
  if (origin && !origins.has(origin)) return new Response(null,{status:403});
  const headers = new Headers({"Cache-Control":"no-store","Vary":"Origin",
    "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"});
  if (origin) headers.set("Access-Control-Allow-Origin",origin);
  const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
  const failure=(code:string,status=409)=>reply({code,error:errorMessages[code]||"Não foi possível concluir a operação."},status);
  if (request.method==="OPTIONS") return new Response(null,{status:204,headers});
  if (request.method!=="POST") return failure("method_not_allowed",405);

  try {
    const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const token=request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!url||!anon||!service) return failure("unavailable",503);
    if (!token) return failure("unauthorized",401);
    const options={auth:{persistSession:false,autoRefreshToken:false}};
    const {data:{user},error:authError}=await createClient(url,anon,options).auth.getUser(token);
    if (authError||!user) return failure("unauthorized",401);
    const db=createClient(url,service,options);
    const body=await request.json().catch(()=>null);
    if (!body || !["list","checkout_details","create","refresh","update_card","recover_payment","change_plan","cancel"].includes(body.action)) return failure("invalid_input",422);
    const env=Deno.env.get("ASAAS_ENV")==="sandbox"?"sandbox":"production";

    if (body.action==="list") {
      const [settings,pilot,plans,subscriptions,payments,payer,access]=await Promise.all([
        db.from("creator_billing_settings").select("enrollment_enabled,environment,grace_days").eq("id",true).single(),
        db.from("creator_billing_pilot").select("enabled").eq("user_id",user.id).maybeSingle(),
        db.from("platform_plans").select("id,name,description,code,price_cents,max_birds,features,benefits,updated_at").eq("is_active",true).order("sort_order"),
        db.from("creator_subscriptions").select("id,plan_id,status,ends_at,closed_at,closing_reason,first_due_on,grace_days,plan_snapshot,change_snapshot,change_on,change_synced,billing_issue,created_at,asaas_subscription_id,provider_state")
          .match({user_id:user.id,environment:env}).order("created_at",{ascending:false}).limit(5),
        db.from("platform_payment_records").select("id,subscription_id,amount_cents,status,cycle_on,cycle_end,paid_at,card_attempt_id,card_attempt_at,review_reason")
          .match({user_id:user.id,environment:env}).order("cycle_on",{ascending:false}).limit(20),
        db.from("asaas_customers").select("asaas_customer_id").match({user_id:user.id,environment:env}).maybeSingle(),
        db.rpc("resolve_creator_plan_access",{p_user:user.id}),
      ]);
      if ([settings,pilot,plans,subscriptions,payments,payer,access].some((item)=>item.error)) return failure("unavailable",503);
      const eligible=pilot.data?.enabled===true;
      const history=(subscriptions.data??[]).map(({asaas_subscription_id,...item})=>({...item,providerLinked:!!asaas_subscription_id}));
      const subscription=history.find((row)=>!row.closed_at || row.ends_at && Date.parse(row.ends_at)>Date.now())??null;
      return reply({ eligible,available:eligible && settings.data?.environment===env && settings.data.enrollment_enabled &&
        (env==="sandbox" || Deno.env.get("ASAAS_CREATOR_PRODUCTION_ENABLED")==="true"),
        plans:(plans.data??[]).filter((plan)=>eligible || Boolean(subscription) || plan.code==="free"),subscription,
        lastSubscription:history[0]??null,payments:payments.data?.map(({card_attempt_id,card_attempt_at,...payment})=>({
          ...payment,processing:!!card_attempt_id,
          recoveryReview:!!card_attempt_id && Date.parse(card_attempt_at??"")<=Date.now()-15*60*1000,
        }))??[],
        hasCustomer:!!payer.data?.asaas_customer_id,access:access.data });
    }

    if (!user.email_confirmed_at) return failure("email_unverified",403);
    if (body.action==="checkout_details") return reply({ details: await loadCheckoutDetails(db, user, env) });
    if (body.action==="create" || body.action==="change_plan") {
      if (typeof body.planId!=="string" || !uuid.test(body.planId) || !Number.isSafeInteger(body.priceCents) ||
        typeof body.version!=="string" || !Number.isFinite(Date.parse(body.version))) return failure("invalid_input",422);
    }
    const remoteIp=(request.headers.get("x-forwarded-for")?.split(",")[0]||request.headers.get("x-real-ip")||"").trim();
    const cardIp=isIP(remoteIp) ? remoteIp : env==="sandbox" ? "127.0.0.1" : null;
    if (["create","update_card"].includes(body.action) && !cardIp) return failure("payment_network_unavailable",422);

    if (body.action==="create") {
      if (env==="production" && Deno.env.get("ASAAS_CREATOR_PRODUCTION_ENABLED")!=="true") return failure("enrollment_disabled");
      if (body.acceptRenewal!==true) return failure("consent_required",422);
      const card=readCard(body.card,user.email);
      if (getAsaasConfiguration().environment!==env) return failure("unavailable",503);
      const {data:reserved,error}=await db.rpc("reserve_creator_subscription",{
        p_user:user.id,p_plan:body.planId,p_price:body.priceCents,p_version:body.version,p_env:env,
      });
      if (error) throw error;
      if (reserved.code) return failure(reserved.code);
      const sub=reserved as Subscription;
      let submitted=false;
      try {
        const customer=await asaasRequest<{id:string;notificationDisabled?:boolean}>(`/customers/${sub.asaas_customer_id}`,{
          method:"PUT",body:JSON.stringify({notificationDisabled:true}),
        });
        if (customer.id!==sub.asaas_customer_id || customer.notificationDisabled!==true) throw new BillingError("provider_mismatch");
        submitted=true;
        const provider=await asaasRequest<Parameters<typeof linkSubscription>[2]>("/subscriptions",{
          method:"POST",signal:AbortSignal.timeout(65000),body:JSON.stringify({customer:sub.asaas_customer_id,billingType:"CREDIT_CARD",
            value:sub.plan_snapshot.price_cents/100,nextDueDate:sub.first_due_on,cycle:"MONTHLY",
            externalReference:subscriptionReference(sub.id),description:`Plano AvesPet - ${sub.plan_snapshot.name}`,remoteIp:cardIp,...card}),
        });
        const linked=await linkSubscription(db,sub,provider);
        await refreshCreatorSubscription(db,linked).catch(()=>console.error("Creator first payment awaiting reconciliation"));
        return reply({success:true,id:sub.id});
      } catch (error) {
        let definitive=!submitted;
        if(submitted && error instanceof AsaasApiError && error.status===400){
          try {
            const verified=await findProviderSubscription(sub);
            if(verified){
              await linkSubscription(db,sub,verified);
              return reply({success:true,id:sub.id,pending:true});
            }
            definitive=true;
          } catch { /* A reserva fica ativa até o Asaas responder à conciliação. */ }
        }
        const {error:updateError}=await db.from("creator_subscriptions").update(definitive
          ? {status:"expired",closed_at:new Date().toISOString(),billing_issue:"checkout_refused"}
          : {billing_issue:"enrollment_pending"}).eq("id",sub.id).is("asaas_subscription_id",null).is("closed_at",null);
        if (updateError) throw updateError;
        return definitive
          ? reply({code:"checkout_refused",error:"Não foi possível contratar. Confira o cartão e tente novamente."},409)
          : reply({success:true,id:sub.id,pending:true});
      }
    }

    if (typeof body.subscriptionId!=="string" || !uuid.test(body.subscriptionId)) return failure("invalid_input",422);
    const sub=await loadSubscription(db,env,{id:body.subscriptionId});
    if (!sub || sub.user_id!==user.id) return failure("not_found",404);
    if (body.action==="refresh") {
      if (!sub.closed_at) await refreshCreatorSubscription(db,sub);
      return reply({success:true});
    }
    if (sub.closed_at) return failure("subscription_closed");
    if (body.action==="cancel") {
      if (!sub.asaas_subscription_id) return failure("provider_mismatch");
      const {data,error}=await db.rpc("request_creator_cancellation",{p_user:user.id,p_sub:sub.id,p_env:env});
      if (error) throw error;
      return data ? reply({success:true,pending:true}) : failure("subscription_closed");
    }
    if (body.action==="change_plan") {
      if (body.acceptRenewal!==true) return failure("consent_required",422);
      if (sub.provider_state==="inactive") return failure("change_unavailable");
      const {data,error}=await db.rpc("queue_creator_plan_change",{
        p_user:user.id,p_id:sub.id,p_plan:body.planId,p_price:body.priceCents,p_version:body.version,p_env:env,
      });
      if (error) throw error;
      return data.code ? failure(data.code) : reply({success:true,pending:true});
    }
    if (!sub.asaas_subscription_id || sub.closing_reason) return failure("change_unavailable");
    const card=readCard(body.card,user.email);
    if(body.action==="recover_payment"){
      if(typeof body.paymentId!=="string"||!uuid.test(body.paymentId))return failure("invalid_input",422);
      const {data:payment,error}=await db.from("platform_payment_records").select("id,asaas_payment_id")
        .match({id:body.paymentId,subscription_id:sub.id,user_id:user.id,environment:env}).maybeSingle();
      if(error)throw error;
      if(!payment || !/^pay_\w+$/.test(payment.asaas_payment_id??""))return failure("not_found",404);
      const path=`/payments/${payment.asaas_payment_id}`;
      const verify=async()=>{
        const verified=await asaasRequest<Parameters<typeof applyCreatorPayment>[2]>(path);
        if(verified.id!==payment.asaas_payment_id)throw new BillingError("provider_mismatch");
        const result=await applyCreatorPayment(db,sub,verified,"PAYMENT_CHECKOUT_VERIFIED",null);
        if(["unmatched","review"].includes(result))throw new BillingError("provider_mismatch");
        return verified.status;
      };
      if(!["OVERDUE","PENDING"].includes(await verify()??"")) return reply({success:true});
      const attempt=crypto.randomUUID();
      const claimed=await db.rpc("claim_creator_recovery",{p_user:user.id,p_sub:sub.id,p_id:payment.id,p_attempt:attempt});
      if(claimed.error)throw claimed.error;
      if(!claimed.data)return failure("recovery_pending");
      try {
        await asaasRequest(path+"/payWithCreditCard",{method:"POST",body:JSON.stringify(card)});
      } catch (error) {
        if(error instanceof AsaasApiError && error.status===400 && ["OVERDUE","PENDING"].includes(await verify()??"")){
          const released=await db.from("platform_payment_records").update({card_attempt_id:null,card_attempt_at:null}).match({id:payment.id,card_attempt_id:attempt});
          if(released.error)throw released.error;
          return reply({code:"card_declined",error:"O cartão foi recusado. Confira os dados ou use outro cartão."},409);
        }
        return failure("recovery_pending");
      }
      const status=await verify().catch(()=>null);
      return reply({success:true,pending:!["CONFIRMED","RECEIVED","RECEIVED_IN_CASH"].includes(status??"")});
    }
    await asaasRequest(`/subscriptions/${sub.asaas_subscription_id}/updateCreditCard`,{
      method:"POST",body:JSON.stringify({...card,remoteIp:cardIp}),
    });
    return reply({success:true});
  } catch (error) {
    if (error instanceof BillingError || error instanceof CheckoutPaymentError) return failure(error.code);
    if (error instanceof AsaasApiError && error.status===400) return failure("invalid_card");
    console.error("Creator billing request failed", {code:error && typeof error==="object" && "code" in error ? error.code : "internal"});
    return failure("unavailable",503);
  }
});
