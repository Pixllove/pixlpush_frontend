"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalPricing } from "@/hooks/use-local-pricing";
import {
  AccountBalanceWalletRounded,
  AutoGraphRounded,
  AutoAwesomeRounded,
  CheckCircleRounded,
  CreditCardRounded,
  EmailRounded,
  InsightsRounded,
  TimelineRounded,
  PeopleAltRounded,
  ReceiptLongRounded,
  ExpandMoreRounded,
  SendRounded,
  ShieldRounded,
} from "@mui/icons-material";
import {
  Alert,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  LinearProgress,
  Link,
  MenuItem,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  Tab,
  Tabs,
} from "@mui/material";
import EmptyState from "./EmptyState";
import { billingApi, projectKeys } from "@/lib/projects/api";
import {
  billingState,
  canCancelBilling,
  canManageBilling,
  formatBillingDate,
  formatMoney,
  isSettling,
  priceOf,
  yearlySaving,
} from "@/lib/billing";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { stripePromise } from "@/lib/stripe";
import UpdatePaymentMethodDialog from "./UpdatePaymentMethodDialog";
import SavedCards from "./SavedCards";
import type { AiCreditPackageName, BillingAdditionalUsagePricing, BillingContact, BillingCurrency, BillingInterval, PaidPlan, PlanName } from "@/types/project";
import { analyticsErrorCategory, trackWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";

type BillingTab = "overview" | "history" | "methods" | "profile";

const paidPlans: PaidPlan[] = ["starter", "pro"];
const planRank: Record<PlanName, number> = { free: 0, starter: 1, pro: 2, enterprise: 3 };
const toneColor = { success: "#a6f2b4", info: "#bcd7ff", warning: "#ffd98a", error: "#ffb0b8" } as const;
/** How many times a state that Stripe is still settling is re-read (every 3 s) before the page stops asking. */
const MAX_POLLS = 20;

const number = (value: number) => value.toLocaleString("en-US");
/** A USD package shown in the visitor's currency is an estimate; checkout charges USD and Stripe localizes it. */
const formatAiCreditPackagePrice = (amount: number, packageCurrency: BillingCurrency, displayCurrency: string, usdRate: number | null) =>
  displayCurrency !== packageCurrency && packageCurrency === "usd" && usdRate
    ? `≈ ${formatMoney(Math.round(amount * usdRate), displayCurrency)}`
    : formatMoney(amount, packageCurrency);

const additionalUsagePrice = (mode: BillingAdditionalUsagePricing["users"]["mode"], amount: number | null = null, unitSize: number | null = null) => ({ mode, amount, unitSize });

/** Temporary compatibility fallback until the billing usage endpoint returns its canonical prices. */
const fallbackAdditionalUsagePricing = (plan: PlanName, currency: string, usdRate: number): BillingAdditionalUsagePricing => {
  const convert = (amount: number) => amount * usdRate;
  if (plan === "starter") {
    return {
      currency,
      users: additionalUsagePrice("rate", convert(0.01), 1),
      events: additionalUsagePrice("rate", convert(5), 250_000),
      emails: additionalUsagePrice("rate", convert(1), 1_000),
    };
  }
  if (plan === "pro") {
    return {
      currency,
      users: additionalUsagePrice("rate", convert(0.008), 1),
      events: additionalUsagePrice("rate", convert(10), 1_000_000),
      emails: additionalUsagePrice("included"),
    };
  }
  const mode = plan === "enterprise" ? "custom" : "upgrade";
  return {
    currency,
    users: additionalUsagePrice(mode),
    events: additionalUsagePrice(mode),
    emails: additionalUsagePrice(mode),
  };
};

const formatAdditionalAmount = (amount: number, currency: string) => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: currency.toUpperCase(),
  minimumFractionDigits: amount < 0.01 ? 3 : Number.isInteger(amount) ? 0 : 2,
  maximumFractionDigits: 3,
}).format(amount);

const additionalCountFromUsage = (value: number, limit: number | null) => limit === null ? 0 : Math.max(0, value - limit);

