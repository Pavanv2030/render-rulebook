export interface RestockCampaign {
  id: string;
  country: string;
  account_type: string;
  qty_added: number;
  uploaded_at: string;
  processed_at: string | null;
  title?: string;
  attribution_hours?: number;
}

export interface CampaignMessage {
  id: string;
  chat_id: string;
  audience: "subscriber" | "viewed" | "vip" | string;
  arm: "treatment" | "holdout" | string;
  status: string;
  suppression_reason: string | null;
  created_at: string;
  sent_at: string | null;
  attribution_hours?: number;
}

export interface CampaignClick {
  message_id: string;
  action: string;
  clicked_at: string;
}

export interface CampaignOrder {
  id?: string;
  attributed_message_id?: string;
  customer_id: string;
  amount: number | null;
  currency: string | null;
  status: string;
  delivered_at: string | null;
}

const DAY = 86_400_000;
const emptyRevenue = () => ({ INR: 0, USDT: 0 });
const rate = (part: number, whole: number) => whole ? part / whole : null;
const roundMoney = (value: number) => Math.round(value * 100) / 100;

function attributed(messages: CampaignMessage[], orders: CampaignOrder[], now: number) {
  let buyers = 0, orderCount = 0;
  const revenue: Record<string, number> = emptyRevenue();
  for (const message of messages) {
    const anchor = Date.parse(message.sent_at || message.created_at);
    if (!Number.isFinite(anchor)) continue;
    const hits = orders.filter(order => {
      const delivered = Date.parse(order.delivered_at || "");
      return (!order.attributed_message_id || order.attributed_message_id === message.id) && order.customer_id === message.chat_id && order.status === "delivered" && Number.isFinite(delivered) && delivered >= anchor && delivered < anchor + (message.attribution_hours ?? 24) * 3600000 && delivered <= now;
    });
    if (hits.length) buyers++;
    orderCount += hits.length;
    for (const order of hits) {
      const currency = (order.currency || "INR").toUpperCase();
      revenue[currency] = (revenue[currency] || 0) + Number(order.amount || 0);
    }
  }
  for (const currency of Object.keys(revenue)) revenue[currency] = roundMoney(revenue[currency]);
  return { customers: messages.length, buyers, orders: orderCount, buyer_rate: rate(buyers, messages.length), revenue };
}

function audienceMetrics(messages: CampaignMessage[], clicks: CampaignClick[], orders: CampaignOrder[], now: number) {
  const sent = messages.filter(message => message.status === "sent");
  const sentIds = new Set(sent.map(message => message.id));
  const tapped = new Set(clicks.filter(click => sentIds.has(click.message_id)).map(click => click.message_id)).size;
  const result = attributed(sent, orders, now);
  return {
    recipients: messages.length,
    sent: sent.length,
    tapped,
    tap_rate: rate(tapped, sent.length),
    buyers_24h: result.buyers,
    buyer_rate_24h: result.buyer_rate,
    revenue: result.revenue,
  };
}

