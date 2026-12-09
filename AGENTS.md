# Architecture rules

- Inventory ZIP export runs in the browser using existing admin-authenticated signed file URLs; it never changes stock or delivery status.
- Keep selected-inventory download behavior available in both the React admin panel and the independently hosted standalone admin page.
- Razorpay admin tracking uses server-authenticated reports and a private event ledger; provider checks are observational and never credit wallets or trigger delivery because existing fulfillment is not retry-idempotent.
- Payment capture and fulfillment are separate statuses; missing historical orders or ledger evidence must be labeled unconfirmed, not assumed failed.
- Admin operational lists use counted server-side pages with page-scoped selection; aggregate summaries must not derive totals from a displayed page.
- Single and bulk payment decisions share a conditional claim of an undelivered payment-review order; only the winning request can notify or invoke delivery, preventing repeated admin processing.
- Keep customer history, messaging, blocking, and wallet/top-up tools available in both admin pages through the existing server-authenticated admin API.
- Stock planning and action-queue calculations are shared server-side and read-only; coverage uses delivery-dated demand less current backlog, never implied automatic fulfillment.
- Customer overview notes and stock thresholds are private service-role tables behind admin authentication; customer histories use explicit IDs, and support sessions must not be inferred as customer identities.
- Wallet purchases and seller credit/hold/reversal operations use service-only transactional functions with locked order/session records, so partial failures roll back and concurrent requests cannot double-process.
- Inventory delivery reserves rows with SKIP LOCKED and a durable order claim; never release or automatically resend stock after an ambiguous Telegram send, because acceptance may have succeeded.
- Admin browser login exchanges the existing password for a one-hour origin-bound signed token held only in memory; shared server verification also protects uploads and exact service-role delivery calls.
- Encrypt Telegram submission and seller-state sessions with server-secret AES-GCM; only authorized server exports decrypt them, and legacy conversion uses compare-and-swap writes.
- Support chat requires a server-issued signed session token and bounded validated messages, because a known conversation UUID alone is not authorization.- Restock marketing alerts are sent by the service-only restock-alerts function, triggered by uploads; audience is limited to automatic sold-out subscriptions, recent sold-out viewers and VIP buyers, with an idempotency key per restock and customer so retries never double-send.
- Marketing rules (VIP, caps, quiet hours, stable holdout) live in _shared/marketing.ts with tests; automatic stock subscribers are never held out, and the holdout comparison is the only causal measure.
- Campaign Insights uses admin-authenticated aggregate reports and on-demand AI explanations; never send customer identities to the model, and never let analysis mutate campaigns, orders, or alert settings.

- Lifecycle and admin-created custom campaigns share server-side segmentation and transactional customer message claims with restocks, so cross-campaign caps and duplicate protection cannot race; the managed 15-minute cron entrypoint also evaluates custom one-time and recurring IST schedules.
