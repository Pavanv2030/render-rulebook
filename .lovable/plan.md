# Complete Telegram Campaign Plan

## Outcome and status
Win first purchases, bring old customers back, follow up unfinished checkouts and grow VIP repeat buying—not broadcast to everyone.

All messages go through **@airdro12pbot only**. Marketing uses **Hinglish in English letters for every customer**; order/support messages retain the customer's selected language.

**Live:** restock alerts, VIP restock early access and reports. **Still to build:** all scheduled lifecycle campaigns below. The daily broadcast stays off.

Saving this plan sends nothing. All timings are proposed starting settings.

## 1. Customer groups
Use actual activity and delivered orders—not payment capture alone.

| Group | Definition | Goal |
|---|---|---|
| Interested prospect | No delivered orders; checked a specific product or started checkout | First purchase |
| First-time buyer | Exactly one delivered order | Help, then second purchase |
| Active repeat buyer | Two or more delivered orders; inside normal buying interval | Relevant reorder |
| At risk | Past expected buying interval | Return visit |
| Lapsed | Well past expected interval | Reactivation with a real reason |
| VIP label | Existing rule: five delivered orders or top-10% 90-day spend, plus recent purchase | Relevant repeat buying |
| Open issue | Unresolved complaint/refund/replacement or failed/unconfirmed delivery | Support only |

VIP overlaps lifecycle groups. Send one winning promotion, not competing messages. Bot start alone is not product interest.

## 2. Campaign catalogue and triggers

| Campaign | Proposed trigger/timing | Eligibility | Follow-up limit |
|---|---|---|---|
| Automatic restock | Matching upload; target within one minute | Sold-out viewers and matching eligible VIPs | One per customer per restock |
| Prospect follow-up | Four hours after checking available stock, without starting checkout | No delivered orders; exact interest; still available | One per interest episode; seven-day cooldown |
| Unpaid checkout | Thirty minutes after unpaid checkout | Unexpired order; no captured or pending-confirmation payment | One per order |
| First-order care | Thirty minutes after first successful delivery | First-time buyer | One helpful check-in, not promotion |
| First-to-second purchase | Seven days after first delivery | No newer purchase; relevant stock; no open issue | One; seven-day promotional cooldown |
| Active reorder | Expected next buying date | Repeat buyer; matching stock; no newer order in progress | One per purchase cycle |
| At-risk follow-up | Seven days beyond expected buying date | No return purchase; matching stock | One; seven days after previous promotion |
| Lapsed win-back | Twenty-one days beyond expected buying date, or first relevant restock after lapsing | Valid product interest; no newer purchase | One per thirty days |
| VIP repeat purchase | Expected next buying date | Active VIP; usual product available | One per cycle; replaces ordinary reorder |
| VIP milestone | First qualifying delivered-order milestone | Newly qualified VIP | Once per milestone |
| Weekly digest | Friday, 11 AM IST | Explicitly chosen weekly summaries | Once weekly |

**No Notify me button:** checking a sold-out country/type automatically registers the restock interest until successfully alerted or stopped. Later sold-out visits can renew it. Match both country and Regular/Aged type.

### Buying interval and relevant stock
- With three or more delivered purchases of the product, use the median interval between them.
- Otherwise use the product's observed median; fall back to seven days if unavailable.
- Initially bound reminder intervals to 3–30 days; admins can adjust.
- New delivered purchases cancel obsolete reminders and restart the cycle.
- Purchase-derived interest expires after 60 days; sold-out subscriptions do not silently expire before the promised alert.
- VIP messages show actual stock and current unit price, with quantity selection opening normal checkout. Never recommend more than available stock or invent bulk discounts.

## 3. Message style
Use live names, product labels, quantities and prices. Examples:
- Reorder: “{name}, phir se {country} {type} chahiye? Abhi {qty} available hain, {price} per account.” → Buy again.
- Win-back: “{name}, kaafi time ho gaya! Aapne pehle jo {country} {type} liya tha, woh abhi available hai. Check kar lo?” → View stock.
- VIP: “{name}, aapke regular {country} {type} abhi available hain. Kitne chahiye?” → Choose quantity.

Every promotion includes Stop. No fake scarcity, guaranteed-working claims, unsupported account-health promises, unapproved rewards or forwarded login codes. Care messages do not invent replacement/refund terms.

