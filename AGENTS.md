# Architecture rules

- Inventory ZIP export runs in the browser using existing admin-authenticated signed file URLs; it never changes stock or delivery status.
- Keep selected-inventory download behavior available in both the React admin panel and the independently hosted standalone admin page.
- Razorpay admin tracking uses server-authenticated reports and a private event ledger; provider checks are observational and never credit wallets or trigger delivery because existing fulfillment is not retry-idempotent.
- Payment capture and fulfillment are separate statuses; missing historical orders or ledger evidence must be labeled unconfirmed, not assumed failed.