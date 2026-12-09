import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, BrainCircuit, Clock, FlaskConical, MousePointerClick, RefreshCw, ShoppingBag, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

type Api = { apiFetch: (url: string, options?: RequestInit) => Promise<any>; baseUrl: string; refreshSignal?: number };
type Campaign = { title?: string; attribution_hours?: number; id: string; country: string; account_type: string; qty_added: number; uploaded_at: string; processed_at: string | null };
type Explanation = { summary: string; engagement: string[]; holdout: string; limitations: string[]; next_steps: string[] };

const field = "bg-background border border-input rounded-md px-3 py-2 text-sm min-w-0";
const time = (value?: string | null) => value ? new Date(value).toLocaleString() : "—";
const percent = (value: number | null) => value === null ? "—" : `${(value * 100).toFixed(1)}%`;
const money = (revenue: Record<string, number> = {}) => {
  const parts = Object.entries(revenue).filter(([, value]) => value !== 0).map(([currency, value]) => `${currency === "INR" ? "₹" : currency === "USDT" ? "$" : `${currency} `}${value.toFixed(2)}`);
  return parts.length ? parts.join(" · ") : "₹0.00";
};
const campaignName = (campaign: Campaign) => `${new Date(campaign.uploaded_at).toLocaleString()} · ${campaign.title || `${campaign.country} ${campaign.account_type} · ${campaign.qty_added} added`}`;

function Metric({ label, value, note, icon }: { label: string; value: React.ReactNode; note?: string; icon: React.ReactNode }) {
  return <div className="glass rounded-xl p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div><div className="text-2xl font-bold mt-2">{value}</div>{note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}</div>;
}

