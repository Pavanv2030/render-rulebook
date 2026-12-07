import type {} from "./ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway";
import { campaignPrompt, type CampaignReport } from "./campaign-insights.ts";

export interface CampaignExplanation {
  summary: string;
  engagement: string[];
  holdout: string;
  limitations: string[];
  next_steps: string[];
}

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string", description: "A concise admin-facing campaign assessment." },
    engagement: { type: "array", items: { type: "string" }, description: "Up to three grounded observations about delivery and button engagement." },
    holdout: { type: "string", description: "Careful interpretation of the randomized treatment and holdout comparison." },
    limitations: { type: "array", items: { type: "string" }, description: "Data-quality, maturity, sample-size, and attribution caveats." },
    next_steps: { type: "array", items: { type: "string" }, description: "Up to three practical, non-destructive actions for the next campaign." },
  },
  required: ["summary", "engagement", "holdout", "limitations", "next_steps"],
} as const;

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

export function parseCampaignExplanation(text: string): CampaignExplanation {
  const value = JSON.parse(text);
  const list = (key: string) => Array.isArray(value?.[key]) && value[key].length <= 5 && value[key].every((item: unknown) => validText(item, 800));
  if (!validText(value?.summary, 2000) || !validText(value?.holdout, 2000) || !list("engagement") || !list("limitations") || !list("next_steps")) throw new Error("The AI returned an incomplete campaign explanation");
  return { summary: value.summary.trim(), engagement: value.engagement, holdout: value.holdout.trim(), limitations: value.limitations, next_steps: value.next_steps };
}

export async function explainCampaign(report: CampaignReport): Promise<CampaignExplanation> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: "You are a careful senior marketing analyst explaining a Telegram restock campaign to an administrator. Use only the supplied aggregate metrics and definitions. Never invent values, customer details, external benchmarks, statistical significance, or causes. Distinguish attributed purchases from incremental purchases. Explicit Notify-me subscribers are not randomized and must not be treated as treatment or holdout. If the comparison is absent, small, or immature, say so plainly. Telegram button taps are measurable; message reads are not. Write concise, plain English for a business admin. Do not recommend sending more messages to people who stopped alerts. Return only the requested JSON object.",
    input: `Explain this restock campaign using the supplied data. Give grounded engagement observations, interpret the holdout comparison cautiously, state limitations, and suggest practical next steps.\n\n${campaignPrompt(report)}`,
    text: { format: { type: "json_schema", name: "restock_campaign_insight", schema, strict: true } },
  });
  let text = "", refusal = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
    if (event.type === "response.refusal.delta") refusal += event.delta;
  }
  if (refusal) throw new Error(`The model declined this analysis: ${refusal}`);
  if (!text.trim()) throw new Error("The AI returned an empty campaign explanation");
  return parseCampaignExplanation(text);
}

export function campaignAiFailure(error: unknown) {
  if (!(error instanceof GatewayError)) return { status: 500, error: error instanceof Error && error.message.startsWith("The model declined") ? error.message : "The campaign explanation could not be completed. Your selected campaign is unchanged." };
  console.error("Campaign AI gateway failure", { code: error.code, httpStatus: error.httpStatus, outcome: error.outcome, ids: error.ids });
  if (error.code === "payment_required") return { status: 402, error: "AI credits need attention before an explanation can be generated." };
  if (error.code === "rate_limited") return { status: 429, error: "The AI service is busy. Please wait before requesting another explanation." };
  if (error.code === "configuration_error" || error.code === "authentication_error") return { status: 503, error: "The AI connection is not configured correctly. Please contact the workspace administrator." };
  if (error.code === "permission_denied") return { status: 503, error: "The workspace does not currently allow this AI model." };
  return { status: 503, error: "The AI explanation did not complete. No automatic retry was made; you can request it again after checking the request logs." };
}
