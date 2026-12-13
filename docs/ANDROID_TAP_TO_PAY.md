# Android Tap to Pay implementation plan

## Scope

The Android APK is the native payment companion for FreePOS. The responsive web app remains the main dashboard and works on iPhone/iPad browsers. iPhone Tap to Pay is explicitly out of scope for this version; iPhone users can use supported external Stripe Terminal readers instead.

## Payment flow

1. A business signs in to FreePOS and completes Stripe Connect onboarding for its own Stripe account.
2. The Android app signs in to the same FreePOS business workspace.
3. The app asks the FreePOS backend for a short-lived Stripe Terminal connection token. The Stripe secret key stays on the server.
4. The app initializes Stripe Terminal and discovers/connects to the local Tap to Pay reader.
5. The app requests a payment from the backend for the basket total and selected connected account.
6. The app collects the contactless card or wallet payment using Stripe Terminal's Android SDK.
7. The backend verifies the final Stripe PaymentIntent state and records the transaction against the correct business workspace.

The client must never be allowed to mark an order as paid just by sending its own success flag.

## Stripe SDK

Stripe's Android Terminal SDK is required before Tap to Pay can be used. Stripe's current Android SDK repository documents the Terminal core and Tap to Pay Android libraries as matching-version dependencies. Pin the two dependencies to the same stable SDK release when implementation begins; do not mix versions.

Official references:
- https://github.com/stripe/stripe-terminal-android
- https://docs.stripe.com/terminal/payments/setup-integration?terminal-sdk-platform=android
- https://docs.stripe.com/terminal/payments/collect-card-payment?terminal-sdk-platform=android

## Device and release checks

- Tap to Pay is not guaranteed on every Android phone. Check Stripe's supported-device list before buying or recommending a handset.
- The device needs NFC and must satisfy Stripe's Android version, security patch, location and device-integrity requirements.
- Location services and the permissions required by the current Stripe SDK must be handled before reader discovery.
- Production payment collection must be tested on a real supported phone. An emulator can only be used for simulated-reader development.
- The Android app must not contain Stripe secret keys or Supabase service-role keys.
- Build and test the APK in a controlled test environment before enabling live payments.

## Current implementation status

Planning only. The repository currently contains a web front-end preview. There is no Android APK, Stripe Terminal connection, Tap to Pay reader session, Stripe Connect onboarding or live payment processing yet.
