# FreePOS

Private point-of-sale software for one owner/operator.

## Cloudflare backend

The backend is deployed as a Cloudflare Worker named `freepos-api` and uses the Cloudflare D1 database `freepos-main` in the EU jurisdiction.

- Worker URL: `https://freepos-api.lukakrivosic100.workers.dev`
- D1 database: `freepos-main`
- Database tables: `products`, `sales`, `sale_items`, `payment_links`, `settings`, and `pending_checkouts`.
- Worker source: `cloudflare/worker.js`
- Wrangler config: `cloudflare/wrangler.jsonc`

### Required Cloudflare secrets

Before signing in or using Stripe, configure these secrets for the `freepos-api` Worker in Cloudflare Dashboard → Workers & Pages → freepos-api → Settings → Variables and Secrets:

1. `OWNER_PASSWORD` — choose a strong private password for the FreePOS owner login.
2. `STRIPE_SECRET_KEY` — use the Stripe **Sandbox/Test** secret key beginning with `sk_test_`. Never use a live key during setup.
3. `AUTH_SECRET` is already generated and stored as a Worker secret.

Do not put secrets in GitHub, browser code, or messages. The Worker validates owner login and signs short-lived access tokens. The API only accepts requests from the GitHub Pages site configured in `cloudflare/worker.js`, plus localhost for development.

### Local Worker development

From the `cloudflare` directory:

    npx wrangler dev

To deploy changes:

    npx wrangler deploy

### D1 schema

The D1 schema is initialized in the Cloudflare account. It includes product catalogue, stock, sales, sale items, saved payment links, app settings and pending Stripe checkouts.

## Current implementation status

- Cloudflare D1 database: created and initialized.
- Cloudflare Worker: deployed with D1 binding and owner-login / data / Stripe API routes.
- Stripe: not connected until the owner adds the Sandbox secret key in Cloudflare.
- Frontend: still needs its owner login and remote D1 sync UI wired to the API.
- Do not use the app for live payments until Stripe integration is fully configured and tested.

## Security

- Never expose Stripe secret keys in frontend code or GitHub.
- Use Stripe test mode for development and test card numbers only.
- Payment success must be confirmed by retrieving the Checkout Session from Stripe, not by trusting the browser redirect.
- Keep independent backups of accounting and transaction data.
