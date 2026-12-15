export type CampaignEmailKind = "payment_confirmed" | "publications_approved" | "campaign_ended";

type TemplateData = {
  order_id: string;
  kind: CampaignEmailKind;
  campaign_name: string;
  amount_cents: number;
  started_at?: string | null;
  scheduled_end_at?: string | null;
  duration_days?: number | null;
  ad_region?: string | null;
  includes_meta?: boolean | null;
  actual_reach?: number | null;
  impressions?: number | null;
};

const campaignUrl = "https://www.avespet.com.br/minhas-campanhas";
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numbers = new Intl.NumberFormat("pt-BR");
const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? "");

const content = {
  payment_confirmed: {
    subject: "AvesPet | Pagamento da campanha confirmado",
    title: "Pagamento confirmado",
    details: "Recebemos o pagamento da sua campanha. Nossa equipe vai analisar os dados da divulgação antes de iniciar as publicações.",
    next: "Avisaremos por e-mail assim que a equipe aprovar o início da divulgação.",
  },
  publications_approved: {
    subject: "AvesPet | Vamos iniciar a divulgação da sua campanha",
    title: "Divulgação aprovada",
    details: "Nossa equipe concluiu a análise dos dados da sua campanha. Vamos iniciar as publicações conforme o pacote contratado.",
    next: "Você pode acompanhar a situação da campanha na sua conta.",
  },
  campaign_ended: {
    subject: "AvesPet | Sua campanha foi encerrada",
    title: "Campanha encerrada",
    details: "O período de divulgação da sua campanha terminou.",
    next: "Você pode consultar o histórico da campanha na sua conta.",
  },
};

export function campaignEmailTemplate(data: TemplateData) {
  const { order_id, kind, campaign_name, amount_cents, started_at, scheduled_end_at, duration_days,
    ad_region, includes_meta, actual_reach, impressions } = data;
  const template = kind === "publications_approved" && scheduled_end_at ? {
    ...content.publications_approved,
    subject: "AvesPet | Sua campanha começou",
    title: "Campanha iniciada",
    details: "Nossa equipe concluiu a análise e iniciou a divulgação conforme o pacote contratado.",
  } : content[kind];
  const lines = [`Campanha: ${campaign_name}`, `Pedido: ${order_id}`];
  if (kind === "payment_confirmed") lines.push(`Valor confirmado: ${currency.format(amount_cents / 100)}`);
  if (kind !== "payment_confirmed" && started_at && scheduled_end_at) {
    lines.push(`Início: ${date.format(new Date(started_at))}`, `Término: ${date.format(new Date(scheduled_end_at))} (horário de Brasília)`);
    if (duration_days) lines.push(`Duração: ${duration_days} dia${duration_days === 1 ? "" : "s"}`);
    if (includes_meta != null) lines.push(includes_meta ? "Canais: Facebook e Instagram" : "Canal: site AvesPet");
    if (ad_region) lines.push(`Região: ${ad_region}`);
  }
  if (kind === "campaign_ended") {
    if (actual_reach != null) lines.push(`Pessoas alcançadas: ${numbers.format(actual_reach)}`);
    if (impressions != null) lines.push(`Impressões: ${numbers.format(impressions)}`);
  }
  const text = [template.title, template.details, lines.join("\n"),
    template.next, `Acompanhe em Minhas campanhas: ${campaignUrl}`, "Equipe AvesPet"].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f7f4;color:#183b2e;font-family:Arial,sans-serif">
    <div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #dce7e0;border-radius:16px;padding:24px">
      <p style="margin-top:0;color:#174b3b"><strong>AvesPet</strong></p>
      <h1 style="font-size:24px">${template.title}</h1>
      <p>${template.details}</p>
      <p>${lines.map(escapeHtml).join("<br>")}</p>
      <p>${template.next}</p>
      <p><a href="${campaignUrl}" style="display:inline-block;background:#174b3b;color:#fff;padding:12px 16px;border-radius:8px;text-decoration:none">Acompanhar campanha</a></p>
      <p style="font-size:14px">Equipe AvesPet</p>
    </div></body></html>`;
  return { subject: template.subject, text, html };
}