## 4. Scheduling and safeguards
- Uploads trigger restocks immediately. A separate scheduler checks time-based campaigns every fifteen minutes.
- Scheduled promotions send **8 AM–10 PM IST** initially. Use customer-local time only when reliable data exists.
- Automatic sold-out subscribers retain existing anytime restock behavior; do not silently delay promised alerts.
- Share existing limits across all marketing: **two messages per rolling 24 hours and six per rolling seven days**.
- Priority: restock → unpaid checkout → VIP/reorder → first-to-second → prospect → at-risk/win-back → digest. Service care is separate and must not contain promotion to evade caps.
- Record suppressed restock reasons without promising later delivery. Defer scheduled campaigns to permitted windows; recheck eligibility and discard after 48 hours if stale.
- Before every send, recheck stock, price, latest order/payment state, blocks, opt-outs, open issues and caps.
- Every promotion has Stop; /stopalerts pauses all marketing immediately, including waiting messages. Resuming requires customer action.
- Claim each customer/campaign/event or purchase cycle once. Concurrent runs cannot send twice.
- Ambiguous Telegram acceptance stays unconfirmed; never blindly resend. Retry only definite safe failures with bounded handling.
- Marketing never credits wallets, approves payments, delivers inventory or changes prices.

## 5. Admin controls in both panels
Extend Marketing with:
- Campaign status, audience, timing, next check, eligible count and send/skip outcomes.
- Individual switches, editable starting timings, shared caps and quiet hours.
- Real-data message previews and admin-only test sends.
- Dry-run audience review before activation, with exclusion reasons.
- Customer Overview: stage, VIP, interests, next buying date, last message and preferences.
- Counted server-side campaign history and settings audit trail.
- Campaign Insights for scheduled campaigns as well as restocks. AI explains aggregates only; it cannot send or activate anything.

## 6. Measurement
Track eligible → assigned → sent → tapped → checkout → paid → delivered → repeat purchase; also failures, opt-outs, complaints and exclusions.

- Telegram reads are unavailable: taps are not read receipts.
- Separate INR and USDT revenue.
- Keep restock attribution at 24 hours; lifecycle campaigns use seven days, clearly labelled.
- Automatic sold-out subscriptions remain outside randomized holdout; do not withhold promised alerts.
- Use stable 10% holdout for eligible scheduled promotions, excluded consistently across those campaigns. Required service/support messages remain available.
- Attribute each delivered order once to the most recent eligible campaign inside its window; no double-counted revenue across campaigns.
- Attribution is association, not proof of extra sales. Compare randomized conversion with uncertainty; do not declare a winner from tiny groups.
- Report revenue until real product costs and payment fees make profit calculation possible.

## 7. Complete build and activation sequence
1. Build segmentation, scheduling, message claims, cross-campaign caps and private campaign histories. Add explicit complaint/refund/replacement status to Customer Overview before broader promotional rollout.
2. Implement every catalogue campaign and its button actions; preserve current restock subscriptions.
3. Add controls, previews, dry runs, customer stages and reporting to both admin panels; extend Campaign Insights.
4. Test timings, eligibility, payment exclusions, matching stock, purchase cancellation, opt-outs, concurrent claims, ambiguous sends and attribution with concrete fixtures.
5. Verify a test customer journey through trigger, message, checkout and report; rerun the scheduler to confirm no duplicate.
6. Review real dry-run counts, test-send to the admin, then activate prospect, checkout, repeat, VIP and win-back campaigns in controlled batches. This is not another restock-only release.
7. Review repeat buying, revenue, opt-outs, support burden and holdout results after seven and thirty days.

## Technical details
- Shared server-side lifecycle/sender modules serve scheduled and restock campaigns.
- Use private service-role settings, runs, event/cycle claims, attribution and customer-issue records, with RLS and grants in migrations; admin access uses existing server authentication.
- Repair managed scheduling authentication through the supported credential-rebind workflow before registering the fifteen-minute HTTP schedule. Never hand-author HTTP cron SQL or expose credentials.
- Preserve existing admin authentication and wallet/delivery protections; use full counted histories and explicit customer IDs.

## Owner inputs and held features
- Replacement/refund terms: needed only for policy wording and promises; do not block unrelated campaigns or invent terms.
- Discount/reward terms: needed only for paid incentives; initial campaigns use existing prices and free early access.
- Product costs/payment fees: needed for profit, not revenue reporting.

**Complete means:** every listed campaign has a working trigger, eligibility checks, Stop controls, admin switch and measurable history; the scheduler is registered and verified. Writing templates alone never means campaigns are live.
