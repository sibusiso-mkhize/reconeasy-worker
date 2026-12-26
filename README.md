# reconeasy-worker

A Cloudflare Worker that lets ReconEasy and FleetBuddy use AI to read slips without exposing the API key.

- Checks the caller's Google sign-in and an approved email list
- Fixes the model and caps the response length, so a request can't run up costs
- Accepts requests only from the apps' own web address

Set `ANTHROPIC_API_KEY` and `ALLOWED_EMAILS` as Cloudflare secrets, then deploy with `npx wrangler deploy`.
