# Editable and custom scheduled campaign templates

## What you will get

- The Marketing section in both admin panels will show the actual message template for every existing lifecycle campaign, not only its timing.
- Edit the title and Hinglish message text, preview it with a sample customer name, and send an admin-only test before enabling it.
- Create custom templates with:
  - Customer audience: everyone, prospects, first-order buyers, active repeat buyers, at-risk customers, lapsed customers, or VIPs.
  - Schedule: one time, daily, weekly, or monthly.
  - First send date and time in IST, with the existing 15-minute scheduler sending at the next check.
- Pause, edit, preview, test, and inspect send history for each custom template.

## Sending behavior

- `{{name}}` can personalize the message. Custom messages use English letters and Hinglish wording, with no Devanagari.
- Custom sends include an Accounts button and a message opt-out button.
- Existing safeguards apply: blocked customers, opted-out customers, open issues, unresolved deliveries, quiet hours, shared daily/weekly caps, stable holdout, and duplicate-event claims.
- One-time schedules send once. Recurring schedules use the latest due occurrence rather than sending a backlog after downtime.
- Editing or creating a template does not itself message customers. New custom templates start paused until an admin test succeeds.

## Technical details

- Extend the existing campaign definitions with template text, audience, schedule type, and first-send timestamp; retain lifecycle run IDs so Campaign Insights can include custom sends.
- Add pure scheduling and audience rules with tests for one-time/recurring timing, audience matching, personalization, exclusions, caps, quiet hours, and duplicate prevention.
- Run custom templates after lifecycle candidates in the existing authenticated scheduler, using the same transactional message claim and ambiguous-send handling.
- Add admin-only create/edit/preview/test actions and audit entries; no customer data goes to AI or template previews.
- Keep the daily broadcast to everyone switched off.

## Verification

- Run campaign rule tests and backend syntax checks.
- Deploy the changed functions and exercise the admin API with real authentication.
- In both admin panels, create a paused future-dated template, edit and preview it, send an admin test, enable it, and read it back. Confirm mobile layout and that no test customer is messaged.
