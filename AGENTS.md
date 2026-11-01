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