# FreePOS

Private point-of-sale software for one owner/operator.

## Cloudflare backend

- Cloudflare Worker: `freepos-api`
- Worker URL: `https://freepos-api.lukakrivosic100.workers.dev`
- D1 database: `freepos-main` (EU jurisdiction)
- Worker source: `cloudflare/worker.js`
- Wrangler configuration: `cloudflare/wrangler.jsonc`

The D1 database has tables for products, stock, sales, sale items, payment links and settings. The FreePOS dashboard now calls the Worker for owner sign-in, product storage, cash sales, Stripe Checkout Session creation and Stripe Payment Link creation. The catalogue starts empty so demo products are not inserted into the real database.

## Required Worker secrets

In Cloudflare Dashboard → Workers & Pages → `freepos-api` → Settings → Variables and Secrets, add:

1. `OWNER_PASSWORD` — choose a strong private password for your FreePOS owner sign-in.
2. `STRIPE_SECRET_KEY` — your Stripe **Sandbox/Test** secret key beginning with `sk_test_`.
3. `STRIPE_WEBHOOK_SECRET` — the signing secret beginning with `whsec_`, copied from the Stripe webhook endpoint configured below.

`AUTH_SECRET` has already been generated and stored as a Worker secret. Do not put any secret in GitHub, frontend code, or chat messages.

## Current status

- [x] Cloudflare D1 database created and initialized.
- [x] Worker deployed with the D1 binding.
- [x] Owner login endpoint and signed short-lived access tokens.
- [x] Dashboard connected to remote product and cash-sale API routes.
- [x] Stripe Sandbox Checkout Session and Payment Link API routes prepared.
- [ ] Owner password secret still needs to be added in Cloudflare.
- [ ] Stripe Sandbox secret still needs to be added in Cloudflare.
- [x] Signed Stripe webhook route added; it records paid Checkout Sessions in D1 and decrements tracked stock.
- [ ] Stripe webhook endpoint and `STRIPE_WEBHOOK_SECRET` still need to be configured and tested.
- [ ] Stripe payment confirmation and automatic paid-sale recording via a verified webhook still need to be completed.
- [ ] Build and end-to-end tests still need to be run before using the system for real sales.

## Stripe webhook setup

In Stripe Dashboard (make sure Test mode is enabled), add a webhook endpoint:

`https://freepos-api.lukakrivosic100.workers.dev/stripe-webhook`

Subscribe to these events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

Copy the endpoint signing secret (`whsec_...`) into the Cloudflare Worker secret named `STRIPE_WEBHOOK_SECRET`. Do not paste it into GitHub or chat. This webhook currently handles Checkout Sessions; Payment Link items are also stored so paid Payment Link checkouts can be recorded by the webhook.

## Security and testing

Never expose Stripe secret keys in browser code or GitHub. Use Stripe test mode and test card details during development. A successful browser redirect alone is not proof of payment; the final integration must confirm payment server-side using Stripe's verified webhook/session status. Do not use this build for live payments until that work and the end-to-end tests are complete.
