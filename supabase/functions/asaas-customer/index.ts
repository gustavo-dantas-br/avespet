import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AsaasApiError, asaasRequest, getAsaasConfiguration } from "../_shared/asaasClient.ts";
import { CustomerSyncError, syncCustomer, type CustomerChanges } from "./sync.ts";
import { validatePayer } from "./validation.ts";
import { withCustomerCors } from "./http.ts";

const messages: Record<string, string> = {
  unauthorized: "Sessão não autorizada.",
  method_not_allowed: "Método não permitido.",
  invalid_input: "Revise os dados do pagador.",
  document_locked: "Para corrigir o CPF ou CNPJ deste cadastro, fale com o suporte.",
  customer_conflict: "Não foi possível vincular este cadastro automaticamente. Fale com o suporte.",
  customer_requires_review: "O cadastro vinculado precisa ser revisado pelo suporte.",
  sync_in_progress: "Já existe uma sincronização em andamento. Tente novamente em instantes.",
  reconciliation_pending: "A criação aguarda confirmação do Asaas. Consulte o estado mais tarde.",
  not_configured: "Integração com Asaas temporariamente indisponível.",
  provider_rejected: "O Asaas recusou os dados do pagador. Confira o cadastro antes de tentar novamente.",
  provider_unavailable: "Não foi possível sincronizar com o Asaas no momento.",
  internal_error: "Não foi possível concluir a operação.",
};

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function failure(code: string, status: number, fields?: Record<string, string>) {
  return json({ code, message: messages[code], ...(fields && { fields }) }, status);
}

function claimFailure(status: string) {
  switch (status) {
    case "document_locked":
    case "customer_conflict":
    case "sync_in_progress":
      return failure(status, 409);
    case "reconciliation_pending":
      return failure(status, 503);
    default:
      return failure("internal_error", 500);
  }
}

Deno.serve(withCustomerCors(async (req) => {
  if (req.method !== "GET" && req.method !== "POST") return failure("method_not_allowed", 405);
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return failure("unauthorized", 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return failure("not_configured", 503);

  const requestId = crypto.randomUUID();
  const log = (status: string) => console.info(JSON.stringify({ event: "asaas_customer_sync", requestId, status }));
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  try {
    const { data: { user }, error: authError } = await createClient(url, anon, options).auth.getUser(token);
    if (authError || !user) return failure("unauthorized", 401);
    const { environment } = getAsaasConfiguration();
    const db = createClient(url, service, options);
    const table = () => db.from("asaas_customers");
    const own = { user_id: user.id, environment };

    if (req.method === "GET") {
      const { data, error } = await table().select("asaas_customer_id, create_pending, synced_at").match(own).maybeSingle();
      if (error) throw error;
      if (data?.asaas_customer_id) {
        return json({ environment, status: "linked", customerId: data.asaas_customer_id, syncedAt: data.synced_at });
      }
      return json({ environment, status: data?.create_pending ? "reconciliation_pending" : "not_linked" });
    }

    const input = await req.json().catch(() => null);
    const validation = validatePayer(input);
    if ("fields" in validation) return failure("invalid_input", 422, validation.fields);

    const payer = validation.payer;
    const { data: claim, error: claimError } = await db.rpc("claim_asaas_customer_sync", {
      p_user_id: user.id,
      p_environment: environment,
      p_document: payer.cpfCnpj,
      p_lock_token: requestId,
    });
    if (claimError) throw claimError;
    if (claim?.status !== "claimed") return claimFailure(claim?.status);

    const locked = { ...own, lock_token: requestId };
    const save = async (changes: CustomerChanges) => {
      const { data, error } = await table().update(changes).match(locked)
        .gt("lock_expires_at", new Date().toISOString()).select("user_id").maybeSingle();
      if (error?.code === "23505") throw new CustomerSyncError("customer_conflict", 409);
      if (error || !data) throw new Error("sync_write_failed");
    };

    try {
      const result = await syncCustomer({ payer, reference: `avespet:${environment}:${user.id}`,
        customerId: claim.customerId, createPending: claim.createPending, request: asaasRequest, save });
      log(result.status);
      return json({ environment, ...result }, result.status === "created" ? 201 : 200);
    } finally {
      try {
        const { error: deleteError } = await table().delete().match(locked)
          .is("asaas_customer_id", null).eq("create_pending", false);
        const { error: unlockError } = await table().update({ lock_token: null, lock_expires_at: null }).match(locked);
        if (deleteError || unlockError) log("lock_cleanup_failed");
      } catch {
        log("lock_cleanup_failed");
      }
    }
  } catch (error) {
    if (error instanceof CustomerSyncError) {
      log(error.code);
      return failure(error.code, error.status);
    }
    if (error instanceof AsaasApiError) {
      log(error.category);
      if (error.category === "not_configured") return failure("not_configured", 503);
      if (error.status === 400) return failure("provider_rejected", 422);
      return failure("provider_unavailable", 503);
    }
    log("internal_error");
    return failure("internal_error", 500);
  }
}));
