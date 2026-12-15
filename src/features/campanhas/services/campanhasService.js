import { supabase } from "../../../supabaseClient";

const TABELA = "solicitacoes_campanhas_aves";

const checkoutErrors = {
  invalid_ad: "Selecione um anúncio da sua conta que esteja em análise ou publicado.",
  invalid_contact: "Confira seu nome, WhatsApp e a região da divulgação.",
  email_unverified: "Confirme o e-mail da sua conta antes de continuar.",
  total_changed: "O preço do pacote mudou. Atualize a página e confira o valor.",
  package_unavailable: "Este pacote está indisponível.",
  unavailable: "O pagamento de campanhas está indisponível no momento.",
};

export async function iniciarCompraCampanha({ anuncioId, pacote, priceCents, ...contact }) {
  const { data, error } = await supabase.functions.invoke("campaign-checkout", {
    body: { action: "open", adId: anuncioId, packageCode: pacote, priceCents, contact },
  });
  if (data?.orderId && !error) return data;
  const details = await error?.context?.json?.().catch(() => null);
  throw new Error(checkoutErrors[details?.code] || "Não foi possível abrir o pagamento. Tente novamente.");
}

export async function listarCampanhasAdmin() {
  const { data, error } = await supabase
    .from(TABELA)
    .select("id, anuncio_id, pacote, nome_contato, whatsapp, email, cidade, uf, area_alvo, descricao_ave, status, valor, observacoes_admin, created_at, atualizado_em")
    .eq("direct_checkout", false)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function atualizarCampanhaAdmin(id, alteracoes) {
  const permitidos = ["solicitada", "em_orcamento", "aguardando_pagamento", "paga", "em_execucao", "concluida", "cancelada"];
  if (alteracoes.status && !permitidos.includes(alteracoes.status)) throw new Error("Status de campanha inválido.");
  const atualizacao = {};
  if (alteracoes.status) atualizacao.status = alteracoes.status;
  if (alteracoes.valor !== undefined) atualizacao.valor = alteracoes.valor === "" ? null : Number(alteracoes.valor);
  if (alteracoes.observacoes_admin !== undefined) atualizacao.observacoes_admin = alteracoes.observacoes_admin;
  atualizacao.atualizado_em = new Date().toISOString();
  const { error } = await supabase.from(TABELA).update(atualizacao).eq("id", id).eq("direct_checkout", false);
  if (error) throw error;
}

export async function listarPacotesPublicos(){const {data,error}=await supabase.from("campaign_packages").select("code,name,description,reach_label,duration_days,radius_km,price_cents,sort_order,reach_min,reach_max").order("sort_order");if(error)throw error;return data||[];}