export function buildCampaignReport(campaign: RestockCampaign, messages: CampaignMessage[], clicks: CampaignClick[], orders: CampaignOrder[], now = Date.now()) {
  const hours = campaign.attribution_hours ?? 24;
  const sentMessages = messages.filter(message => message.status === "sent");
  const sentIds = new Set(sentMessages.map(message => message.id));
  const campaignClicks = clicks.filter(click => sentIds.has(click.message_id));
  const tapped = new Set(campaignClicks.map(click => click.message_id)).size;
  const uniqueAction = (action: string) => new Set(campaignClicks.filter(click => click.action === action).map(click => click.message_id)).size;
  const sent = sentMessages.length;
  const overallAttribution = attributed(sentMessages, orders, now);

  // Explicit subscribers were never randomized, so they must not enter the causal comparison.
  const randomizedTreatment = hours === 0 ? [] : messages.filter(message => message.audience !== "subscriber" && message.arm === "treatment" && message.status === "sent");
  const holdout = hours === 0 ? [] : messages.filter(message => message.audience !== "subscriber" && message.arm === "holdout" && message.status === "holdout");
  const treatment = attributed(randomizedTreatment, orders, now);
  const control = attributed(holdout, orders, now);
  const conversionDifference = treatment.buyer_rate === null || control.buyer_rate === null ? null : (treatment.buyer_rate - control.buyer_rate) * 100;
  const relativeLift = treatment.buyer_rate === null || control.buyer_rate === null || control.buyer_rate === 0 ? null : (treatment.buyer_rate - control.buyer_rate) / control.buyer_rate;

  const anchors = messages.map(message => Date.parse(message.sent_at || message.created_at)).filter(Number.isFinite);
  const latestAnchor = anchors.length ? Math.max(...anchors) : Date.parse(campaign.uploaded_at);
  const windowComplete = Number.isFinite(latestAnchor) && now >= latestAnchor + hours * 3600000;
  const notes: string[] = [];
  if (hours === 0) notes.push("Service care is not a promotional experiment; purchase attribution and holdout comparison do not apply.");
  if (!messages.length) notes.push("No audience or alert outcomes were recorded for this restock.");
  if (!campaign.processed_at) notes.push("This restock is still processing; engagement totals may change.");
  if (!windowComplete) notes.push(`The ${hours}-hour purchase-attribution window is still open; buyer totals are preliminary.`);
  if (!control.customers) notes.push("There is no randomized holdout group, so incremental impact cannot be estimated.");
  else if (!treatment.customers) notes.push("There are no randomized sent-alert recipients to compare with the holdout group.");
  else if (treatment.customers < 30 || control.customers < 30) notes.push("At least one randomized group has fewer than 30 customers; treat the difference as directional, not conclusive.");
  const subscriberCount = messages.filter(message => message.audience === "subscriber").length;
  if (subscriberCount) notes.push(`${subscriberCount} automatic stock subscriber${subscriberCount === 1 ? " is" : "s are"} reported separately because subscribers are never held out.`);

  return {
    campaign,
    generated_at: new Date(now).toISOString(),
    window: {
      hours,
      hours_observed: Math.round(Math.min(hours, Math.max(0, (now - Date.parse(campaign.uploaded_at)) / 3_600_000)) * 10) / 10,
      complete: windowComplete,
    },
    engagement: {
      audience: messages.length,
      sent,
      failed: messages.filter(message => message.status === "failed").length,
      suppressed: messages.filter(message => message.status === "suppressed").length,
      holdout: holdout.length,
      queued: messages.filter(message => ["queued", "sending", "unconfirmed"].includes(message.status)).length,
      tapped,
      tap_rate: rate(tapped, sent),
      buyers_24h: overallAttribution.buyers,
      buyer_rate_24h: overallAttribution.buyer_rate,
      revenue: overallAttribution.revenue,
      buy_clicks: uniqueAction("buy") + uniqueAction("checkout"),
      notify_clicks: uniqueAction("notify"),
      stop_clicks: uniqueAction("stop"),
      by_audience: Object.fromEntries([...new Set(["subscriber", "viewed", "vip", "lifecycle", ...messages.map(message => message.audience)])].map(audience => [audience, audienceMetrics(messages.filter(message => message.audience === audience), campaignClicks, orders, now)])),
    },
    comparison: {
      treatment,
      holdout: control,
      conversion_difference_pp: conversionDifference === null ? null : Math.round(conversionDifference * 100) / 100,
      relative_lift: relativeLift,
      assessment: !control.customers || !treatment.customers ? "no_comparison" : treatment.customers < 30 || control.customers < 30 ? "insufficient_data" : "directional",
      notes,
    },
  };
}

export type CampaignReport = ReturnType<typeof buildCampaignReport>;

// Only aggregate, non-identifying fields are exposed to the model.
export function campaignPrompt(report: CampaignReport) {
  return JSON.stringify({
    campaign: report.campaign,
    generated_at: report.generated_at,
    attribution_window: report.window,
    engagement: report.engagement,
    randomized_holdout_comparison: report.comparison,
    definitions: {
      tap_rate: "Unique sent messages with at least one button tap divided by alerts sent; Telegram reads are unavailable.",
      button_action_counts: "Unique sent messages associated with each action; repeated clicks of the same action on one message count once.",
      buyers_24h: "Unique recipients with an attributed delivered order inside the supplied attribution window; legacy field name retained. Each order belongs to the most recent eligible message or holdout assignment only.",
      revenue: "Delivered-order revenue inside that 24-hour window, separated by currency; attributed revenue is not necessarily incremental revenue.",
      relative_lift: "(Treatment buyer rate - holdout buyer rate) / holdout buyer rate; null when unavailable or the holdout rate is zero.",
    },
  });
}
