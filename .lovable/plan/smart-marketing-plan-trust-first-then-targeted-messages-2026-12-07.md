# Smart Marketing Plan: Trust First, Then Targeted Messages

## Goal
Sell more to people who already want stock, without spamming them. We stop sending everyone the same thing. We start with alerts customers ask for, prove they bring in real extra profit, and only then add more. The big brands are ideas to borrow, not proof that something works for us.

## What we borrow from the big brands
| Brand | Public idea | How we use it |
|---|---|---|
| Amazon | "Notify me" alerts you sign up for, which clearly don't hold stock for you | Back-in-stock alerts, with "stock isn't held for you" in the message |
| MakeMyTrip | Alerts on the routes you said you care about | Alerts only for the country and type a customer follows |
| Zomato Gold | Clear, concrete perks with written terms | Rewards come later, with written rules, and only if the numbers work |
| Swiggy | Trust, reliable service and quick support keep customers coming back | Fix complaints and support before sending more messages |

Rules everywhere: send only what's relevant, show only real stock and urgency (no fake timers, no made-up scarcity, per India's dark-pattern rules), one clear button, and judge results by extra profit, not by how many messages were sent.

## Stage 0: Trust and data check (before any new campaign)
- Confirm we're allowed to sell and transfer each product type we promote. Promote nothing that fails this check.
- Replace "100% working guarantee" with a promise we can keep: what's delivered, what "working" means, how fast we reply, what proof the customer needs, and the exact replacement or refund rule.
- Track trust numbers: delivery success rate, frozen or failed rate by product type and supplier batch, time to first reply, time to resolve, replacement and refund rate, complaint rate.
- No marketing messages go to a customer who has an open complaint, a failed delivery, or a pending refund or replacement.
- Record today's starting numbers (sales, repeat rate, profit) so later results have something to compare against.

## How we know what each customer did
- Every button in the bot sends a hidden code to our server, like `country_US`, `type_regular` or `alert_stock_US_regular`. That's how we know exactly who tapped what, and when.
- Already built: when a type is sold out, the bot shows "🔔 Notify when Regular back", and taps are saved in the stock alerts list.
- New: whenever a customer opens a country and sees it sold out, we save "customer X checked USA Regular at 12:05, sold out", even if they don't tap Notify me.
- Purchases come from delivered orders: country, type, quantity and date.

## Who gets a restock alert (nobody else does)
1. Tapped Notify me for that exact country and type (highest priority).
2. Checked that sold-out country and type in the last 48 hours (one alert only).
3. High-value buyers of that country and type (see below).
Everyone else gets nothing. Each customer gets at most one alert per restock.

## High-value customers
Calculated every day from delivered orders, not refunded or failed ones:
- VIP: at least 5 delivered orders, or in the top 10% by spend in the last 90 days, and bought within the last 30 days.
- Regular buyer: at least 3 delivered orders, still buying at their normal pace.
- Their usual products: the countries and types they bought in the last 60 days.
VIPs get restock alerts for their usual products without having to tap Notify me, and they get them first (a few minutes before everyone else, as an early-access perk). The admin panel will show the VIP list with order count, spend and last purchase.

## Sold-out visitors get an alert when stock arrives (first pilot)
How it works for the customer:
1. A customer opens the bot and checks a country/type that's sold out.
2. The bot replies: "🇺🇸 USA Regular is sold out right now. Want a message the moment it's back?" with buttons **🔔 Notify me** and **No thanks**.
3. The bot records that they looked, even if they don't tap anything.
4. When you upload new stock for that country/type (website or admin bot), within about a minute:
   - Everyone who tapped **Notify me** gets: "✅ Back in stock! 🇺🇸 USA Regular: 40 accounts added 2 minutes ago, at ₹50 each. Stock isn't held for you. [Buy now] · [Stop these alerts]"
   - People who looked in the last 48 hours but didn't tap anything get a single one-time version of the same message, with a Stop button. After that they're never messaged again unless they tap Notify me.
5. "Added X minutes ago" is the real upload time, worked out when the message is sent. If stock sells out before they tap Buy now, the bot says so and offers Notify me again.

Rules: one alert per customer per restock, it counts toward the daily limit, it follows quiet hours (people who tapped Notify me can choose "alert me anytime"), and the holdout group still applies so we can measure extra sales.

## Customer permission and controls
- Customers choose which kinds of messages they want: Stock alerts, Reorder reminders, Offers, or Pause all. We record when and where they said yes.
- Opting out works immediately, including for messages already waiting to be sent.
- Every message has Pause or Stop buttons. The bot gets /alerts and /stopalerts.
- No automatic sign-up for stock alerts. After a purchase we offer it, and the customer taps to confirm.

## Customer stages (each customer is in exactly one)
Stages are checked in this order, and the first one that fits wins:
1. Open issue: unresolved complaint, refund or failed delivery. They get support messages only.
2. Prospect: joined but has never had an order delivered.
3. First order: exactly one delivered order.
4. Repeat active: two or more delivered orders, and still inside their normal gap between orders.
5. At risk: past their normal gap, but not yet lapsed.
6. Lapsed: well past their gap. This is a per-category starting point, not a fixed 30 days for everyone.

Kept separately from the stage:
- Value level (high or standard), based on net profit after discounts, refunds and support, not total spend.
- Product interest: what they explicitly follow, plus what they bought recently. Interest from an old purchase expires after a set number of days.

Buying-gap rules: a customer's own gap uses the middle value (median) of the gaps between their delivered orders, and only once they have at least 3 delivered orders. Otherwise we use the category's normal gap. Refunded, cancelled, disputed or failed orders don't count.

