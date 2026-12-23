# Backend prompt: Stripe-backed pricing currency selector

Update the PixlPush backend pricing and checkout contracts so the public pricing page can let a customer choose a second currency while keeping USD as the fixed first option.

## Required behavior

1. Expose the sellable currency catalog from the connected Stripe account and the PixlPush approved recurring prices. Do not expose every currency that Stripe supports globally unless PixlPush has an active, approved price for that currency.
2. Add `supportedCurrencies` to `GET /api/v1/plans` in a stable order, with `usd` first. It must contain only currencies for which Starter and Pro have valid monthly and yearly Stripe prices in the current mode.
3. Return exact Stripe-backed amounts for every supported currency. The public plan response should include either:
   - exact `display.month` and `display.year` quotes for the requested currency, or
   - a clearly documented per-currency price map keyed by plan and interval.
   Do not use FX estimates for currencies presented as selectable checkout currencies.
4. Keep `currency=auto` for location-based defaults. Return a separate `visitorCurrency` (derived from the visitor country) and `supportedCurrencies` (the exact Stripe checkout catalog). The public pricing UI must be able to show the visitor's local currency by default, even when that currency has no Stripe price; in that case return a clearly marked FX display quote or enough country/rate data for the frontend to calculate a display-only estimate. Never treat that display-only currency as an eligible checkout currency. For `currency=<supported code>`, return exact Stripe amounts. For an explicit unsupported code, return a clear error rather than silently changing the checkout currency.
5. The existing checkout endpoints must accept the selected supported currency and resolve `plan + interval + currency` to the server-side Stripe Price ID. Never accept a client amount or Stripe Price ID.
6. If a selected currency has no active price, return a clear validation/configuration error rather than silently charging in USD. Preserve USD fallback only for legacy requests that omit `currency`.
7. Keep tax preview, subscription creation, webhooks, subscription changes, invoices, and stored subscription currency consistent with the selected Stripe currency.

## Validation and security

- Validate currency as a lowercase ISO 4217 code and reject unknown/unapproved currencies.
- Derive the supported list and amounts from Stripe/configuration on the server; do not trust frontend currency lists.
- Cache the catalog briefly, invalidate it when Stripe configuration changes, and separate test/live mode values.
- Handle zero-decimal Stripe currencies correctly if they are enabled later; do not assume every currency has two decimal places.
- Do not fall back from an explicitly selected currency to a different charge currency during checkout.

## Tests

Add backend tests for:

- `supportedCurrencies` returns USD first and excludes currencies without all required prices.
- `currency=auto` still chooses the location default.
- Explicit USD, AED, and EUR requests return the exact configured Stripe amounts.
- An unsupported currency is rejected by public pricing and by checkout.
- Preview and create-subscription use the same selected currency and Stripe Price ID.
- A request containing an amount or Stripe Price ID is rejected.
- Tax, webhook persistence, renewal, and plan-change records preserve the selected currency.

Run the full backend typecheck, lint, focused pricing/Stripe tests, and build. Report any Stripe test/live price configuration that is missing instead of silently using an FX estimate.
