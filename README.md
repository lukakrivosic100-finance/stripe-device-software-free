# FreePOS

Free point-of-sale software for businesses of every size.

## Current status

This repository contains the first front-end preview: a responsive business workspace, sample dashboard, interactive point-of-sale basket, local product catalogue with add-product flow, and preview pages for sales, team, locations, devices and settings.

**Important:** This is a front-end preview only. It does not yet create real accounts, persist products, connect Stripe, or process payments. Do not use it to take live payments.

## Stack

- React + Vite
- Supabase (planned: authentication, database, tenant isolation)
- Stripe Connect (planned: each business connects its own Stripe account)
- Stripe Terminal (planned: supported readers and connection methods)

## Run locally

    npm install
    npm run dev

## Planned implementation order

1. Supabase project, secure authentication and business workspaces.
2. Persistent products, categories, stock and staff roles.
3. Stripe Connect onboarding and account status.
4. Stripe Terminal integration, starting with supported smart readers such as the Reader S700.
5. Transaction records, refunds, reporting and multi-location support.
6. Dedicated smart-reader app where Stripe's device platform and approval process allow it.

## Payment and security principles

- Businesses connect their own Stripe account.
- Stripe processes payments; the platform must not collect or store card details.
- Never put Stripe secret keys or Supabase service-role keys in browser code.
- Reader compatibility is model-, region- and integration-specific. Bluetooth, local-network and server-driven integrations are not interchangeable.
- The intended product policy is no platform subscription or transaction commission. Stripe processing and hardware charges remain separate.