## Messages, in rollout order
1. Back in stock (pilot): triggered by a new upload, sent only to people who follow that exact country and type. Shows real quantity, price and when it was checked, and says stock isn't held for them.
2. First-order help: after the first delivery, short getting-started steps, a Get help button, and the plain-language replacement rule.
3. Reorder reminder: only for Repeat active customers. Timing is tested against a group that doesn't get it, not just sent on "day N". Skipped if the product is unavailable, they've already ordered, or they have an open issue.
4. Lapsed customers: only when there's a real reason, such as new stock in a type they follow. We compare three versions: no incentive, a free perk, and a small offer you approve.
5. Loyalty: postponed until repeat buying and profit numbers support it. We'd start with free perks (early access to fresh stock, faster support) before any wallet bonus.

Dropped from the first release: the daily 9 AM roundup to everyone. It becomes an optional weekly summary that customers choose to get. Also dropped: the 30-day win-back for everyone, automatic alert sign-up, and cash-like rewards.

## Message limits
- One shared limit per customer across all campaigns. We start with 2 a day and 6 a week, then adjust based on results.
- When there's no room left, priority goes: service updates first, then stock alerts they asked for, then other marketing.
- Quiet hours run on the customer's local time when we know it, otherwise India time (no marketing 10 PM–8 AM).
- Retries never send a message twice and never get around the limit.

## Measuring results
- Each customer is randomly placed in a holdout group (about 10%) that gets no marketing messages. They stay in it for the whole pilot and aren't reached by any other campaign.
- Main result: extra profit per eligible customer, holdout versus messaged, over a fixed buying window. Profit means after product cost, discounts or bonuses, payment fees, refunds and extra support.
- Other results: delivered orders, repeat rate, time until the next order, average order value.
- Warning signs: opt-outs and bot blocks, complaints, refunds, failure rate, support contacts.
- Purchases within 24 hours of a message are labelled "attributed", not "caused". Only the holdout comparison shows what a message caused.
- Customer journey report: eligible → put in a group → queued → sent → tapped → checkout started → paid → delivered → bought again. Each step shows why customers were skipped.
- With small numbers, show how uncertain the result is. Fix the test length before starting, and don't pick a winner from a handful of sales.
- A/B tests on wording only answer which text works better. The holdout answers whether messaging works at all.

## Admin panel: Marketing section (after the pilot shows what's needed)
The first version only shows the pilot's results and lets you turn things on and off. Later versions add preview and test-send to yourself, how many customers are eligible and why others are skipped, permission status, holdout and test groups, and a history of every change. Sending to a chosen group of customers comes last, with warnings about permission, stock accuracy and how many people it will reach.

## Channel
All marketing messages go through the Telegram customer bot (@airdro12pbot) only, using inline buttons.

## Message language
Every customer gets marketing messages in Hinglish (Hindi tone, English letters only), whatever bot language they chose. Order and support messages keep the customer's chosen language. The full templates are in the Hinglish templates file.

## Message templates (real live values only)
- Back in stock: "The [country/type] you asked us to watch is available again: [qty] at [price], checked [time]. Stock can change and isn't held for you. [View stock] · [Pause these alerts]"
- First order: "Order [ID] is delivered. To get started: [one step]. If anything isn't working, reply here. [Get help] · [Manage messages]"
- Reorder: "Need another [country/type]? Your last order was [date]. Available now: [qty] at [price]. [Check and reorder] · [Not now] · [Pause reminders]"
- Lapsed: "New [country/type] stock is available. [Browse stock] · [Stop these updates]"
Don't say "your usual" unless we're sure. No "guaranteed working". No fake countdowns or hidden charges.

## Technical details
- Service-role-only tables (RLS enabled, no public policies, GRANT to service_role):
  - `marketing_consents`: customer, category, channel, status, source, consented_at, revoked_at
  - `marketing_preferences`: customer, timezone, paused
  - `product_follows`: customer, country, type, source (explicit/purchase/viewed_sold_out), expires_at (48h for viewed), notified_restock_id
  - `marketing_assignments`: customer, experiment, arm (holdout/treatment/variant), stable
  - `marketing_messages`: customer, category, campaign, experiment, arm, idempotency_key (unique), status, provider message id, suppression_reason, sent_at
  - `marketing_clicks`: message, action, clicked_at
  - `marketing_settings`: caps, quiet hours, campaign switches
  - `customer_issues`: open complaint/refund/replacement flag used for suppression
- Retention: message and click logs kept for a set period (e.g. 180 days), then cleaned up.
- Shared server module `_shared/marketing-lifecycle.ts` handles stage priority, median gap with the minimum-history rule, interest expiry, caps and priority, quiet hours, and hash-based stable assignment. Each rule gets a unit test.
- The telegram-bot records a `viewed_sold_out` follow whenever a customer sees zero stock, and shows Notify me.
- Uploads (upload-master, admin-bot) queue a restock event (country, type, qty, uploaded_at). A function triggered right after upload sends the alerts immediately. It doesn't wait for the hourly run.
- Uploads also queue back-in-stock events. An hourly `marketing-scheduler` (protected by the cron secret) checks permission, suppression, caps, quiet hours and holdout, then sends through the existing rate-limited sender using the idempotency key.
- The telegram-bot handles `mk:<msgId>:<action>` buttons (view, pause, stop, reorder), plus /alerts and /stopalerts. Opting out cancels queued messages.
- Attribution links paid and delivered orders to messages within the window. Reports work out profit from order cost data, which needs product cost and fee inputs.
- The daily-stock-broadcast is switched off by default once the pilot starts and replaced by an optional weekly summary.

## Decisions needed from you
- Which 1–2 country/type products to pilot first.
- What we can honestly promise for replacements and refunds (needed for the website and messages).
- Product cost and payment-fee figures for profit tracking.