export function BillingSection() {
  const { t } = useTranslation();
  const { active } = useActiveProject();
  const projectId = active?.id;
  const canManage = canManageBilling(active?.role);
  const canCancel = canCancelBilling(active?.role);
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Stripe sends the browser back with ?checkout=…; the pricing page sends ?plan=…&interval=….
  const checkout = searchParams.get("checkout");
  const enterpriseCheckoutState = searchParams.get("enterprise");
  const creditCheckout = searchParams.get("credits");
  const wantedPlan = paidPlans.find((plan) => plan === searchParams.get("plan"));

  // ?tab=methods (from the payment alarm) opens that tab directly.
  const [tab, setTab] = useState<BillingTab>((["overview", "history", "methods", "profile"] as const).find((value) => value === searchParams.get("tab")) ?? "overview");
  const [interval, setInterval] = useState<BillingInterval>(searchParams.get("interval") === "year" ? "year" : "month");
  // One action at a time: a second click cannot open a second Checkout Session.
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cardSecret, setCardSecret] = useState<string | null>(null);
  const [change, setChange] = useState<{ plan: PaidPlan; interval: BillingInterval; upgrade: boolean } | null>(null);
  const [profile, setProfile] = useState<BillingContact>({ email: "" });
  const [profileError, setProfileError] = useState<string | null>(null);
  const [creditCurrencyMode, setCreditCurrencyMode] = useState<"usd" | "location">("usd");
  const [creditCurrency, setCreditCurrency] = useState<BillingCurrency>("usd");
  const polls = useRef(0);
  const creditPolls = useRef(0);
  const checkoutOutcomeReported = useRef<string | null>(null);
  const plansRef = useRef<HTMLDivElement>(null);

  // Every key carries the project id, so one Project's billing is never shown inside another.
  const subscriptionQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "subscription"],
    queryFn: () => billingApi.subscription(projectId!),
    enabled: Boolean(projectId) && canManage,
    // The Stripe redirect proves nothing: the plan changes when the webhook reaches the backend. So the
    // subscription is re-read for a while after a checkout, and while a payment is still settling.
    refetchInterval: (query) => {
      const subscription = query.state.data?.subscription ?? null;
      const waiting = isSettling(subscription) || ((checkout === "success" || enterpriseCheckoutState === "success") && (subscription?.plan ?? "free") === "free");
      if (!waiting || polls.current >= MAX_POLLS) return false;
      polls.current += 1;
      return 3000;
    },
  });
  const usageQuery = useQuery({
    queryKey: ["projects", projectId, "usage"],
    queryFn: () => billingApi.usage(projectId!),
    enabled: Boolean(projectId),
  });
  const aiCreditsQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "ai-credits"],
    queryFn: () => billingApi.aiCredits(projectId!),
    enabled: Boolean(projectId),
    refetchInterval: () => {
      if (creditCheckout !== "success" || creditPolls.current >= MAX_POLLS) return false;
      creditPolls.current += 1;
      return 3000;
    },
  });
  const pricesQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "prices"],
    queryFn: () => billingApi.prices(projectId!),
    enabled: Boolean(projectId),
  });
  const plansQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "plans"],
    queryFn: () => billingApi.plans(projectId!),
    enabled: Boolean(projectId),
  });
  const paymentMethodQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "payment-method"],
    queryFn: () => billingApi.paymentMethod(projectId!),
    enabled: Boolean(projectId) && canManage && tab === "overview",
  });
  const invoicesQuery = useQuery({
    queryKey: ["projects", "billing", projectId, "invoices"],
    queryFn: () => billingApi.invoices(projectId!),
    enabled: Boolean(projectId) && canManage && tab === "history",
  });

  useEffect(() => { polls.current = 0; creditPolls.current = 0; setCreditCurrencyMode("usd"); setCreditCurrency("usd"); setError(null); setNotice(null); setBusy(null); }, [projectId]);
  useEffect(() => {
    if (creditCheckout === "success") setNotice(t("dashboard.billing.checkoutCompleted"));
    else if (creditCheckout === "cancelled") setNotice(t("dashboard.billing.creditCheckoutCancelled"));
  }, [creditCheckout, t]);
  useEffect(() => {
    if (enterpriseCheckoutState === "success") setNotice(t("dashboard.billing.enterprisePaymentReceived"));
  }, [enterpriseCheckoutState, t]);
  // Back from Stripe: ask the backend to read the plan now, so it never waits on the webhook.
  useEffect(() => {
    if (!projectId || !canManage || (checkout !== "success" && enterpriseCheckoutState !== "success")) return;
    billingApi.refresh(projectId)
      .catch(() => undefined)
      .finally(() => queryClient.invalidateQueries({ queryKey: ["projects"] }));
  }, [projectId, canManage, checkout, enterpriseCheckoutState, queryClient]);
  useEffect(() => { setProfile(subscriptionQuery.data?.billingContact ?? { email: "" }); }, [subscriptionQuery.data]);
  // The overview is drawn once, when everything it lays out has arrived. Showing it early made the plan block,
  // the usage grid and the plan options push each other around as each request landed.
  const overviewLoading = !projectId || subscriptionQuery.isLoading || usageQuery.isPending || pricesQuery.isPending || plansQuery.isPending || paymentMethodQuery.isLoading;
  useEffect(() => { if (wantedPlan && !overviewLoading) plansRef.current?.scrollIntoView?.({ block: "center" }); }, [wantedPlan, overviewLoading]);

  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["projects", "billing", projectId, "subscription"] }),
    queryClient.invalidateQueries({ queryKey: ["projects", "billing", projectId, "invoices"] }),
    queryClient.invalidateQueries({ queryKey: ["projects", "billing", projectId, "payment-method"] }),
    queryClient.invalidateQueries({ queryKey: ["projects", "billing", projectId, "payment-methods"] }),
    queryClient.invalidateQueries({ queryKey: ["projects", projectId] }),
    queryClient.invalidateQueries({ queryKey: ["projects", projectId, "usage"] }),
    // where the plan badge in the project selector and the project's own page read from
    queryClient.invalidateQueries({ queryKey: projectKeys.list() }),
    queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId ?? "") }),
  ]);

  const subscription = subscriptionQuery.data?.subscription ?? null;
  const currentPlan: PlanName = subscription?.plan ?? usageQuery.data?.plan ?? active?.subscription?.plan ?? "free";
  const planLabel = (name: PlanName) => t(`dashboard.billing.${name}`);
  const planDescription = (name: PlanName) => t(`dashboard.billing.${name}Description`);
  const localizedError = (failure: unknown, fallback = "generic") => {
    if ((failure as { status?: number } | null)?.status === 401) return t("dashboard.billing.errors.sessionExpired");
    const code = (failure as { code?: string } | null)?.code;
    const key: Record<string, string> = {
      INSUFFICIENT_ROLE: "insufficientRole", PROJECT_DEACTIVATED: "projectDeactivated", VALIDATION_ERROR: "validation",
      SUBSCRIPTION_EXISTS: "subscriptionExists", ENTERPRISE_PLAN: "enterprisePlan", ENTERPRISE_REQUIRES_SALES: "enterpriseRequiresSales",
      BILLING_ADDRESS_REQUIRED: "billingAddressRequired", BILLING_NOT_CONFIGURED: "notConfigured", AI_CREDITS_EXHAUSTED: "creditsExhausted",
      PLAN_LIMIT_REACHED: "planLimitReached", BILLING_LOCKED: "billingLocked", NO_BILLING_ACCOUNT: "noBillingAccount", CHECKOUT_REQUIRED: "checkoutRequired",
      SUBSCRIPTION_ENDED: "subscriptionEnded", NO_STRIPE_SUBSCRIPTION: "noSubscription", INVALID_PAYMENT_METHOD: "invalidPaymentMethod",
      DEFAULT_PAYMENT_METHOD: "defaultPaymentMethod", INVALID_CARD_DETAILS: "invalidCardDetails", INVALID_TAX_ID: "invalidTaxId", NOTHING_TO_PAY: "nothingToPay",
      RATE_LIMITED: "rateLimited", NETWORK_ERROR: "network", AUTH_REQUIRED: "sessionExpired",
    };
    return t(`dashboard.billing.errors.${key[code ?? ""] ?? fallback}`);
  };
  const rawState = billingState(subscription);
  const stateLabelKey: Record<string, string> = {
    Free: "free", "Payment action required": "paymentActionRequired", "Billing attention required": "billingAttentionRequired", "Past due": "pastDue",
    "Payment pending": "paymentPending", "Canceling at period end": "cancelingAtPeriodEnd", Paused: "paused", Unpaid: "unpaid", Canceled: "canceled", Trial: "trial", Active: "active",
  };
  const state = {
    ...rawState,
    label: t(`dashboard.billing.stateLabels.${stateLabelKey[rawState.label] ?? "active"}`),
    message: rawState.message === null ? null : rawState.label === "Canceling at period end"
      ? t("dashboard.billing.stateMessages.cancelingAtPeriodEnd", { date: formatBillingDate(subscription?.currentPeriodEnd) })
      : t(`dashboard.billing.stateMessages.${stateLabelKey[rawState.label] ?? "active"}`),
  };
  const prices = pricesQuery.data ?? [];
  // A Stripe subscription that is still running: plans are changed on it, never bought a second time.
  const subscribed = Boolean(subscription && subscription.plan !== "free" && subscription.plan !== "enterprise");
  const hasBillingAccount = Boolean(subscription?.hasBillingAccount || subscription?.stripeStatus);
  const currentInterval = subscription?.billingInterval ?? "month";

  useEffect(() => {
    if (checkoutOutcomeReported.current === checkout) return;
    if (checkout === "cancelled") {
      checkoutOutcomeReported.current = checkout;
      trackWebsiteEvent("checkout_cancelled", { plan: wantedPlan ?? "unknown", interval: "unknown" });
    } else if (checkout === "success" && subscribed && !isSettling(subscription)) {
      checkoutOutcomeReported.current = checkout;
      trackWebsiteEvent("subscription_started", { plan: subscription?.plan ?? "unknown", interval: subscription?.billingInterval ?? "unknown" });
    }
  }, [checkout, wantedPlan, subscribed, subscription]);

  const scrollToPlans = () => plansRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });

  /** Opens the in-app card dialog with a fresh SetupIntent. */
  const updateCard = async () => {
    if (busy || !projectId) return;
    setBusy("card");
    setError(null);
    try {
      setCardSecret((await billingApi.setupPaymentMethod(projectId)).clientSecret);
    } catch (failure) {
      setError(localizedError(failure, "openCard"));
    } finally {
      setBusy(null);
    }
  };

  /** A renewal or upgrade the bank wants authenticated: Stripe shows its 3D Secure step here, in the app. */
  const completePayment = async () => {
    if (busy || !projectId) return;
    setBusy("authenticate");
    setError(null);
    try {
      const stripe = stripePromise && (await stripePromise);
      if (!stripe) throw { code: "BILLING_NOT_CONFIGURED" };
      const { clientSecret } = await billingApi.confirmOpenPayment(projectId);
      const { error: actionError } = await stripe.handleNextAction({ clientSecret });
      if (actionError) setError(t("dashboard.billing.errors.paymentNotCompleted"));
      else { polls.current = 0; setNotice(t("dashboard.billing.paymentCompleted")); }
      await refresh();
    } catch (failure) {
      setError(localizedError(failure, "openPayment"));
    } finally {
      setBusy(null);
    }
  };

  // A first plan is bought on PixlPush's own checkout page; nothing is created until the user pays there.
  const startCheckout = (chosen: PaidPlan) => router.push(`/dashboard/billing/checkout?plan=${chosen}&interval=${interval}`);

  /** A backend call that changes the subscription, then re-reads what the backend now says. */
  const run = async (key: string, request: () => Promise<unknown>, done: string) => {
    if (busy || !projectId) return;
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await request();
      await refresh();
      if (key === "cancel") trackWebsiteEvent("subscription_cancelled", { plan: currentPlan, interval: currentInterval });
      setNotice(done);
    } catch (failure) {
      if (key === "cancel") trackWebsiteEvent("subscription_cancel_failed", { plan: currentPlan, interval: currentInterval, error_category: analyticsErrorCategory(failure) });
      setError(localizedError(failure));
    } finally {
      setBusy(null);
    }
  };

  const choosePlan = (chosen: PaidPlan) => {
    if (!subscribed) return startCheckout(chosen);
    const upgrade = planRank[chosen] > planRank[currentPlan] || (chosen === currentPlan && interval === "year");
    setChange({ plan: chosen, interval, upgrade });
  };

  const saveProfile = useMutation({
    mutationFn: (input: BillingContact) => billingApi.updateContact(projectId!, input),
    onSuccess: async (saved) => {
      await refresh();
      setNotice(saved.taxIdSent === false && saved.vatId
        ? t("dashboard.billing.billingDetailsSavedTax")
        : t("dashboard.billing.billingDetailsSaved"));
    },
    onError: (failure) => setProfileError(localizedError(failure, "saveDetails")),
  });
  const submitProfile = () => {
    setProfileError(null);
    setNotice(null);
    const country = (profile.country ?? "").trim().toUpperCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) return setProfileError(t("dashboard.billing.validBillingEmail"));
    if (country && !/^[A-Z]{2}$/.test(country)) return setProfileError(t("dashboard.billing.countryCodeError"));
    saveProfile.mutate({ ...profile, email: profile.email.trim(), country: country || null });
  };

  const usage = usageQuery.data;
  const usageRows = usage ? [
    { label: t("dashboard.billing.reachableUsers"), value: usage.usage.reachable_users, limit: usage.limits.reachableUsers, over: usage.overLimit.reachableUsers, icon: PeopleAltRounded, color: "#f0445d" },
    { label: t("dashboard.billing.emailSends"), value: usage.usage.email_sends, limit: usage.limits.emailSendsPerMonth, over: usage.overLimit.emailSends, icon: EmailRounded, color: "#db3291" },
    { label: t("dashboard.billing.pushSends"), value: usage.usage.push_sends, limit: usage.limits.pushSendsPerMonth, over: usage.overLimit.pushSends, icon: SendRounded, color: "#7a3be0" },
    { label: t("dashboard.billing.activeJourneys"), value: usage.usage.active_journeys, limit: usage.limits.activeJourneys, over: usage.overLimit.activeJourneys, icon: AutoGraphRounded, color: "#18a677" },
    { label: t("dashboard.billing.events"), value: usage.usage.event_ingestion, limit: usage.limits.eventsPerMonth, over: false, icon: TimelineRounded, color: "#2f7de1" },
    { label: t("dashboard.billing.aiCreditsFeature"), value: usage.usage.ai_credits, limit: usage.limits.aiCreditsPerMonth, over: false, icon: InsightsRounded, color: "#ee9c35" },
  ] : [];
  const overCount = usageRows.filter((row) => row.over).length;
  const creditPackages = aiCreditsQuery.data?.packages ?? [];
  const creditCurrencies = Array.from(new Set(creditPackages.map((item) => item.currency)));
  const creditCurrenciesKey = creditCurrencies.join(",");
  const localPricing = useLocalPricing().data;
  const pricingCurrency = localPricing?.currency ?? "usd";
  const pricingRate = pricingCurrency === "usd" ? 1 : localPricing?.usdRate;
  const additionalUsagePricing = usage?.additionalUsagePricing ?? fallbackAdditionalUsagePricing(
    currentPlan,
    pricingRate ? pricingCurrency : "usd",
    pricingRate ?? 1,
  );
  const additionalUsageCounts = usage?.additionalUsage ?? {
    users: usage ? additionalCountFromUsage(usage.usage.reachable_users, usage.limits.reachableUsers) : 0,
    events: usage ? additionalCountFromUsage(usage.usage.event_ingestion, usage.limits.eventsPerMonth) : 0,
    emails: usage ? additionalCountFromUsage(usage.usage.email_sends, usage.limits.emailSendsPerMonth) : 0,
  };
  const additionalUsageRows = [
    { key: "users" as const, countLabel: "dashboard.billing.additionalUsersCount", label: t("dashboard.billing.additionalUsers"), price: additionalUsagePricing.users, unit: "users", icon: PeopleAltRounded, color: "#f0445d" },
    { key: "emails" as const, countLabel: "dashboard.billing.additionalEmailsCount", label: t("dashboard.billing.additionalEmails"), price: additionalUsagePricing.emails, unit: "emails", icon: EmailRounded, color: "#db3291" },
    { key: "events" as const, countLabel: "dashboard.billing.additionalEventsCount", label: t("dashboard.billing.additionalEvents"), price: additionalUsagePricing.events, unit: "Events", icon: TimelineRounded, color: "#2f7de1" },
  ];
  const detectedCreditCurrency = localPricing && localPricing.currency !== "usd" ? localPricing.currency : null;
  const preferredLocationCurrency = detectedCreditCurrency && creditCurrencies.includes(detectedCreditCurrency as BillingCurrency)
    ? detectedCreditCurrency as BillingCurrency
    : creditCurrencies.includes("usd") ? "usd" : creditCurrencies[0];
  const preferredCreditCurrency = creditCurrencyMode === "usd"
    ? creditCurrencies.includes("usd") ? "usd" : creditCurrencies[0]
    : preferredLocationCurrency;
  const displayCreditCurrency = creditCurrencyMode === "location"
    ? detectedCreditCurrency ?? creditCurrency
    : creditCurrency;
  const localUsesUsdCheckout = displayCreditCurrency !== creditCurrency && creditCurrency === "usd";
  const creditPackageNames: Record<AiCreditPackageName, string> = { starter: "Starter", growth: "Growth", scale: "Scale" };
  const selectedCreditPackages = creditPackages.filter((item) => item.currency === creditCurrency);
  const monthlyAiLimit = usage?.limits.aiCreditsPerMonth ?? 0;
  const monthlyAiUsed = usage?.usage.ai_credits ?? 0;
  const monthlyAiRemaining = Math.max(monthlyAiLimit - monthlyAiUsed, 0);
  const enterpriseOffer = useQuery({
    queryKey: ["projects", "billing", projectId, "enterprise"],
    queryFn: () => billingApi.enterpriseOffer(projectId!),
    enabled: Boolean(projectId),
  }).data;
  const enterpriseCheckout = useMutation({
    mutationFn: (interval: BillingInterval) => billingApi.enterpriseCheckout(projectId!, { interval }),
    onSuccess: ({ url }) => { window.location.assign(url); },
    onError: (failure) => setError(localizedError(failure, "enterpriseCheckout")),
  });
  const creditCheckoutMutation = useMutation({
    mutationFn: ({ pkg, currency }: { pkg: AiCreditPackageName; currency: BillingCurrency }) =>
      billingApi.createAiCreditCheckout(projectId!, { package: pkg, currency }),
    onSuccess: ({ url }) => { window.location.assign(url); },
    onError: (failure) => setError(localizedError(failure, "creditsCheckout")),
  });
  useEffect(() => {
    const availableCurrencies = creditCurrenciesKey ? creditCurrenciesKey.split(",") as BillingCurrency[] : [];
    if (!availableCurrencies.length || !aiCreditsQuery.isSuccess || !preferredCreditCurrency) return;
    if (creditCurrency !== preferredCreditCurrency) setCreditCurrency(preferredCreditCurrency);
  }, [creditCurrenciesKey, creditCurrency, aiCreditsQuery.isSuccess, preferredCreditCurrency]);

  const profileFields = [
    ["name", "billingName"],
    ["company", "company"],
    ["email", "billingEmail"],
    ["addressLine1", "addressLine1"],
    ["addressLine2", "addressLine2"],
    ["city", "city"],
    ["state", "stateProvince"],
    ["postalCode", "postalCode"],
    ["country", "countryCode"],
    ["vatId", "vatTaxId"],
  ] as const;

  const managersOnly = (
    <Alert severity="info" sx={{ borderRadius: 2 }}>
      {t("dashboard.billing.managersOnly")}
    </Alert>
  );


  // What the checkout return shows comes from the backend's state, never from the redirect itself.
  const checkoutBanner = checkout === "cancelled"
    ? { severity: "info" as const, text: t("dashboard.billing.checkoutCancelled") }
    : checkout !== "success" || !canManage ? null
    : subscribed && !isSettling(subscription) ? { severity: "success" as const, text: t("dashboard.billing.paymentConfirmed", { plan: planLabel(currentPlan) }) }
    : subscription?.billingProblem ? null // the state message below explains the failure
    : polls.current < MAX_POLLS ? { severity: "info" as const, text: t("dashboard.billing.paymentProcessing") }
    : { severity: "warning" as const, text: t("dashboard.billing.paymentStillConfirming") };

  return (
    <Stack gap={2.5}>
      <Tabs value={tab} onChange={(_, value) => setTab(value)}>
        {[
          { id: "overview" as BillingTab, label: t("dashboard.billing.overview"), icon: InsightsRounded },
          { id: "history" as BillingTab, label: t("dashboard.billing.billingHistory"), icon: ReceiptLongRounded },
          { id: "methods" as BillingTab, label: t("dashboard.billing.paymentMethods"), icon: CreditCardRounded },
          { id: "profile" as BillingTab, label: t("dashboard.billing.billingDetails"), icon: AccountBalanceWalletRounded },
        ].map(({ id, label, icon: Icon }) => (
          <Tab key={id} value={id} icon={<Icon />} iconPosition="start" label={label} />
        ))}
      </Tabs>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ borderRadius: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ borderRadius: 2 }}>{notice}</Alert>}

      {tab === "overview" && overviewLoading && (
        <Stack gap={2.5} role="status" aria-label={t("dashboard.billing.loadingBilling")}>
          {/* Current plan: the accent block on the left, the price and actions on the right. */}
          <Card className="saas-card" sx={{ p: 0, overflow: "hidden", display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.8fr 1fr" }, minHeight: 320 }}>
            <Skeleton variant="rectangular" sx={{ height: "100%", minHeight: { xs: 180, md: 320 } }} />
            <Stack gap={1.5} sx={{ p: 3 }}>
              <Skeleton variant="text" width={140} sx={{ fontSize: "var(--fs-12)" }} />
              <Skeleton variant="text" width={170} sx={{ fontSize: "var(--fs-32)" }} />
              <Skeleton variant="text" width="90%" sx={{ fontSize: "var(--fs-12)" }} />
              <Divider sx={{ my: 0.5 }} />
              <Stack direction="row" justifyContent="space-between"><Skeleton variant="text" width={90} /><Skeleton variant="text" width={90} /></Stack>
              <Skeleton variant="rounded" height={40} />
              <Skeleton variant="text" width={150} sx={{ alignSelf: "center" }} />
            </Stack>
          </Card>
          {/* Subscription, payment method, billing address. */}
          <Card className="saas-card" sx={{ p: 2.5, display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 3, minHeight: 138 }}>
            {[0, 1, 2].map((column) => (
              <Stack key={column} gap={0.5}>
                <Skeleton variant="text" width={110} sx={{ fontSize: "var(--fs-12)" }} />
                <Skeleton variant="text" width={140} />
                <Skeleton variant="text" width={170} sx={{ fontSize: "var(--fs-12)" }} />
              </Stack>
            ))}
          </Card>
          <Box>
            <Skeleton variant="text" width={200} sx={{ fontSize: "var(--fs-16)" }} />
            <Skeleton variant="text" width={300} sx={{ fontSize: "var(--fs-12)" }} />
          </Box>
          {/* Usage: one tile per limit. */}
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(5, 1fr)" }, gap: 2 }}>
            {[0, 1, 2, 3, 4].map((tile) => (
              <Card key={tile} className="saas-card" sx={{ p: 2, display: "flex", alignItems: "center", gap: 1.5, minHeight: 76 }}>
                <Skeleton variant="rounded" width={36} height={36} />
                <Skeleton variant="text" sx={{ flex: 1 }} />
                <Skeleton variant="circular" width={40} height={40} />
              </Card>
            ))}
          </Box>
        </Stack>
      )}
      {tab === "overview" && !overviewLoading && (
        <Stack gap={2.5}>
          {checkoutBanner && <Alert severity={checkoutBanner.severity} sx={{ borderRadius: 2 }}>{checkoutBanner.text}</Alert>}
          {enterpriseOffer && (() => {
            const active = enterpriseOffer.status === "active";
            const prices = enterpriseOffer.prices.filter((price) => price.currency === "usd");
            const features = Object.entries(enterpriseOffer.features).filter(([, value]) => value.enabled).map(([key, value]) => {
              const label = t(`dashboard.billing.enterpriseFeatures.${key}`);
              return { key, label: label.charAt(0).toUpperCase() + label.slice(1), value: value.enabled && !value.unlimited ? number(value.limit) : null };
            });
            return (
              <Card variant="outlined" sx={{ borderRadius: 2, borderColor: active ? "#d9ccef" : "#f0c3ae", p: { xs: 2, md: 2.5 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={2}>
                  <Stack direction="row" gap={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                    <Box sx={{ width: 44, height: 44, flexShrink: 0, borderRadius: 1.5, display: "grid", placeItems: "center", bgcolor: active ? "#f1ebfb" : "#fdf0e9", color: active ? "#5517B8" : "#d0643a" }}>
                      <ShieldRounded />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                        <Typography fontSize="var(--fs-18)" fontWeight={600}>{enterpriseOffer.name}</Typography>
                        <Chip size="small" label={active ? t("dashboard.billing.active") : t("dashboard.billing.enterpriseOffer")} sx={{ fontWeight: 600, bgcolor: active ? "#e6f6ef" : "#fdf0e9", color: active ? "#18865f" : "#c25a30" }} />
                      </Stack>
                      <Typography fontSize="var(--fs-12)" color="text.secondary">{active ? t("dashboard.billing.enterprisePlan") : t("dashboard.billing.enterpriseOffer")}</Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" gap={2} alignItems="center" justifyContent={{ xs: "space-between", sm: "flex-end" }}>
                    {prices.map((price) => (
                      <Typography key={price.interval} sx={{ whiteSpace: "nowrap" }} fontSize="var(--fs-20)" fontWeight={600}>
                        {formatMoney(Math.round(Number(price.amount) * 100), price.currency)}
                        <Typography component="span" fontSize="var(--fs-13)" color="text.secondary" fontWeight={400}> / {price.interval}</Typography>
                      </Typography>
                    ))}
                    {!active && canManage && (["month", "year"] as const).filter((value) => enterpriseOffer.prices.some((price) => price.interval === value && price.payable)).slice(0, 1).map((value) => (
                      <Button key={value} variant="contained" disabled={enterpriseCheckout.isPending} onClick={() => enterpriseOffer.payUrl?.startsWith(`${window.location.origin}/`) ? window.location.assign(enterpriseOffer.payUrl) : enterpriseCheckout.mutate(value)} sx={{ textTransform: "none", whiteSpace: "nowrap", borderRadius: 1.25 }}>
                        {enterpriseCheckout.isPending ? t("dashboard.billing.opening") : t("dashboard.billing.payNow")}
                      </Button>
                    ))}
                  </Stack>
                </Stack>
                {features.length > 0 && (
                  <>
                    <Divider sx={{ my: 2 }} />
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }, columnGap: 2, rowGap: 1 }}>
                      {features.map((feature) => (
                        <Stack key={feature.key} direction="row" gap={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                          <CheckCircleRounded sx={{ fontSize: 16, color: "#5517B8", flexShrink: 0 }} />
                          <Typography fontSize="var(--fs-13)" noWrap>{feature.value ? `${feature.value} ` : ""}{feature.label}</Typography>
                        </Stack>
                      ))}
                    </Box>
                  </>
                )}
              </Card>
            );
          })()}
          {canManage && state.message && rawState.label !== "Active" && (
            <Alert
              severity={state.tone}
              sx={{ borderRadius: 2 }}
              action={!hasBillingAccount || state.tone === "info" || subscription?.status === "cancel_at_period_end" ? undefined
                : subscription?.billingProblem === "payment_action_required" ? <Button color="inherit" size="small" disabled={Boolean(busy)} onClick={completePayment} sx={{ textTransform: "none" }}>{busy === "authenticate" ? t("dashboard.billing.opening") : t("dashboard.billing.completePayment")}</Button>
                : subscription?.billingProblem === "tax_location_missing" ? <Button color="inherit" size="small" onClick={() => setTab("profile")} sx={{ textTransform: "none" }}>{t("dashboard.billing.editBillingDetails")}</Button>
                : <Button color="inherit" size="small" disabled={Boolean(busy)} onClick={updateCard} sx={{ textTransform: "none" }}>{t("dashboard.billing.updatePaymentMethod")}</Button>}
            >
              {state.message}
            </Alert>
          )}
          {canManage && subscription?.pendingPlan && (
            <Alert severity="info" sx={{ borderRadius: 2 }}>
              {t("dashboard.billing.scheduledChange", { plan: planLabel(subscription.pendingPlan), date: formatBillingDate(subscription.currentPeriodEnd) })}
            </Alert>
          )}
          <Card
            sx={{
              overflow: "hidden",
              borderRadius: 2,
              border: "1px solid #e8e1f0",
              boxShadow: "0 14px 35px rgba(58,34,96,.08)",
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1.45fr .8fr" },
            }}
          >
            <Box sx={{ p: { xs: 2.5, md: 3.25 }, color: "#fff", background: "var(--pp-hero)" }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
                <Box>
                  <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ letterSpacing: 1.6, color: "rgba(255,255,255,.68)" }}>
                    {t("dashboard.billing.currentPlan").toUpperCase()}
                  </Typography>
                  <Typography fontSize={{ xs: "var(--fs-28)", md: "var(--fs-32)" }} fontWeight={600} sx={{ mt: 0.5 }}>
                    {planLabel(currentPlan)}
                  </Typography>
                </Box>
                <Chip icon={<CheckCircleRounded />} label={state.label} size="small" sx={{ color: "#fff", backgroundColor: "rgba(255,255,255,.14)", "& .MuiChip-icon": { color: toneColor[state.tone] } }} />
              </Stack>
              <Typography sx={{ color: "rgba(255,255,255,.76)", maxWidth: 500, mt: 1 }} fontSize="var(--fs-13)">
                {planDescription(currentPlan)}
              </Typography>
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2.5 }}>
                <Chip icon={<ShieldRounded />} label={t("dashboard.billing.secureBillingByStripe")} size="small" sx={{ color: "#fff", backgroundColor: "rgba(255,255,255,.12)", "& .MuiChip-icon": { color: "#d8c3ff" } }} />
                {subscribed && (
                  <Chip label={subscription?.cancelAtPeriodEnd ? t("dashboard.billing.doesNotRenew") : t("dashboard.billing.renews", { interval: currentInterval === "year" ? t("dashboard.billing.yearly").toLowerCase() : t("dashboard.billing.monthly").toLowerCase() })} size="small" sx={{ color: "rgba(255,255,255,.8)", backgroundColor: "rgba(255,255,255,.08)" }} />
                )}
              </Stack>
            </Box>
            <Box sx={{ p: { xs: 2.5, md: 3.25 }, backgroundColor: "#fff" }}>
              <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ letterSpacing: 1.3, color: "#8e8798" }}>
                {currentInterval === "year" ? t("dashboard.billing.yearlyInvestment") : t("dashboard.billing.monthlyInvestment")}
              </Typography>
              <Typography fontSize={{ xs: "var(--fs-28)", md: "var(--fs-32)" }} fontWeight={600} sx={{ mt: 0.35, color: "#241434" }}>
                {currentPlan === "enterprise" ? t("dashboard.billing.custom") : formatMoney(subscribed ? subscription?.unitAmount ?? 0 : 0, subscription?.currency ?? "aed")}
                {currentPlan !== "enterprise" && <Typography component="span" fontSize="var(--fs-13)" color="text.secondary"> / {currentInterval}</Typography>}
              </Typography>
              {subscribed && <Typography fontSize="var(--fs-12)" color="text.secondary">{t("dashboard.billing.excludingTax")}</Typography>}
              <Divider sx={{ my: 2 }} />
              <Stack direction="row" justifyContent="space-between" gap={2}>
                <Box>
                  <Typography fontSize="var(--fs-12)" color="text.secondary">{subscription?.cancelAtPeriodEnd ? t("dashboard.billing.accessUntil") : t("dashboard.billing.nextBillingDate")}</Typography>
                  <Typography fontSize="var(--fs-13)" fontWeight={600} sx={{ mt: 0.35 }}>{subscribed ? formatBillingDate(subscription?.currentPeriodEnd) : "—"}</Typography>
                </Box>
                <Box sx={{ textAlign: "right" }}>
                  <Typography fontSize="var(--fs-12)" color="text.secondary">{t("dashboard.billing.periodStarted")}</Typography>
                  <Typography fontSize="var(--fs-13)" fontWeight={600} sx={{ mt: 0.35 }}>{formatBillingDate(subscription?.currentPeriodStart ?? usage?.periodStart)}</Typography>
                </Box>
              </Stack>
              {canManage && (
                <Stack gap={1} sx={{ mt: 2.25 }}>
                  {/* Enterprise has no plan list on this page: changes go through PixlPush. */}
                  {currentPlan === "enterprise" ? (
                    <Button variant="outlined" fullWidth href="/contact-sales" sx={{ borderRadius: 1.25, textTransform: "none" }}>
                      {t("dashboard.billing.contactSales")}
                    </Button>
                  ) : (
                    <Button variant="outlined" fullWidth onClick={scrollToPlans} sx={{ borderRadius: 1.25, textTransform: "none" }}>
                      {subscribed ? t("dashboard.billing.changePlanOrInterval") : t("dashboard.billing.viewPlanOptions")}
                    </Button>
                  )}
                  {canCancel && subscribed && (subscription?.cancelAtPeriodEnd ? (
                    <Button fullWidth disabled={Boolean(busy)} onClick={() => run("resume", () => billingApi.resumeSubscription(projectId!), t("dashboard.billing.subscriptionResumed"))} sx={{ textTransform: "none" }}>
                      {busy === "resume" ? t("dashboard.billing.resuming") : t("dashboard.billing.resumeSubscription")}
                    </Button>
                  ) : (
                    <Button fullWidth color="inherit" disabled={Boolean(busy)} onClick={() => setConfirmCancel(true)} sx={{ textTransform: "none", color: "#6b6378" }}>
                      {t("dashboard.billing.cancelSubscription")}
                    </Button>
                  ))}
                </Stack>
              )}
            </Box>
          </Card>

          {canManage && hasBillingAccount && (
            <Card className="saas-card" sx={{ p: 2.5, borderRadius: 2, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0,1fr))" }, gap: 2.5 }}>
              <Box>
                <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ letterSpacing: 1.3, color: "#8e8798" }}>{t("dashboard.billing.subscription")}</Typography>
                <Typography fontWeight={600} fontSize="var(--fs-14)" sx={{ mt: 0.75 }}>{planLabel(currentPlan)} · {currentInterval === "year" ? t("dashboard.billing.yearly") : t("dashboard.billing.monthly")}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {state.label}{subscription?.cancelAtPeriodEnd ? ` · ${t("dashboard.billing.ends", { date: formatBillingDate(subscription.currentPeriodEnd) })}` : subscribed ? ` · ${t("dashboard.billing.renewsOn", { date: formatBillingDate(subscription?.currentPeriodEnd) })}` : ""}
                </Typography>
              </Box>
              <Box>
                <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ letterSpacing: 1.3, color: "#8e8798" }}>{t("dashboard.billing.paymentMethods").toUpperCase()}</Typography>
                <Typography fontWeight={600} fontSize="var(--fs-14)" sx={{ mt: 0.75, textTransform: "capitalize" }}>
                  {paymentMethodQuery.data ? `${paymentMethodQuery.data.brand ?? paymentMethodQuery.data.type} •••• ${paymentMethodQuery.data.last4 ?? ""}` : paymentMethodQuery.isPending ? t("dashboard.billing.loading") : t("dashboard.billing.noneSaved")}
                </Typography>
                <Button size="small" disabled={Boolean(busy)} onClick={updateCard} sx={{ px: 0, minWidth: 0, textTransform: "none" }}>{busy === "card" ? t("dashboard.billing.opening") : t("dashboard.billing.updateCard")}</Button>
              </Box>
              <Box>
                <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ letterSpacing: 1.3, color: "#8e8798" }}>{t("dashboard.billing.billingAddress")}</Typography>
                <Typography fontWeight={600} fontSize="var(--fs-14)" sx={{ mt: 0.75 }}>{profile.company || profile.name || "—"}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {[profile.addressLine1, profile.city, profile.postalCode, profile.country].filter(Boolean).join(", ") || t("dashboard.billing.noAddressYet")}
                </Typography>
                <Button size="small" onClick={() => setTab("profile")} sx={{ px: 0, minWidth: 0, textTransform: "none" }}>{t("dashboard.billing.editDetails")}</Button>
              </Box>
            </Card>
          )}

          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "end" }} gap={1.5}>
            <Box>
              <Typography variant="h3">{t("dashboard.billing.usageThisCycle")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.usageDescription")}</Typography>
            </Box>
            <Stack direction="row" gap={1} flexWrap="wrap" sx={{ alignSelf: { xs: "flex-start", sm: "auto" } }}>
              {overCount > 0 && <Chip label={t("dashboard.billing.limitsNeedAttention", { count: overCount, suffix: overCount > 1 ? "s" : "" })} size="small" sx={{ backgroundColor: "#fff0f1", color: "#d72f48", fontWeight: 500 }} />}
              {usage && <Chip label={t("dashboard.billing.since", { date: formatBillingDate(usage.periodStart) })} size="small" sx={{ backgroundColor: "#f3edfc", color: "#6422c5", fontWeight: 500 }} />}
            </Stack>
          </Stack>
          {usageQuery.isError && <Alert severity="error" sx={{ borderRadius: 2 }}>{t("dashboard.billing.usageLoadError")}</Alert>}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", xl: "repeat(6, minmax(0, 1fr))" },
              gap: 2,
            }}
          >
            {usageRows.map(({ label, value, limit, over, icon: UsageIcon, color }) => {
              const percent = limit ? Math.round((value / limit) * 100) : 0;
              return (
                <Card
                  className="usage-card"
                  key={label}
                  sx={{
                    p: 2,
                    minHeight: 184,
                    borderRadius: 2,
                    position: "relative",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: color },
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" gap={1}>
                    <Stack direction="row" gap={1} alignItems="center" minWidth={0}>
                      <Box sx={{ width: 34, height: 34, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 1.25, color, backgroundColor: color + "18" }}>
                        <UsageIcon fontSize="small" />
                      </Box>
                      <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ lineHeight: 1.25 }}>{label}</Typography>
                    </Stack>
                    <Box
                      sx={{
                        width: 44,
                        height: 44,
                        flexShrink: 0,
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        background: "conic-gradient(" + color + " " + Math.min(percent, 100) + "%, #eeeaf5 0)",
                      }}
                    >
                      <Box sx={{ width: 34, height: 34, borderRadius: "50%", display: "grid", placeItems: "center", backgroundColor: "#fff" }}>
                        <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ color }}>{limit ? percent + "%" : "∞"}</Typography>
                      </Box>
                    </Box>
                  </Stack>
                  <Box sx={{ mt: 1.5 }}>
                    <Typography fontSize="var(--fs-16)" fontWeight={600} sx={{ color: "#261735" }}>
                      {number(value)}
                      <Typography component="span" fontSize="var(--fs-12)" fontWeight={500} color="text.secondary"> / {limit ? number(limit) : t("dashboard.billing.unlimited")}</Typography>
                    </Typography>
                    <LinearProgress variant="determinate" value={Math.min(percent, 100)} sx={{ mt: 1, "& .MuiLinearProgress-bar": { backgroundColor: color } }} />
                    <Typography color={over ? "error.main" : "text.secondary"} fontSize="var(--fs-12)" fontWeight={over ? 500 : 400} sx={{ mt: 0.8 }}>
                      {over ? t("dashboard.billing.overLimit") : limit ? t("dashboard.billing.usedThisPeriod", { percent }) : t("dashboard.billing.noLimitOnPlan")}
                    </Typography>
                  </Box>
                </Card>
              );
            })}
          </Box>

          {currentPlan !== "free" && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="h3">{t("dashboard.billing.additionalUsagePricing")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.additionalUsageDescription")}</Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
                  gap: 2,
                  mt: 1.5,
                }}
              >
                {additionalUsageRows.map(({ key, countLabel, label, price, unit, icon: UsageIcon, color }) => {
                  const rateText = price.mode === "rate" && price.amount !== null
                    ? formatAdditionalAmount(price.amount, additionalUsagePricing.currency)
                    : price.mode === "included"
                      ? t("dashboard.billing.includedNoAdditionalCharge")
                      : price.mode === "custom"
                        ? t("dashboard.billing.customPricing")
                        : t("dashboard.billing.upgradeForOverage");
                  const detailText = price.mode === "rate" && price.unitSize !== null
                    ? price.unitSize === 1
                      ? t("dashboard.billing.perAdditionalUser")
                      : t("dashboard.billing.perAdditionalUnit", { count: number(price.unitSize), unit })
                    : "";
                  return (
                    <Card
                      className="additional-usage-card"
                      key={label}
                      sx={{
                        p: 2,
                        minHeight: 164,
                        borderRadius: 2,
                        position: "relative",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: color },
                      }}
                    >
                      <Stack direction="row" gap={1} alignItems="center">
                        <Box sx={{ width: 34, height: 34, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 1.25, color, backgroundColor: color + "18" }}>
                          <UsageIcon fontSize="small" />
                        </Box>
                        <Typography fontWeight={600} fontSize="var(--fs-13)">{label}</Typography>
                      </Stack>
                      <Box sx={{ mt: 1.5 }}>
                        <Typography fontSize="var(--fs-18)" fontWeight={700} sx={{ color: "#261735" }}>
                          {t(countLabel, { count: number(additionalUsageCounts[key]) })}
                        </Typography>
                        <Typography color="text.secondary" fontSize="var(--fs-12)" fontWeight={400} sx={{ mt: 0.5 }}>{rateText}</Typography>
                        {detailText && <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.25 }}>{detailText}</Typography>}
                      </Box>
                    </Card>
                  );
                })}
              </Box>
            </Box>
          )}

          {currentPlan !== "enterprise" && (
            <Card
              className="saas-card"
              ref={plansRef}
              sx={{
                p: 0,
                overflow: "hidden",
                borderRadius: 2,
                border: "1px solid #e0d8f1",
                background: "#FAF9FB",
                boxShadow: "0 18px 45px rgba(56, 28, 116, 0.08)",
              }}
            >
              <Box
                sx={{
                  position: "relative",
                  overflow: "hidden",
                  px: { xs: 2.5, md: 3.25 },
                  py: { xs: 2.5, md: 3 },
                  color: "#fff",
                  background: "var(--pp-hero)",
                  "&::before": {
                    content: '""',
                    position: "absolute",
                    width: 300,
                    height: 300,
                    right: -125,
                    top: -190,
                    borderRadius: "50%",
                    border: "1px solid rgba(255,255,255,.2)",
                    boxShadow: "0 0 0 28px rgba(255,255,255,.035), 0 0 0 58px rgba(255,255,255,.025)",
                  },
                }}
              >
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={2} sx={{ position: "relative", zIndex: 1 }}>
                  <Stack direction="row" alignItems="center" gap={1.5}>
                    <Box sx={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 1.75, color: "#f4d46b", backgroundColor: "rgba(255,255,255,.14)", border: "1px solid rgba(255,255,255,.18)" }}>
                      <AutoGraphRounded />
                    </Box>
                    <Box>
                      <Typography fontSize="var(--fs-12)" fontWeight={500} letterSpacing=".14em" sx={{ color: "#e7c5ff" }}>{t("dashboard.billing.planBuilder")}</Typography>
                      <Typography fontSize={{ xs: "var(--fs-20)", md: "var(--fs-24)" }} fontWeight={600} sx={{ mt: 0.25, lineHeight: 1.1 }}>{t("dashboard.billing.scaleWithConfidence")}</Typography>
                    </Box>
                  </Stack>
                  <Stack alignItems={{ xs: "flex-start", sm: "flex-end" }} gap={0.75}>
                    <Typography fontSize="var(--fs-12)" fontWeight={500} letterSpacing=".12em" sx={{ color: "#ddc9fa" }}>{t("dashboard.billing.billingCycle")}</Typography>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={interval}
                      onChange={(_, value: BillingInterval | null) => value && setInterval(value)}
                      aria-label={t("dashboard.billing.billingCycle")}
                    >
                      <ToggleButton value="month">{t("dashboard.billing.monthly")}</ToggleButton>
                      <ToggleButton value="year">{t("dashboard.billing.yearly")}</ToggleButton>
                    </ToggleButtonGroup>
                  </Stack>
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={1} sx={{ position: "relative", zIndex: 1, mt: 2 }}>
                  <Typography fontSize="var(--fs-13)" sx={{ color: "rgba(255,255,255,.78)", maxWidth: 560 }}>
                    {t("dashboard.billing.planPitch")}
                  </Typography>
                  {interval === "year" && <Chip label={t("dashboard.billing.yearlyBillingSaves")} size="small" sx={{ color: "#204b35", backgroundColor: "#baf3cf", fontWeight: 500 }} />}
                </Stack>
              </Box>

              <Box sx={{ p: { xs: 2, md: 2.75 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={1}>
                  <Box>
                    <Typography fontSize="var(--fs-16)" fontWeight={600} sx={{ color: "#241434" }}>{t("dashboard.billing.plansNextStage")}</Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.compareLimits")}</Typography>
                  </Box>
                  <Chip icon={<ShieldRounded sx={{ fontSize: 16 }} />} label={t("dashboard.billing.secureBilling")} size="small" sx={{ width: "fit-content", color: "#5c2ab5", backgroundColor: "#eee6ff", fontWeight: 500 }} />
                </Stack>

                <Grid container spacing={2} sx={{ mt: 0.75 }}>
                  {paidPlans.map((option, index) => {
                    const price = priceOf(prices, option, interval);
                    const limits = plansQuery.data?.[option];
                    const isCurrent = subscribed && option === currentPlan && interval === currentInterval;
                    const isHighlighted = option === "pro";
                    const metrics = limits ? [
                      limits.reachableUsers && `${number(limits.reachableUsers)} ${t("dashboard.billing.users")}`,
                      limits.emailSendsPerMonth && `${number(limits.emailSendsPerMonth)} ${t("dashboard.billing.emails")}`,
                      limits.pushSendsPerMonth && `${number(limits.pushSendsPerMonth)} ${t("dashboard.billing.pushes")}`,
                      limits.activeJourneys && `${limits.activeJourneys} ${t("dashboard.billing.journeys")}`,
                      limits.eventsPerMonth && `${number(limits.eventsPerMonth)} ${t("dashboard.billing.events")}`,
                    ].filter(Boolean) : [];
                    const action = isCurrent ? t("dashboard.billing.currentPlan")
                      : !subscribed ? t("dashboard.billing.choosePlan")
                      : planRank[option] > planRank[currentPlan] ? t("dashboard.billing.upgrade")
                      : planRank[option] < planRank[currentPlan] ? t("dashboard.billing.downgrade")
                      : interval === "year" ? t("dashboard.billing.switchToYearly") : t("dashboard.billing.switchToMonthly");
                    return (
                      <Grid item xs={12} md={6} key={option}>
                        <Box
                          sx={{
                            position: "relative",
                            height: "100%",
                            p: { xs: 2, md: 2.25 },
                            borderRadius: 2.5,
                            border: "1px solid",
                            borderColor: isCurrent || (!subscribed && option === wantedPlan) ? "#6422c5" : isHighlighted ? "#d7c2fb" : "#e5e0ee",
                            background: "#fff",
                            boxShadow: isCurrent ? "0 0 0 3px rgba(100,34,197,.1)" : "0 8px 20px rgba(50,28,91,.04)",
                          }}
                        >
                          {(isCurrent || isHighlighted) && (
                            <Chip label={isCurrent ? t("dashboard.billing.currentPlanBadge") : t("dashboard.billing.growingTeamsBadge")} size="small" sx={{ position: "absolute", top: 14, right: 14, color: isCurrent ? "#19743c" : "#6422c5", backgroundColor: isCurrent ? "#e6f8ed" : "#eee6ff", fontWeight: 500, fontSize: "var(--fs-12)" }} />
                          )}
                          <Stack direction="row" alignItems="center" gap={1.25}>
                            <Box sx={{ width: 36, height: 36, display: "grid", placeItems: "center", borderRadius: 1.25, color: isHighlighted ? "#6422c5" : "#4f2a8f", backgroundColor: isHighlighted ? "#eee6ff" : "#f1ecfb" }}>
                              {index === 0 ? <CreditCardRounded fontSize="small" /> : <AutoGraphRounded fontSize="small" />}
                            </Box>
                            <Box>
                              <Typography fontSize="var(--fs-16)" fontWeight={600} sx={{ color: "#241434" }}>{planLabel(option)}</Typography>
                              <Typography fontSize="var(--fs-12)" color="text.secondary">{option === "pro" ? t("dashboard.billing.readyToScale") : t("dashboard.billing.simpleStart")}</Typography>
                            </Box>
                          </Stack>
                          <Stack direction="row" alignItems="baseline" gap={0.5} sx={{ mt: 2 }}>
                            <Typography fontSize="var(--fs-24)" fontWeight={600} sx={{ color: "#241434", lineHeight: 1 }}>{formatMoney(price.unitAmount, price.currency)}</Typography>
                            <Typography fontSize="var(--fs-12)" color="text.secondary">/ {interval === "year" ? t("dashboard.billing.yearly").toLowerCase() : t("dashboard.billing.monthly").toLowerCase()}</Typography>
                          </Stack>
                          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.8, minHeight: 34 }}>{planDescription(option)}</Typography>
                          {metrics.length > 0 && (
                            <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1.5 }}>
                              {metrics.map((metric) => <Chip key={metric} icon={<CheckCircleRounded sx={{ fontSize: 14 }} />} label={metric} size="small" sx={{ color: "#51435f", backgroundColor: "#f6f3fa", fontSize: "var(--fs-12)", fontWeight: 500, "& .MuiChip-icon": { color: "#25a365" } }} />)}
                            </Stack>
                          )}
                          {interval === "year" && (
                            <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ mt: 1.25, color: "#16814d" }}>
                              {t("dashboard.billing.saveYearly", { amount: formatMoney(yearlySaving(prices, option), price.currency) })}
                            </Typography>
                          )}
                          {canManage && (
                            <Button variant={isCurrent ? "outlined" : "contained"} fullWidth disabled={isCurrent || Boolean(busy)} onClick={() => choosePlan(option)} sx={{ mt: 2, textTransform: "none", borderRadius: 1.5, minHeight: 40 }}>
                              {busy === `plan-${option}` ? t("dashboard.billing.updating") : action}
                            </Button>
                          )}
                        </Box>
                      </Grid>
                    );
                  })}
                </Grid>

                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="flex-end" gap={0.75} sx={{ mt: 2, pt: 1.75, borderTop: "1px solid #e9e3f2" }}>
                  <Button href="/contact-sales" variant="contained" sx={{ px: 2.5, minHeight: 42, borderRadius: 1.5, textTransform: "none", fontWeight: 600, color: "#fff", background: "linear-gradient(105deg, #5315b8 0%, #762be0 100%)", boxShadow: "0 5px 14px rgba(96, 35, 191, .22)", "&:hover": { background: "linear-gradient(105deg, #45109f 0%, #6420c5 100%)", boxShadow: "0 7px 18px rgba(96, 35, 191, .3)" } }}>{t("dashboard.billing.contactSales")}</Button>
                </Stack>
                {!canManage && <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.75 }}>{t("dashboard.billing.askManager")}</Typography>}
              </Box>
            </Card>
          )}

          <Card className="saas-card" id="ai-credit-usage" sx={{ p: { xs: 2, md: 2.75 }, borderRadius: 2, border: "1px solid #e4dafa", background: "linear-gradient(145deg, #fff 0%, #fcfaff 100%)" }}>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={1.5}>
              <Stack direction="row" gap={1.25} alignItems="center">
                <Box>
                  <Typography variant="h3">{t("dashboard.billing.aiCredits")}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.aiCreditsDescription")}</Typography>
                </Box>
              </Stack>
              {creditCurrencies.length > 0 && (
                <Box sx={{ alignSelf: { xs: "stretch", sm: "auto" }, textAlign: { sm: "right" } }}>
                  <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mb: 0.35 }}>{t("dashboard.billing.packageCurrency")}</Typography>
                  <Tabs
                    value={creditCurrencyMode}
                    onChange={(_, mode: "usd" | "location" | null) => {
                      if (mode) setCreditCurrencyMode(mode);
                    }}
                    aria-label={t("dashboard.billing.packageCurrency")}
                    sx={{ minHeight: 40, "& .MuiTab-root": { minHeight: 40, px: 1.5, fontSize: "var(--fs-13)" } }}
                  >
                    <Tab value="usd" label="USD" />
                    <Tab value="location" label={(detectedCreditCurrency ?? preferredLocationCurrency ?? "USD").toUpperCase()} />
                  </Tabs>
                  {localUsesUsdCheckout && (
                    <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mt: 0.4 }}>{t("dashboard.billing.usdPricesEstimate", { currency: displayCreditCurrency.toUpperCase() })}</Typography>
                  )}
                </Box>
              )}
            </Stack>

            {creditCheckout === "success" && <Alert severity="info" sx={{ mt: 2, borderRadius: 1.5 }}>{t("dashboard.billing.creditPurchaseConfirming")}</Alert>}
            {aiCreditsQuery.isError && <Alert severity="error" sx={{ mt: 2, borderRadius: 1.5 }}>{t("dashboard.billing.creditDetailsError")}</Alert>}

            <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
              <Grid item xs={12} md={5}>
                <Box sx={{ height: "100%", p: 2, border: "1px solid #ebe5f3", borderRadius: 1.75, backgroundColor: "#fff" }}>
                  <Typography fontSize="var(--fs-12)" fontWeight={500} letterSpacing=".08em" color="text.secondary">{t("dashboard.billing.purchasedCredits")}</Typography>
                  <Typography fontSize="var(--fs-32)" fontWeight={600} sx={{ mt: 0.25, color: "#261735", lineHeight: 1.25 }}>
                    {aiCreditsQuery.isPending ? "—" : number(aiCreditsQuery.data?.balance ?? 0)}
                  </Typography>
                  <Divider sx={{ my: 1.5 }} />
                  <Stack direction="row" justifyContent="space-between" gap={1}>
                    <Typography fontSize="var(--fs-12)" color="text.secondary">{t("dashboard.billing.usage")}</Typography>
                    <Typography fontSize="var(--fs-12)" fontWeight={600}>{monthlyAiLimit ? t("dashboard.billing.creditsLeft", { count: number(monthlyAiRemaining) }) : "—"}</Typography>
                  </Stack>
                  {monthlyAiLimit > 0 && <LinearProgress variant="determinate" value={Math.min((monthlyAiUsed / monthlyAiLimit) * 100, 100)} sx={{ mt: 1, height: 7, borderRadius: 9, backgroundColor: "#eeeaf5", "& .MuiLinearProgress-bar": { borderRadius: 9, backgroundColor: "#7a3be0" } }} />}
                  {monthlyAiLimit > 0 && monthlyAiRemaining <= monthlyAiLimit * 0.2 && (
                    <Alert severity={monthlyAiRemaining === 0 ? "warning" : "info"} sx={{ mt: 1.5, py: 0, borderRadius: 1.5 }}>
                      {monthlyAiRemaining === 0
                        ? t("dashboard.billing.includedCreditsUsed")
                        : monthlyAiRemaining <= monthlyAiLimit * 0.1
                          ? t("dashboard.billing.includedCreditsAlmostUsed", { count: number(monthlyAiRemaining) })
                          : t("dashboard.billing.includedCreditsRunningLow", { count: number(monthlyAiRemaining) })}
                    </Alert>
                  )}
                </Box>
              </Grid>
              <Grid item xs={12} md={7}>
                <Box sx={{ p: 2, border: "1px solid #ebe5f3", borderRadius: 1.75, backgroundColor: "#fff", height: "100%" }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                    <Box>
                      <Typography fontSize="var(--fs-14)" fontWeight={600}>{t("dashboard.billing.topUpCredits")}</Typography>
                      <Typography fontSize="var(--fs-12)" color="text.secondary">{t("dashboard.billing.oneTimeCreditPurchases")}</Typography>
                    </Box>
                  </Stack>
                  {aiCreditsQuery.isPending ? (
                    <Grid container spacing={1} sx={{ mt: 0.5 }}>{[0, 1, 2].map((item) => <Grid item xs={12} sm={4} key={item}><Skeleton variant="rounded" height={132} /></Grid>)}</Grid>
                  ) : !selectedCreditPackages.length ? (
                    <Alert severity="info" sx={{ mt: 1.5, borderRadius: 1.5 }}>{t("dashboard.billing.packagesUnavailable")}</Alert>
                  ) : (
                    <Grid container spacing={1} sx={{ mt: 0.5 }}>
                      {selectedCreditPackages.map((item) => (
                        <Grid item xs={12} sm={4} key={item.package}>
                          <Box sx={{ height: "100%", p: 1.5, border: "1px solid #e9e3f2", borderRadius: 1.5, backgroundColor: item.package === "growth" ? "#f8f4ff" : "#fff" }}>
                            {item.package === "growth" && <Chip label={t("dashboard.billing.popular")} size="small" sx={{ mb: 0.5, height: 20, color: "#6422c5", backgroundColor: "#eee6ff", fontSize: "var(--fs-12)" }} />}
                            <Typography fontSize="var(--fs-12)" fontWeight={600}>{creditPackageNames[item.package]}</Typography>
                            <Typography fontSize="var(--fs-20)" fontWeight={600} sx={{ mt: 0.5, color: "#261735" }}>{number(item.credits)}</Typography>
                            <Typography fontSize="var(--fs-12)" color="text.secondary">{t("dashboard.billing.credits")} · {formatAiCreditPackagePrice(item.unitAmount, item.currency, displayCreditCurrency, localPricing?.usdRate ?? null)}</Typography>
                            {canManage ? (
                              <Button fullWidth size="small" variant={item.package === "growth" ? "contained" : "outlined"} disabled={creditCheckoutMutation.isPending} onClick={() => creditCheckoutMutation.mutate({ pkg: item.package, currency: item.currency })} sx={{ mt: 1.25, textTransform: "none", whiteSpace: "nowrap" }}>
                                {creditCheckoutMutation.isPending && creditCheckoutMutation.variables?.pkg === item.package ? t("dashboard.billing.opening") : localUsesUsdCheckout ? t("dashboard.billing.buyOnceUsd") : t("dashboard.billing.buyOnce")}
                              </Button>
                            ) : <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mt: 1.25 }}>{t("dashboard.billing.askBillingManagerPurchase")}</Typography>}
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Box>
              </Grid>
            </Grid>

            <Accordion
              disableGutters
              elevation={0}
              sx={{
                mt: 2,
                overflow: "hidden",
                border: "1px solid #e9e3f2",
                borderRadius: "14px !important",
                background: "linear-gradient(135deg, #fbf9ff 0%, #f7f4fc 100%)",
                "&::before": { display: "none" },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreRounded sx={{ color: "#6d42ad" }} />}
                aria-controls="ai-credit-guide-content"
                id="ai-credit-guide-header"
                sx={{ px: { xs: 1.75, sm: 2.25 }, minHeight: 68, "& .MuiAccordionSummary-content": { my: 1.5 } }}
              >
                <Box>
                  <Typography fontSize="var(--fs-14)" fontWeight={600} sx={{ color: "#28183b" }}>{t("dashboard.billing.howCreditsWork")}</Typography>
                  <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mt: 0.25 }}>{t("dashboard.billing.creditsGuide")}</Typography>
                </Box>
              </AccordionSummary>
              <AccordionDetails id="ai-credit-guide-content" sx={{ px: { xs: 1.75, sm: 2.25 }, pt: 0, pb: 2.25 }}>
                <Grid container spacing={1.25}>
                  {[
                    [t("dashboard.billing.aiEmailCreator"), "10", t("dashboard.billing.perGeneration")],
                    [t("dashboard.billing.smartTranslation"), "10", t("dashboard.billing.perTargetLanguage")],
                    [t("dashboard.billing.aiJourneyAnalysis"), "100", t("dashboard.billing.perAnalysis")],
                    [t("dashboard.billing.journeyOptimization"), "50", t("dashboard.billing.perOptimization")],
                    [t("dashboard.billing.aiCustomizedJourney"), "50", t("dashboard.billing.perGeneratedJourney")],
                  ].map(([feature, amount, unit]) => (
                    <Grid item xs={12} sm={6} md={4} key={feature}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1.5} sx={{ minHeight: 54, px: 1.5, py: 1, border: "1px solid #ebe5f3", borderRadius: 1.5, backgroundColor: "rgba(255,255,255,.82)" }}>
                        <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ color: "#51445f" }}>{feature}</Typography>
                          <Typography fontSize="var(--fs-12)" fontWeight={600} whiteSpace="nowrap" sx={{ color: "#382354" }}>{amount} <Box component="span" fontWeight={400} color="text.secondary">{t("dashboard.billing.credits")} {unit}</Box></Typography>
                      </Stack>
                    </Grid>
                  ))}
                </Grid>
                <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.6 }}>
                  {t("dashboard.billing.creditPolicy")}
                </Typography>
              </AccordionDetails>
            </Accordion>
          </Card>
        </Stack>
      )}

      {tab === "history" && (!canManage ? managersOnly : (
        <Card className="saas-card" sx={{ p: 2.5 }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}>
            <Box>
              <Typography variant="h3">{t("dashboard.billing.billingHistory")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.billingHistoryDescription")}</Typography>
            </Box>
          </Stack>
          <Divider sx={{ my: 2 }} />
          {invoicesQuery.isError ? (
            <EmptyState size="compact" tone="error" title={t("dashboard.billing.invoicesLoadError")} action={{ label: t("dashboard.billing.tryAgain"), onClick: () => invoicesQuery.refetch() }} />
          ) : invoicesQuery.isPending ? (
            <Table size="small" role="status" aria-label={t("dashboard.billing.loadingInvoices")}>
              <TableHead>
                <TableRow>{[t("dashboard.billing.date"), t("dashboard.billing.invoice"), t("dashboard.billing.subtotal"), t("dashboard.billing.tax"), t("dashboard.billing.total"), t("dashboard.billing.status"), t("dashboard.billing.documents")].map((label, index) => <TableCell key={label} align={index === 6 ? "right" : "left"}>{label}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {[0, 1, 2].map((row) => (
                  <TableRow key={row} sx={{ height: 45 }}>
                    {[0, 1, 2, 3, 4, 5, 6].map((cell) => <TableCell key={cell}><Skeleton variant="text" width={cell === 5 ? 48 : "70%"} sx={cell === 6 ? { ml: "auto" } : undefined} /></TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : !invoicesQuery.data?.length ? (
            <EmptyState size="compact" icon={<ReceiptLongRounded />} title={t("dashboard.billing.noInvoices")} description={t("dashboard.billing.noInvoicesDescription")} />
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t("dashboard.billing.date")}</TableCell>
                    <TableCell>{t("dashboard.billing.invoice")}</TableCell>
                    <TableCell>{t("dashboard.billing.subtotal")}</TableCell>
                    <TableCell>{t("dashboard.billing.tax")}</TableCell>
                    <TableCell>{t("dashboard.billing.total")}</TableCell>
                    <TableCell>{t("dashboard.billing.status")}</TableCell>
                    <TableCell align="right">{t("dashboard.billing.documents")}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {invoicesQuery.data.map((invoice) => (
                    <TableRow key={invoice.id} hover>
                      <TableCell sx={{ fontSize: "var(--fs-12)", whiteSpace: "nowrap" }}>{formatBillingDate(invoice.createdAt)}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)", fontWeight: 500 }}>{invoice.number ?? "—"}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{formatMoney(invoice.subtotalExcludingTax, invoice.currency)}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{formatMoney(invoice.tax, invoice.currency)}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)", fontWeight: 500 }}>{formatMoney(invoice.total, invoice.currency)}</TableCell>
                      <TableCell>
                        <Chip
                          label={t(`dashboard.billing.invoiceStatuses.${invoice.status}`)}
                          size="small"
                          sx={{
                            color: invoice.status === "paid" ? "#19743c" : invoice.status === "open" ? "#a15c07" : "#5c5568",
                            backgroundColor: invoice.status === "paid" ? "#e7f8ed" : invoice.status === "open" ? "#fff4df" : "#f1eef5",
                            fontSize: "var(--fs-12)",
                            fontWeight: 500,
                          }}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontSize: "var(--fs-12)", whiteSpace: "nowrap" }}>
                        {invoice.hostedInvoiceUrl && <Link href={invoice.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer" underline="hover">{invoice.status === "open" ? t("dashboard.billing.pay") : t("dashboard.billing.view")}</Link>}
                        {invoice.hostedInvoiceUrl && invoice.invoicePdf && " · "}
                        {invoice.invoicePdf && <Link href={invoice.invoicePdf} target="_blank" rel="noopener noreferrer" underline="hover">PDF</Link>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Card>
      ))}

      {tab === "methods" && (!canManage ? managersOnly : (
        <Stack gap={2.5}>
          <Card className="saas-card" sx={{ p: 2.5 }}>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={2}>
              <Box>
                <Typography variant="h3">{t("dashboard.billing.paymentMethods")}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">{t("dashboard.billing.paymentMethodsDescription")}</Typography>
              </Box>
              {projectId && (
                <Button variant="contained" disabled={Boolean(busy)} onClick={updateCard} sx={{ textTransform: "none", borderRadius: 1.25 }}>
                  {busy === "card" ? t("dashboard.billing.opening") : t("dashboard.billing.addCard")}
                </Button>
              )}
            </Stack>
          </Card>
          {subscriptionQuery.isLoading && (
            <Grid container spacing={2} role="status" aria-label={t("dashboard.billing.loadingPaymentMethods")}>
              <Grid item xs={12} md={6}><Skeleton variant="rounded" sx={{ height: { xs: 266, sm: 281, md: 296 }, maxWidth: { md: 540 } }} /></Grid>
            </Grid>
          )}
          {!subscriptionQuery.isLoading && hasBillingAccount && projectId && (
            <SavedCards projectId={projectId} adding={busy === "card"} onAdd={updateCard} onChanged={async (message) => { await refresh(); setNotice(message); }} />
          )}
          {!subscriptionQuery.isLoading && !hasBillingAccount && (
            <Card className="saas-card">
              <EmptyState size="compact" icon={<CreditCardRounded />} title={t("dashboard.billing.noPaymentMethod")} description={t("dashboard.billing.noPaymentMethodDescription")} action={{ label: t("dashboard.billing.viewPlanOptions"), onClick: () => setTab("overview") }} />
            </Card>
          )}
          <Alert severity="info" icon={<ShieldRounded />} sx={{ borderRadius: 2 }}>
            {t("dashboard.billing.stripeCardNotice")}
          </Alert>
        </Stack>
      ))}

      {tab === "profile" && (!canManage ? managersOnly : (
        <Card className="saas-card" sx={{ p: 2.5 }}>
          <Typography variant="h3">{t("dashboard.billing.billingDetails")}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {t("dashboard.billing.billingDetailsDescription")}
          </Typography>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {profileFields.map(([key, label]) => (
              <Grid item xs={12} sm={key === "addressLine1" || key === "addressLine2" || key === "company" ? 6 : 4} key={key}>
                {subscriptionQuery.isLoading ? (
                  <Box sx={{ height: key === "country" || key === "vatId" ? 63 : 40 }}><Skeleton variant="rounded" height={40} /></Box>
                ) : <TextField
                  fullWidth
                  size="small"
                  label={t(`dashboard.billing.${label}`)}
                  value={profile[key] ?? ""}
                  onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value }))}
                  type={key === "email" ? "email" : "text"}
                  required={key === "email"}
                  helperText={key === "country" ? t("dashboard.billing.countryCodeHint") : key === "vatId" ? t("dashboard.billing.vatHint") : undefined}
                  inputProps={key === "country" ? { maxLength: 2, style: { textTransform: "uppercase" } } : undefined}
                />}
              </Grid>
            ))}
          </Grid>
          {profileError && <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>{profileError}</Alert>}
          <Stack direction="row" justifyContent="flex-end" sx={{ mt: 2 }}>
            <Button variant="contained" disabled={!projectId || !profile.email || saveProfile.isPending} onClick={submitProfile} sx={{ textTransform: "none" }}>
              {saveProfile.isPending ? t("dashboard.billing.saving") : t("dashboard.billing.saveBillingDetails")}
            </Button>
          </Stack>
        </Card>
      ))}

      {projectId && (
        <UpdatePaymentMethodDialog
          projectId={projectId}
          clientSecret={cardSecret}
          onClose={() => setCardSecret(null)}
          onSaved={async (message) => { setCardSecret(null); await refresh(); setNotice(message); }}
        />
      )}

      <Dialog open={confirmCancel} onClose={() => setConfirmCancel(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("dashboard.billing.cancelSubscriptionQuestion")}</DialogTitle>
        <DialogContent>
          <Typography fontSize="var(--fs-14)" color="text.secondary">
            {t("dashboard.billing.cancelSubscriptionDescription", { plan: planLabel(currentPlan), date: formatBillingDate(subscription?.currentPeriodEnd) })}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmCancel(false)} sx={{ textTransform: "none" }}>{t("dashboard.billing.keepSubscription")}</Button>
          <Button color="error" variant="contained" disabled={Boolean(busy)} sx={{ textTransform: "none" }} onClick={() => { setConfirmCancel(false); void run("cancel", () => billingApi.cancelSubscription(projectId!), t("dashboard.billing.subscriptionCancelled")); }}>
            {t("dashboard.billing.cancelSubscription")}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(change)} onClose={() => setChange(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("dashboard.billing.changeToQuestion", { plan: change ? planLabel(change.plan) : "", interval: change?.interval === "year" ? t("dashboard.billing.yearly").toLowerCase() : t("dashboard.billing.monthly").toLowerCase() })}</DialogTitle>
        <DialogContent>
          <Typography fontSize="var(--fs-14)" color="text.secondary">
            {change?.upgrade
              ? t("dashboard.billing.proratedChange")
              : t("dashboard.billing.scheduledChange", { date: formatBillingDate(subscription?.currentPeriodEnd), plan: "" })}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setChange(null)} sx={{ textTransform: "none" }}>{t("dashboard.billing.keepCurrentPlan")}</Button>
          <Button variant="contained" disabled={Boolean(busy)} sx={{ textTransform: "none" }} onClick={() => { const next = change!; setChange(null); void run(`plan-${next.plan}`, () => billingApi.changeSubscription(projectId!, { plan: next.plan, interval: next.interval }), next.upgrade ? t("dashboard.billing.planChangeRequested") : t("dashboard.billing.planChangeScheduled")); }}>
            {t("dashboard.billing.confirmChange")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
