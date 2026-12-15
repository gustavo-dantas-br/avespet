import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";
import { asaasRequest, type AsaasEnvironment } from "./asaasClient.ts";
import { isCustomerId } from "../asaas-customer/sync.ts";
import { normalizeDocument } from "../asaas-customer/validation.ts";

const text = (...values: unknown[]) =>
  values.find((value): value is string => typeof value === "string" && Boolean(value.trim()))?.trim() ?? "";

type Customer = {
  id: string;
  cpfCnpj: string;
  name?: string;
  mobilePhone?: string;
  phone?: string;
  postalCode?: string;
  address?: string;
  addressNumber?: string;
  complement?: string;
  province?: string;
  cityName?: string;
  state?: string;
};

export async function loadCheckoutDetails(db: SupabaseClient, user: User, environment: AsaasEnvironment) {
  const [profile, address, link] = await Promise.all([
    db.from("perfil_criador").select("data").eq("user_id", user.id).maybeSingle(),
    db.from("perfil_criador_privado").select("cep,endereco,numero,complemento,bairro,cidade,uf")
      .eq("user_id", user.id).maybeSingle(),
    db.from("asaas_customers").select("document,asaas_customer_id")
      .match({ user_id: user.id, environment }).maybeSingle(),
  ]);
  if (profile.error || address.error || link.error) throw profile.error ?? address.error ?? link.error;

  const publicProfile = profile.data?.data ?? {};
  const meta = user.user_metadata ?? {};
  const savedAddress = address.data;
  const customerId = link.data?.asaas_customer_id;
  let payer: Customer | undefined;
  if (isCustomerId(customerId)) {
    const customer = await asaasRequest<Customer>(`/customers/${customerId}`, { signal: AbortSignal.timeout(3500) })
      .catch(() => null);
    if (customer?.id === customerId && normalizeDocument(customer.cpfCnpj) === link.data?.document) payer = customer;
  }

  return {
    name: text(publicProfile.nomeCompleto, meta.nomeCompleto, meta.name, payer?.name,
      [text(publicProfile.nome, meta.nome), text(publicProfile.sobrenome, meta.sobrenome)].filter(Boolean).join(" ")).slice(0, 100),
    email: user.email ?? "",
    cpfCnpj: text(link.data?.document),
    mobilePhone: text(publicProfile.whatsapp, meta.telefone, meta.whatsapp, user.phone, payer?.mobilePhone, payer?.phone).slice(0, 19),
    address: savedAddress ? {
      postalCode: text(savedAddress.cep),
      street: text(savedAddress.endereco),
      number: text(savedAddress.numero),
      complement: text(savedAddress.complemento),
      district: text(savedAddress.bairro),
      city: text(savedAddress.cidade),
      state: text(savedAddress.uf),
    } : {
      postalCode: text(payer?.postalCode),
      street: text(payer?.address),
      number: text(payer?.addressNumber),
      complement: text(payer?.complement),
      district: text(payer?.province),
      city: text(payer?.cityName),
      state: text(payer?.state),
    },
  };
}
