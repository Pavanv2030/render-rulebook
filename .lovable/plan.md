# Smart Marketing Plan: Personal Broadcasts Based on Buying Habits

## Goal
Replace "one message to everyone" with fewer, better-timed, personal messages, the way Swiggy, Zomato, Amazon and MakeMyTrip do it. Each customer gets stock news and reminders for the countries and account types they actually buy, at the moment they usually buy again.

## What the big companies do (and what we copy)

| Company | What they do | How we use it |
|---|---|---|
| Swiggy | Builds a weekly message plan per user, limits how many each person gets, tests which message works best | Daily cap per customer, test two message versions on small groups |
| Zomato | Messages tied to habits ("your usual order"), Gold loyalty perks | "Your usual 🇺🇸 USA Regular ×4 is back" + loyalty levels |
| Amazon | "Notify me when back in stock", "Buy again", reorder reminders | Stock subscriptions + one-tap Buy again button |
| MakeMyTrip | Price/availability alerts on what you searched, gentle reminder for unfinished bookings | Alerts for the country a customer looked at, one reminder for unpaid orders |

Shared rules: relevance over volume, real urgency only (real stock numbers, never fake timers), one clear button per message, measure purchases not just "sent".

## Customer groups (updated automatically every day)
- New: joined, never bought
- First-time buyer: one order, not back yet
- Regular: buys repeatedly (has a normal gap between orders)
- Top buyer: biggest spenders / most orders (top 10%)
- Slipping: past their usual buying gap, not yet bought
- Inactive: no purchase in 30+ days
- Stock subscribers: asked for alerts on a country/type

## Messages and when they go

1. Back in stock (stock subscriptions) — when new stock is uploaded for a country/type, only subscribers and past buyers of that exact country/type get it. Shows real quantity. Buttons: Buy now, Pick quantity.
2. Reorder reminder (buying habit) — if a customer usually buys every N days, remind them around day N with their usual country, type and quantity. Button: Buy again (pre-filled).
3. Unfinished payment — one reminder ~30 minutes after an unpaid order, never repeated.
4. First purchase follow-up — after first delivery: how to use the files, how to get help. Builds trust.
5. Win-back — inactive 30+ days: "We have fresh stock in your usual country". No blanket discounts.
6. Loyalty — top buyers / milestones (e.g. 5th, 10th order): early access to fresh stock or a small wallet bonus (amounts chosen by you).
7. Daily 9 AM stock message — kept, but personalized: their usual countries first, others below. Customers who already got a personal message that day are skipped.

## Frequency rules (stop annoying customers)
- Max 2 marketing messages per customer per day, 6 per week (values adjustable in admin).
- No marketing messages at night (10 PM–8 AM IST), except order/payment updates.
- Every message has a "🔕 Fewer messages" / "Stop alerts" button; /stopalerts and /startalerts commands.
- Blocked customers and customers who blocked the bot are never messaged.

## Stock subscriptions upgrade
- /alerts command and a button after every purchase: "Alert me when 🇺🇸 USA Regular is back".
- Customers can manage subscriptions (list, remove) from the bot.
- Auto-subscribe a customer to what they bought, with an easy off switch.

## Measuring results
For every campaign and message type: sent, failed, button taps, purchases within 24 hours, revenue, opt-outs/blocks.
- Holdout group: ~10% of eligible customers don't get a given message, so we can see the real extra sales it caused.
- A/B tests: two wordings sent to small groups, winner goes to the rest.

## Admin panel: new "Marketing" tab (both admin pages)
- Customer groups with counts
- Campaign switches (on/off per message type) and frequency limits
- Results table per message type and per campaign
- Preview and "test send to me" before any broadcast
- Manual broadcast can target a group (e.g. only Top buyers, only USA buyers) instead of everyone

## Trust first
Before pushing harder, soften claims like "100% working guarantee" on the website and add clear help/replacement steps, because of the frozen-account complaints. Loud promises plus complaints hurt more than they sell.

## Rollout order
1. Tracking first: message log, button tap tracking, purchase attribution, holdout.
2. Back-in-stock alerts for subscribers + past buyers.
3. Reorder reminders based on buying gap.
4. Frequency caps, quiet hours, opt-out.
5. Personalized daily 9 AM message.
6. Marketing tab in admin pages with group targeting and results.
7. Unfinished payment, first-purchase, win-back, loyalty messages.

## Technical details
- New service-role-only tables: `marketing_messages` (customer, type, campaign, variant, holdout flag, sent_at, status), `marketing_clicks` (message id, button, clicked_at), `marketing_preferences` (customer, opted_out, quiet hours), `marketing_settings` (caps, toggles). RLS enabled, no public policies, read/write only through admin-api and bot functions.
- Customer segments computed server-side in a shared module (`_shared/marketing-segments.ts`) from delivered orders (delivered_at): order count, total spend, median gap between orders, last purchase, usual country/type/quantity. Unit tests for segment rules and cap logic.
- Button callbacks encode a message id (`mk:<id>:<action>`) so the telegram-bot records taps and opens the pre-filled buy flow; purchases within 24h of a tap or message are attributed.
- New scheduled function `marketing-scheduler` (hourly cron, secured by the existing cron secret) picks eligible customers, applies caps/quiet hours/holdout, and sends with the existing rate-limited broadcast sender.
- Back-in-stock triggers from upload-master / admin-bot uploads after inventory insert (queued, not inline).
- Existing stock subscription tables are reused and extended.
- daily-stock-broadcast reads per-customer usual countries and skips customers already messaged that day.
- admin-api gains `marketing_overview`, `marketing_settings`, `marketing_results`, `segment_broadcast`; UI in a new component used by Admin.tsx and admin-standalone.html.

## Decisions needed from you
- Loyalty reward type and amount (wallet bonus, early access, or none).
- Daily/weekly message caps (default 2/day, 6/week).
- Whether to auto-subscribe buyers to stock alerts.
