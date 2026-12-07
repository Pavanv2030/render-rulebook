# Restock Campaign AI Insights

## What admins will get
- A new **Campaign Insights** tab in both admin panels, placed beside Marketing.
- A campaign selector listing each restock by date, country, account type, and quantity added.
- A selected-campaign report showing audience size, alerts sent, failed/suppressed alerts, button taps, tap rate, 24-hour buyers, conversion, and attributed revenue.
- A treatment-versus-holdout comparison with conversion-rate difference, relative lift when calculable, and clear “not enough data” states.
- An **Explain with AI** button that generates a concise summary, notable engagement patterns, holdout interpretation, data limitations, and practical next steps.

## Accuracy and privacy
- Metrics come from the selected campaign’s actual restock, message, click, and delivered-order records; no figures are invented by the model.
- Customer identities are not sent to the model—only aggregated campaign metrics.
- Explicit Notify-me subscribers are identified separately because they are never held out; they are not presented as randomized treatment recipients.
- The AI is instructed to distinguish correlation from incremental impact, flag small or empty holdout groups, and avoid claiming statistical certainty.
- Generating an explanation never sends messages, changes campaign settings, or modifies orders.

## Technical implementation
- Add shared, testable campaign-metric calculations and admin-authenticated report/explanation endpoints to the existing admin operations API.
- Use Lovable AI Gateway through its server-side SDK with the workspace default text model; stream the model response on the server and return the completed explanation to the admin UI.
- Handle no campaigns, incomplete campaigns, missing holdouts, insufficient data, expired admin sessions, and AI failures without losing the selected campaign.
- Add focused tests for attribution windows, engagement rates, holdout comparisons, empty groups, and exclusion of non-randomized subscribers.
- Verify both admin panels, including campaign selection and the AI explanation flow, then deploy the updated admin function.

## Rollout
- Update the project roadmap with this feature.
- No database schema change is required; existing private marketing tables remain service-role only.
