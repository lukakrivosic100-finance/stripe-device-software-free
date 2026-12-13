# FreePOS

Free point-of-sale software for businesses of every size.

## Current status

This repository contains the first front-end preview: a responsive business workspace, sample dashboard, interactive point-of-sale basket, local product catalogue with add-product flow, and preview pages for sales, team, locations, devices and settings.

**Important:** The web app is a front-end preview and the Android project is an initial native scaffold. Neither currently creates real accounts, persists products, connects to Stripe, nor processes payments. Do not use either to take live payments.

## Agreed product direction

- **Web app:** The main FreePOS dashboard will work in desktop browsers and on iPhone/iPad browsers (including Add to Home Screen).
- **Android app:** A separate Android APK will provide the native environment required for Stripe Terminal Tap to Pay on Android.
- **iPhone Tap to Pay:** Not in the current scope. iPhone users will use the web app and compatible external Stripe Terminal readers.
- **One account:** The web app and Android app are intended to use the same business account, catalogue and transaction history.
- **Pricing:** The intended FreePOS platform price is £0, with no platform subscription or transaction commission. Stripe processing, Terminal/Tap to Pay and hardware charges remain separate.

## Stack

- React + Vite (web dashboard)
- Kotlin Android app scaffold in `/android` (Stripe Terminal Android SDK dependencies added; payment flow not yet implemented)
- Supabase (planned: authentication, database, tenant isolation)
- Stripe Connect (planned: each business connects its own Stripe account)
- Stripe Terminal Android SDK + Tap to Pay SDK (planned: Android APK)
- Stripe Terminal reader integrations (planned: compatible external readers)

## Run the web preview locally

    npm install
    npm run dev

## Planned implementation order

1. Supabase project, secure authentication and business workspaces.
2. Persistent products, categories, stock and staff roles.
3. Stripe Connect onboarding and account status.
4. Secure server-side payment creation and Stripe Terminal connection-token endpoints.
5. Complete and test the Android app with Stripe Terminal Android SDK and Tap to Pay on Android.
6. Compatible external reader support for the web/mobile workflows where Stripe supports the chosen connection method.
7. Transaction records, refunds, reporting and multi-location support.
8. Automated Android APK builds and release process.

## Payment and security principles

- Businesses connect their own Stripe account.
- Stripe processes payments; FreePOS must not collect or store card details.
- Never put Stripe secret keys, webhook secrets or Supabase service-role keys in browser or APK code.
- Payment amounts and payment status must be verified server-side with Stripe; never trust a success message sent by the client.
- Reader compatibility is model-, region- and integration-specific. Bluetooth, local-network and server-driven integrations are not interchangeable.
- Android Tap to Pay requires a compatible, supported Android device, NFC, location services and Stripe's required device/security checks. Not every Android phone is guaranteed to work.
- Do not use the current preview to take live payments.
