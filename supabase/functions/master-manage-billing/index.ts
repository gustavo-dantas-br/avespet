import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliverCampaignEmails } from "../_shared/campaignEmailDelivery.ts";
import { campaignEmailTemplate, type CampaignEmailKind } from "../_shared/campaignEmailTemplates.ts";
import { refundCampaign } from "./campaignRefund.ts";
import { creatorBillingEmail } from "../_shared/creatorBillingWorker.ts";
import { asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { applyCreatorPayment, loadSubscription } from "../_shared/creatorBilling.ts";

const allowedOrigins = new Set([
  "https://avespet.com.br",
  "https://www.avespet.com.br",
  "https://avespet-git-feature-master-admin-panel-gustavo-dantas.vercel.app",
]);
function allowedOrigin(origin: string | null) {
  if (!origin || allowedOrigins.has(origin)) return true;
  try {
    const host = new URL(origin).hostname;
    return host.startsWith("avespet-") && host.endsWith("-gustavo-dantas.vercel.app");
  } catch { return false; }
}
function cors(origin: string | null) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function response(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const featureKeys = [
  "basic_profile",
  "basic_bird_management",
  "basic_ads",
  "advanced_genetics",
  "reproduction_management",
  "financial_management",
  "campaigns",
  "after_sales",
  "avespet_ia",
] as const;

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin(origin)) return response({ error: "Origin not allowed" }, 403, null);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token || token === authHeader) return response({ error: "Unauthorized" }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return response({ error: "Server configuration error" }, 503, origin);

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Unauthorized" }, 401, origin);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: master, error: masterError } = await admin
    .from("master_admins").select("user_id").eq("user_id", authData.user.id).maybeSingle();
  if (masterError) return response({ error: "Could not validate administrative access" }, 503, origin);
  if (!master) return response({ error: "Forbidden" }, 403, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return response({ error: "Invalid request" }, 400, origin); }
  const action = String(body.action || "");
  if (action.startsWith("subscription_")) {
    const environment=Deno.env.get("ASAAS_ENV")==="sandbox"?"sandbox":"production";
    if (action==="subscription_overview") {
      const search=typeof body.search==="string"?body.search.trim().slice(0,254):"";
      const filter=typeof body.filter==="string" && ["payment","recovery","email"].includes(body.filter)?body.filter:"all";
      const page=Number.isSafeInteger(body.page)&&Number(body.page)>=0&&Number(body.page)<=1000?Number(body.page):0;
      const {data,error}=await admin.rpc("creator_billing_console",{p_env:environment,p_search:search,p_filter:filter,p_offset:20*page});
      return error?response({error:"Não foi possível consultar as assinaturas."},503,origin):response({success:true,...data},200,origin);
    }
    if (action==="subscription_settings") {
      const days=body.grace_days;
      if(!Number.isInteger(days)||Number(days)<0||Number(days)>30||typeof body.enrollment_enabled!=="boolean")
        return response({error:"Defina uma carência entre 0 e 30 dias."},422,origin);
      if(environment==="production" && body.enrollment_enabled && Deno.env.get("ASAAS_CREATOR_PRODUCTION_ENABLED")!=="true")
        return response({error:"A abertura da contratação em produção ainda está pendente de homologação."},409,origin);
      const {data,error}=await admin.rpc("set_creator_billing_settings",{p_actor:authData.user.id,p_env:environment,
        p_days:days,p_enabled:body.enrollment_enabled});
      if(error||!data)return response({error:"Não foi possível salvar a configuração no ambiente atual."},503,origin);
      return response({success:true},200,origin);
    }
    if (action==="subscription_pilot") {
      if(typeof body.email!=="string"||body.email.length>254||typeof body.enabled!=="boolean")
        return response({error:"Informe um e-mail de criador."},422,origin);
      const {data,error}=await admin.rpc("set_creator_billing_pilot",{p_actor:authData.user.id,p_email:body.email,p_enabled:body.enabled});
      return !error&&data?response({success:true},200,origin):response({error:"Conta de criador não encontrada."},404,origin);
    }
    if (action==="subscription_notices") {
      const id=String(body.id||"");
      if(!uuid.test(id))return response({error:"Assinatura inválida."},422,origin);
      const {data:sub,error:subError}=await admin.from("creator_subscriptions").select("id").match({id,environment}).maybeSingle();
      if(subError||!sub)return response({error:"Assinatura indisponível."},404,origin);
      const {data,error}=await admin.from("creator_billing_emails").select("id,kind,details,recipient,state,delivery_id,last_http_status")
        .eq("subscription_id",id).order("id",{ascending:false}).limit(30);
      return error?response({error:"Não foi possível consultar os avisos."},503,origin):response({success:true,emails:data.map(item=>{
        const template=creatorBillingEmail(item as Parameters<typeof creatorBillingEmail>[0]);
        return {id:item.id,state:item.state,subject:template.subject,preview:item.state==="preview"?template.text:null,
          canRequeue:["failed","review"].includes(item.state)&&!item.delivery_id&&[400,401,403,422,429].includes(item.last_http_status)};
      })},200,origin);
    }
    if (action==="subscription_retry_notice") {
      const id=Number(body.id);
      if(!Number.isSafeInteger(id)||id<1)return response({error:"Aviso inválido."},422,origin);
      const {data,error}=await admin.rpc("requeue_creator_billing_email",{p_actor:authData.user.id,p_env:environment,p_notice:id});
      return !error&&data?response({success:true},200,origin):response({error:"Não foi possível reenfileirar este aviso."},409,origin);
    }
    if (action==="subscription_review_payment") {
      const id=String(body.id||"");
      const decision=String(body.decision||"");
      if(!uuid.test(id)||!["check","honor_cycle","release_recovery"].includes(decision)||
        (decision==="release_recovery"&&body.confirmedNoCapture!==true))return response({error:"Informe uma decisão válida."},422,origin);
      const {data:payment,error}=await admin.from("platform_payment_records").select("subscription_id,asaas_payment_id,card_attempt_id")
        .match({id,environment}).maybeSingle();
      if(error||!payment||!/^pay_\w+$/.test(payment.asaas_payment_id??""))
        return response({error:"Cobrança indisponível."},404,origin);
      try {
        if(getAsaasConfiguration().environment!==environment)throw new Error("invalid_environment");
        const sub=await loadSubscription(admin,environment,{id:payment.subscription_id});
        if(!sub)throw new Error("missing_subscription");
        const verified=await asaasRequest<Parameters<typeof applyCreatorPayment>[2]>(`/payments/${payment.asaas_payment_id}`);
        if(verified.id!==payment.asaas_payment_id)throw new Error("mismatched_payment");
        const state=await applyCreatorPayment(admin,sub,verified,"PAYMENT_CHECKOUT_VERIFIED",null);
        if(state==="unmatched"||state==="ignored")throw new Error("unmatched_payment");
        if(decision==="check")return response({success:true},200,origin);
        if(decision==="honor_cycle" && !["CONFIRMED","RECEIVED","RECEIVED_IN_CASH"].includes(verified.status??""))
          return response({error:"O Asaas ainda não confirma o pagamento."},409,origin);
        if(decision==="release_recovery" && !["OVERDUE","PENDING"].includes(verified.status??""))
          return response({error:"O estado da cobrança não permite liberar outra tentativa."},409,origin);
        const result=await admin.rpc("resolve_creator_billing_review",{p_actor:authData.user.id,p_env:environment,
          p_id:id,p_action:decision,p_expected_attempt:payment.card_attempt_id});
        return !result.error&&result.data?response({success:true},200,origin)
          :response({error:"A pendência mudou. Atualize os dados e confira novamente."},409,origin);
      } catch {
        return response({error:"Não foi possível confirmar a cobrança no Asaas."},503,origin);
      }
    }
  }
  if(action==="ia_config" || action==="ia_config_save"){
    if(action==="ia_config_save"){
      if(typeof body.liberacao_temporaria!=="boolean")return response({error:"Promoção inválida."},400,origin);
      const bounds:Record<string,number>={limite_usuario_dia:5,limite_usuario_mes:30,limite_global_dia:20,limite_global_minuto:2};
      const values:Record<string,unknown>={liberacao_temporaria:body.liberacao_temporaria};
      for(const [k,max] of Object.entries(bounds)){
        const n=body[k]; if(typeof n!=="number"||!Number.isSafeInteger(n)||n<1||n>max)return response({error:"Limite inválido ou acima do teto de segurança."},400,origin);
        values[k]=n;
      }
      // A RPC realiza a gravação e auditoria na mesma transação.
      const {error}=await admin.rpc("avespet_ia_master_configurar",{p_actor:authData.user.id,p_config:values});
      if(error)return response({error:"Não foi possível salvar a configuração."},503,origin);
    }
    const {data,error}=await admin.from("avespet_ia_config").select("liberacao_temporaria,limite_usuario_dia,limite_usuario_mes,limite_global_dia,limite_global_minuto").eq("id",true).single();
    if(error)return response({error:"Não foi possível consultar a configuração."},503,origin);
    return response({success:true,config:data},200,origin);
  }


  if(action==="list_campaign_orders"){
    const {data,error}=await admin.from("solicitacoes_campanhas_aves").select("id,anuncio_id,customer_user_id,pacote,nome_contato,whatsapp,email,cidade,uf,area_alvo,descricao_ave,status,valor,catalog_price_cents,catalog_snapshot,created_at,atualizado_em,direct_checkout").order("created_at",{ascending:false}).limit(100);
    if(error)return response({error:"Falha ao consultar pedidos."},503,origin);
    const ids=(data||[]).map(o=>o.id);
    const adIds=[...new Set((data||[]).flatMap(o=>o.anuncio_id?[o.anuncio_id]:[]))];
    const [ops,payments,ads]=await Promise.all([
      ids.length?admin.from("campaign_order_operations").select("*").in("order_id",ids):{data:[],error:null},
      ids.length?admin.from("campaign_payments").select("order_id,issuance,financial_status,method").in("order_id",ids):{data:[],error:null},
      adIds.length?admin.from("anuncios_aves_perdidas").select("id,status,data").in("id",adIds):{data:[],error:null},
    ]);
    if(ops.error||payments.error||ads.error)return response({error:"Não foi possível consultar os dados operacionais."},503,origin);
    const linkedAds = new Map(ads.data?.map(ad=>[ad.id,ad]));
    return response({success:true,orders:(data||[]).map(o=>({...o,operation:ops.data?.find(x=>x.order_id===o.id)||null,
      ad: o.anuncio_id ? linkedAds.get(o.anuncio_id) || null : null,
      payment:payments.data?.find(x=>x.order_id===o.id)||null}))},200,origin);
  }
  if(action==="link_campaign_buyer"){
    const id=String(body.id||""), ad=String(body.anuncio_id||"");
    if(!uuid.test(id)||!uuid.test(ad))return response({error:"Informe o identificador do anúncio aprovado."},400,origin);
    const {error}=await admin.rpc("master_link_campaign_buyer",{p_actor:authData.user.id,p_order:id,p_anuncio:ad});
    return error?response({error:error.code==="P0001"?error.message:"Não foi possível vincular o pedido."},400,origin):response({success:true},200,origin);
  }
  if(action==="campaign_order_history"){
    const id=String(body.id||"");if(!uuid.test(id))return response({error:"Pedido inválido."},400,origin);
    const [history, emails]=await Promise.all([
      admin.from("campaign_order_events").select("id,event_type,details,created_at").eq("order_id",id).order("created_at",{ascending:false}).limit(100),
      admin.from("campaign_emails").select("order_id,kind,campaign_name,amount_cents,status,first_attempt_at,attempted_at,started_at,scheduled_end_at,duration_days,ad_region,includes_meta,actual_reach,impressions").eq("order_id",id).order("created_at"),
    ]);
    if(history.error||emails.error)return response({error:"Falha ao consultar histórico."},503,origin);
    const now=Date.now();
    return response({success:true,events:history.data||[],emails:(emails.data||[]).map(row=>{
      const template=campaignEmailTemplate({...row,kind:row.kind as CampaignEmailKind});
      const complete=["sent","preview"].includes(row.status);
      const expired=Boolean(row.first_attempt_at)&&now-Date.parse(row.first_attempt_at)>23*60*60*1000;
      const active=row.status==="sending"&&now-Date.parse(row.attempted_at)<60*1000;
      return {kind:row.kind,subject:template.subject,status:!complete&&expired?"review":row.status,
        canRetry:!complete&&!expired&&!active,preview:row.status==="preview"?template.text:null};
    })},200,origin);
  }
  if(action==="retry_campaign_emails"){
    const id=String(body.id||"");if(!uuid.test(id))return response({error:"Pedido inválido."},400,origin);
    try{
      const result=await deliverCampaignEmails(admin,id);
      if(result==="not_configured")return response({error:"Configure o envio de e-mails do AvesPet."},503,origin);
      return response({success:true},200,origin);
    }catch{
      return response({error:"Não foi possível processar os e-mails da campanha."},503,origin);
    }
  }
  if(action==="campaign_order_action"){
    const id=String(body.id||""), step=String(body.step||"");
    if(!uuid.test(id)||!["quote","pay","start","metrics","finish","cancel","request_changes","refund"].includes(step))return response({error:"Operação inválida."},400,origin);
    if(step==="refund"){
      try {
        const result=await refundCampaign(admin,authData.user.id,id);
        if(result.status>=400)return response({error:result.error},result.status,origin);
        return response({success:true,notice:result.error || (result.status===202?"Estorno em andamento.":"Estorno confirmado pelo Asaas.")},result.status,origin);
      } catch {
        return response({error:"Não foi possível conciliar o estorno. Verifique a integração Asaas."},503,origin);
      }
    }
    const payload:Record<string,unknown>={};
    if(step==="request_changes")payload.note=typeof body.note==="string"?body.note.trim().slice(0,1000):"";
    if(step==="quote"){const n=body.contracted_cents;if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>10000000)return response({error:"Valor inválido."},400,origin);payload.contracted_cents=n;}
    if(step==="metrics"||step==="finish"){
      for(const key of ["actual_media_cents","actual_reach","impressions"]){const n=body[key];if(n!==null&&(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>2147483647))return response({error:"Métricas inválidas."},400,origin);payload[key]=n;}
      if(body.recovered!==null&&typeof body.recovered!=="boolean")return response({error:"Situação inválida."},400,origin);
      payload.recovered=body.recovered;payload.notes=String(body.notes||"").slice(0,2000);
    }
    const {error}=await admin.rpc("master_campaign_order_action",{p_actor:authData.user.id,p_order:id,p_action:step,p_payload:payload});
    if(error)return response({error:error.code==="P0001"?error.message:"Não foi possível registrar a operação. Revise as informações."},400,origin);
    if(step==="pay"||step==="start")await deliverCampaignEmails(admin,id).catch(()=>console.error("Campaign email delivery pending"));
    return response({success:true},200,origin);
  }
  if (action === "list_campaign_packages") {
    const { data, error } = await admin.from("campaign_packages").select("*").order("sort_order");
    if (error) return response({error:"Catálogo de campanhas ainda não instalado."},503,origin);
    return response({success:true,packages:data || []},200,origin);
  }
  if (action === "save_campaign_package") {
    const code = String(body.code || "");
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const reach = String(body.reach_label || "").trim();
    const price = Number(body.price_cents), media = Number(body.media_cents), days = Number(body.duration_days), radius = Number(body.radius_km);
    if (!["destaque","bairro","cidade","regional"].includes(code) || name.length<2 || name.length>80 || description.length>500 || reach.length<2 || reach.length>100 || ![price,media,days,radius].every(Number.isSafeInteger) || price<1 || price>10000000 || media<0 || media>price || days<1 || days>90 || radius<0 || radius>100) return response({error:"Revise os valores, duração e alcance."},400,origin);
    const extras: Record<string,number> = {};
    for(const key of ["media_tax_bps","operating_cents","company_tax_bps"]){ if(body[key]===undefined)continue; const n=Number(body[key]); if(!Number.isSafeInteger(n)||n<0||n>(key==="operating_cents"?10000000:10000))return response({error:"Custos ou tributos inválidos."},400,origin); extras[key]=n; }
    const values={name,description,reach_label:reach,price_cents:price,media_cents:media,duration_days:days,radius_km:radius,is_published:body.is_published===true,updated_at:new Date().toISOString(),...extras};
    const {data,error}=await admin.from("campaign_packages").update(values).eq("code",code).select("code").single();
    if(error || !data) return response({error:"Não foi possível salvar o pacote."},503,origin);
    const {error:auditError}=await admin.from("master_audit_log").insert({actor_user_id:authData.user.id,action:"campaign_package_updated",resource_type:"campaign_package",metadata:{code,...values}});
    if(auditError) return response({error:"Pacote salvo, mas auditoria não confirmada."},503,origin);
    return response({success:true},200,origin);
  }

  if (action === "list_plans") {
    const { data, error } = await admin.from("platform_plans")
      .select("id,code,name,description,price_cents,currency,billing_interval,max_birds,features,benefits,is_free,is_active,sort_order,created_at,updated_at")
      .order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) {
      console.error("Plan listing failed", error.message);
      return response({ error: "Não foi possível carregar os planos. Confirme se a migração do módulo foi aplicada ao banco." }, 503, origin);
    }
    const { error: logError } = await admin.from("master_audit_log").insert({ actor_user_id: authData.user.id, action: "platform_plans_list_viewed", resource_type: "platform_plan", metadata: { result_count: data?.length || 0 } });
    if (logError) return response({ error: "Could not record plan access" }, 503, origin);
    return response({ success: true, plans: data || [] }, 200, origin);
  }

  if (action === "save_plan") {
    const id = String(body.id || "").trim();
    if (id && !uuid.test(id)) return response({ error: "Identificador de plano inválido." }, 400, origin);
    const code = String(body.code || "").trim().toLowerCase();
    const name = String(body.name || "").trim().slice(0, 80);
    const description = String(body.description || "").trim().slice(0, 500);
    const priceCents = Number(body.price_cents);
    const interval = String(body.billing_interval || "monthly");
    const maxBirds = body.max_birds === null || body.max_birds === "" ? null : Number(body.max_birds);
    const isFree = body.is_free === true;
    const sortOrder = Number(body.sort_order || 0);
    if (!/^[a-z0-9_-]{2,40}$/.test(code)) return response({ error: "Use um código com 2 a 40 caracteres: letras minúsculas, números, hífen ou sublinhado." }, 400, origin);
    if (!name) return response({ error: "Informe o nome do plano." }, 400, origin);
    if (!Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 10000000 || (isFree && priceCents !== 0)) return response({ error: "Preço inválido." }, 422, origin);
    if (interval !== "monthly") return response({ error: "A periodicidade disponível é mensal." }, 400, origin);
    if (maxBirds !== null && (!Number.isSafeInteger(maxBirds) || maxBirds < 0)) return response({ error: "O limite de aves deve ser zero ou um número inteiro positivo; deixe vazio para ilimitado." }, 400, origin);
    if (!Number.isSafeInteger(sortOrder)) return response({ error: "Ordem de exibição inválida." }, 400, origin);
    if (isFree !== (code === "free")) return response({ error: "Apenas o plano de código free pode ser gratuito." }, 400, origin);
    if (code !== "free" && body.is_active === true && priceCents === 0) return response({ error: "Informe o preço antes de publicar o plano." }, 422, origin);
    const benefits = body.benefits;
    if (benefits !== undefined && (!Array.isArray(benefits) || benefits.length > 12 ||
      benefits.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 120))) {
      return response({ error: "Informe até 12 benefícios de até 120 caracteres cada." }, 422, origin);
    }
    const incoming = body.features && typeof body.features === "object" && !Array.isArray(body.features)
      ? body.features as Record<string, unknown> : {};
    const features: Record<string, boolean> = {};
    for (const key of featureKeys) features[key] = incoming[key] === true;
    if (isFree) for (const key of ["basic_profile","basic_bird_management","basic_ads"]) features[key]=true;
    const values = {
      code, name, description, price_cents: priceCents, currency: "BRL",
      billing_interval: interval, max_birds: maxBirds, features,
      ...(benefits && { benefits: [...new Set(benefits.map((item: string) => item.trim()))] }),
      is_free: isFree, is_active: isFree || body.is_active === true, sort_order: sortOrder,
      updated_at: new Date().toISOString(),
    };
    const query = admin.from("platform_plans");
    const result = id
      ? await query.update(values).eq("id", id).select("id").single()
      : await query.insert(values).select("id").single();
    if (result.error) {
      console.error("Plan save failed", result.error.message);
      const duplicate = result.error.code === "23505";
      return response({ error: duplicate ? "Já existe um plano com esse código." : "Não foi possível salvar o plano. Verifique a migração e os dados informados." }, 503, origin);
    }
    const { error: auditError } = await admin.from("master_audit_log").insert({
      actor_user_id: authData.user.id,
      action: id ? "platform_plan_updated" : "platform_plan_created",
      resource_type: "platform_plan",
      resource_id: result.data.id,
      metadata: { code, name, price_cents: priceCents, is_active: values.is_active, ...(benefits && { benefits: values.benefits }) },
    });
    if (auditError) {
      console.error("Plan audit failed", auditError.message);
      return response({ error: "Plano salvo, mas não foi possível confirmar o registro de auditoria. Verifique o log administrativo." }, 503, origin);
    }
    return response({ success: true, id: result.data.id }, 200, origin);
  }

  return response({ error: "Invalid action" }, 400, origin);
});