export default function CampaignInsights({ apiFetch, baseUrl, refreshSignal = 0 }: Api) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selected, setSelected] = useState("");
  const [report, setReport] = useState<any>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [generatedAt, setGeneratedAt] = useState("");
  const [loading, setLoading] = useState(true), [reportLoading, setReportLoading] = useState(false), [explaining, setExplaining] = useState(false);
  const [reportRefresh, setReportRefresh] = useState(0);
  const [error, setError] = useState(""), [aiError, setAiError] = useState("");
  const requestVersion = useRef(0);

  const loadCampaigns = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await apiFetch(`${baseUrl}/admin-api?action=marketing_campaigns`);
      if (result.error) throw new Error(result.error);
      const rows = result.campaigns || [];
      setCampaigns(rows);
      setSelected(current => rows.some((campaign: Campaign) => campaign.id === current) ? current : rows[0]?.id || "");
      setReportRefresh(value => value + 1);
      if (!rows.length) { setReport(null); setExplanation(null); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load restock campaigns"); }
    finally { setLoading(false); }
  }, [apiFetch, baseUrl]);

  useEffect(() => { loadCampaigns(); }, [loadCampaigns, refreshSignal]);

  useEffect(() => {
    if (!selected) { requestVersion.current++; setReport(null); setExplanation(null); setReportLoading(false); return; }
    const version = ++requestVersion.current;
    setReportLoading(true); setError(""); setAiError(""); setExplanation(null); setReport(null);
    apiFetch(`${baseUrl}/admin-api?action=marketing_campaign&restock_id=${encodeURIComponent(selected)}`).then(result => {
      if (result.error) throw new Error(result.error);
      if (version === requestVersion.current) setReport(result.report);
    }).catch(cause => { if (version === requestVersion.current) setError(cause instanceof Error ? cause.message : "Could not load this campaign"); })
      .finally(() => { if (version === requestVersion.current) setReportLoading(false); });
  }, [apiFetch, baseUrl, selected, refreshSignal, reportRefresh]);

  const explain = async () => {
    if (!selected || explaining) return;
    setExplaining(true); setAiError(""); setExplanation(null);
    try {
      const result = await apiFetch(`${baseUrl}/admin-api?action=marketing_campaign_explain`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restock_id: selected }) });
      if (result.error) throw new Error(result.error);
      setExplanation(result.explanation); setGeneratedAt(result.generated_at);
    } catch (cause) { setAiError(cause instanceof Error ? cause.message : "The AI explanation could not be generated"); }
    finally { setExplaining(false); }
  };

  const engagement = report?.engagement, comparison = report?.comparison;
  const hours = report?.window?.hours ?? 24;
  return <section className="space-y-5" aria-label="Campaign Insights">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <div><h2 className="text-xl font-bold flex items-center gap-2"><BrainCircuit className="text-primary" />Campaign Insights</h2><p className="text-xs text-muted-foreground mt-1"></p></div>
      <Button variant="outline" onClick={loadCampaigns} disabled={loading || reportLoading}><RefreshCw className={loading || reportLoading ? "animate-spin" : ""} />Refresh campaigns</Button>
    </div>

    <div className="glass rounded-xl p-4 flex flex-wrap items-end gap-3">
      <label className="text-xs text-muted-foreground flex-1 min-w-[260px]">Campaign run
        <select aria-label="Campaign run" className={`${field} w-full mt-1`} value={selected} disabled={loading || !campaigns.length || explaining} onChange={event => setSelected(event.target.value)}>
          {!campaigns.length && <option value="">No campaign runs</option>}
          {campaigns.map(campaign => <option key={campaign.id} value={campaign.id}>{campaignName(campaign)}</option>)}
        </select>
      </label>
      <Button onClick={explain} disabled={!report || explaining || reportLoading}><Sparkles />{explaining ? "Explaining campaign…" : "Explain with AI"}</Button>
    </div>

    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    {loading && !campaigns.length && <p className="text-sm text-muted-foreground">Loading campaigns…</p>}
    {!loading && !campaigns.length && !error && <div className="glass rounded-xl p-8 text-center"><ShoppingBag className="mx-auto text-muted-foreground mb-3" /><h3 className="font-semibold">No campaign runs yet</h3><p className="text-sm text-muted-foreground mt-2">No campaign runs recorded.</p></div>}
    {reportLoading && <p className="text-sm text-muted-foreground">Loading campaign metrics…</p>}

    {report && !reportLoading && <>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />Uploaded {time(report.campaign.uploaded_at)}</span>
        <span>{report.campaign.processed_at ? "Processing complete" : "Still processing"}</span>
        <span>{hours === 0 ? "Service message — no sales attribution" : report.window.complete ? `${hours}-hour window complete` : `${report.window.hours_observed}h of the ${hours}-hour window observed`}</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Metric label="Audience" value={engagement.audience} icon={<Users className="w-4 h-4" />} />
        <Metric label="Alerts sent" value={engagement.sent} note={`${engagement.failed} failed · ${engagement.suppressed} suppressed`} icon={<ShoppingBag className="w-4 h-4" />} />
        <Metric label="Unique tappers" value={engagement.tapped} note={`${percent(engagement.tap_rate)} of sent alerts`} icon={<MousePointerClick className="w-4 h-4" />} />
        <Metric label="Buy taps" value={engagement.buy_clicks} note={`${engagement.notify_clicks} notify · ${engagement.stop_clicks} stop`} icon={<MousePointerClick className="w-4 h-4" />} />
        <Metric label={hours ? `Buyers in ${hours}h` : "Buyers (not applicable)"} value={engagement.buyers_24h} note={`${percent(engagement.buyer_rate_24h)} of sent alerts`} icon={<ShoppingBag className="w-4 h-4" />} />
        <Metric label="Attributed revenue" value={<span className="text-lg">{money(engagement.revenue)}</span>} note="Not necessarily incremental" icon={<ShoppingBag className="w-4 h-4" />} />
      </div>

      <div className="glass rounded-xl overflow-hidden">
        <h3 className="font-semibold p-4">Engagement by audience</h3>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-y border-border">{["Audience", "Recipients", "Sent", "Tapped", "Tap rate", `Buyers in ${hours}h`, "Buyer rate", "Revenue"].map(heading => <th key={heading} className="text-left text-muted-foreground font-medium p-3 whitespace-nowrap">{heading}</th>)}</tr></thead><tbody>
          {Object.entries(engagement.by_audience).filter(([, row]: any) => row.recipients > 0).map(([key, row]: any) => { const labels: Record<string, string> = { subscriber: "Automatic stock subscribers", viewed: "Recent sold-out viewers", vip: "VIP buyers", lifecycle: "Lifecycle customers", all: "Custom · everyone", prospect: "Custom · prospects", first_order: "Custom · first-order buyers", repeat_active: "Custom · active repeat buyers", at_risk: "Custom · at-risk customers", lapsed: "Custom · lapsed customers" }; return <tr key={key} className="border-b border-border/50"><td className="p-3">{labels[key] || key.replace(/_/g, " ")}{key === "subscriber" && <span className="block text-xs text-muted-foreground">Not randomized</span>}</td><td className="p-3">{row.recipients}</td><td className="p-3">{row.sent}</td><td className="p-3">{row.tapped}</td><td className="p-3">{percent(row.tap_rate)}</td><td className="p-3">{row.buyers_24h}</td><td className="p-3">{percent(row.buyer_rate_24h)}</td><td className="p-3">{money(row.revenue)}</td></tr>; })}
        </tbody></table></div>
      </div>

      <div className="glass rounded-xl p-4 space-y-4">
        <div><h3 className="font-semibold flex items-center gap-2"><FlaskConical className="w-4 h-4 text-accent" />Treatment vs. holdout</h3><p className="text-xs text-muted-foreground mt-1">Only randomized campaign recipients are compared. Automatic stock subscribers are excluded.</p></div>
        <div className="grid md:grid-cols-2 gap-4">
          {[["Got the alert", comparison.treatment], ["Holdout — no alert", comparison.holdout]].map(([label, group]: any) => <div key={label} className="border border-border rounded-lg p-4"><h4 className="font-medium">{label}</h4><div className="grid grid-cols-2 gap-3 mt-3 text-sm"><div><p className="text-xs text-muted-foreground">Customers</p><p className="text-xl font-bold">{group.customers}</p></div><div><p className="text-xs text-muted-foreground">Buyers in {hours}h</p><p className="text-xl font-bold">{group.buyers}</p></div><div><p className="text-xs text-muted-foreground">Buyer rate</p><p className="font-semibold">{percent(group.buyer_rate)}</p></div><div><p className="text-xs text-muted-foreground">Attributed revenue</p><p className="font-semibold">{money(group.revenue)}</p></div></div></div>)}
        </div>
        <div className="flex flex-wrap gap-6 text-sm border-y border-border py-3"><span>Conversion difference: <strong>{comparison.conversion_difference_pp === null ? "—" : `${comparison.conversion_difference_pp >= 0 ? "+" : ""}${comparison.conversion_difference_pp.toFixed(2)} percentage points`}</strong></span><span>Relative lift: <strong>{comparison.relative_lift === null ? "—" : `${comparison.relative_lift >= 0 ? "+" : ""}${(comparison.relative_lift * 100).toFixed(1)}%`}</strong></span></div>
        <ul className="space-y-1 text-xs text-muted-foreground">{comparison.notes.map((note: string) => <li key={note} className="flex gap-2"><AlertTriangle className="w-3.5 h-3.5 shrink-0 text-warning" />{note}</li>)}</ul>
      </div>

      <div className="glass rounded-xl p-5 space-y-4" aria-live="polite">
        <div><h3 className="font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" />AI campaign explanation</h3><p className="text-xs text-muted-foreground mt-1">The model receives aggregate metrics only, never customer identities.</p></div>
        {aiError && <p role="alert" className="text-destructive text-sm">{aiError}</p>}
        {explaining && <p className="text-sm text-muted-foreground">Reading the campaign metrics and preparing a careful explanation…</p>}
        {!explanation && !explaining && !aiError && <p className="text-sm text-muted-foreground">Select <strong>Explain with AI</strong> when you want an interpretation of this campaign.</p>}
        {explanation && <>
          <p className="text-sm leading-6">{explanation.summary}</p>
          <div className="grid md:grid-cols-2 gap-4">
            <div><h4 className="text-sm font-semibold mb-2">Engagement</h4><ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">{explanation.engagement.map(item => <li key={item}>{item}</li>)}</ul></div>
            <div><h4 className="text-sm font-semibold mb-2">Holdout interpretation</h4><p className="text-sm text-muted-foreground">{explanation.holdout}</p></div>
            <div><h4 className="text-sm font-semibold mb-2">Limitations</h4><ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">{explanation.limitations.map(item => <li key={item}>{item}</li>)}</ul></div>
            <div><h4 className="text-sm font-semibold mb-2">Suggested next steps</h4><ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">{explanation.next_steps.map(item => <li key={item}>{item}</li>)}</ul></div>
          </div>
          <p className="text-xs text-muted-foreground">Generated {time(generatedAt)} · AI interpretation is decision support, not proof of causation.</p>
        </>}
      </div>
    </>}
  </section>;
}
