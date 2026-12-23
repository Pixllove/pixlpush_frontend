"use client";

import { useQuery } from "@tanstack/react-query";
import type { BillingInterval } from "@/types/project";

export type Entitlement = { enabled: false } | { enabled: true; unlimited: true } | { enabled: true; unlimited: false; limit: number };
export const ZERO_DECIMAL_CURRENCIES = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf']);
export const currencyMinorUnit = (currency: string) => ZERO_DECIMAL_CURRENCIES.has(currency.toLowerCase()) ? 1 : 100;
export interface PriceQuote { currency: string; interval: BillingInterval; amount: string; approximate: boolean }
export interface PublicPlan {
  code: "free" | "starter" | "pro";
  name: string;
  tagline: string | null;
  description: string | null;
  annualDiscountPercent: string | null;
  features: Record<string, Entitlement>;
  /** Prices configured for the plan. Older API deployments may omit this field. */
  prices?: Array<{ currency: string; interval: BillingInterval; amount: string; stripePriceId?: string }>;
  display: Record<BillingInterval, { usd: PriceQuote | null; local: PriceQuote | null }>;
}
export interface LocalPricing {
  /// The visitor's country by IP, when known.
  country: string | null;
  /// The visitor's country-derived currency, independent of the selected Stripe checkout currency.
  visitorCurrency?: string;
  /// Their currency; "usd" when it is unknown.
  currency: string;
  /// USD -> currency, for display conversions. Null when no rate is available.
  usdRate: number | null;
  plans: PublicPlan[];
  /** Sellable currencies from the connected Stripe price catalog, when exposed by the backend. */
  supportedCurrencies?: string[];
}

/** Public plans with prices in the requested currency. `auto` uses the visitor's IP. */
export function useLocalPricing(currency = "auto", options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["public-plans", currency],
    queryFn: async () => {
      const response = await fetch(`/api/plans?currency=${encodeURIComponent(currency)}`);
      if (!response.ok) throw new Error("Plans unavailable");
      return ((await response.json()) as { data: LocalPricing }).data;
    },
    enabled: options?.enabled ?? true,
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

/** Decimal string in major units -> smallest unit, matching Stripe's currency rules. */
export const toMinor = (amount: string, currency = "usd") => Math.round(Number(amount) * currencyMinorUnit(currency));
