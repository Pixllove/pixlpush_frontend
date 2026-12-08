"use client";

import { useState } from "react";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { EditRounded, InfoOutlined } from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

/** Membership rules for one external segment: the exact products and signals that decide who is in. */
export type EventSource = "web" | "mobile" | "webhook";

export type Membership = {
  products: string[];
  signals: string[];
  userTypes: string[];
  /** Event rule (no products): the one source its events were picked from. */
  eventSource?: EventSource;
};

/** An event rule: events from one source, no product. Anything else with values is a product rule. */
export const isEventRule = (membership?: Membership) => Boolean(membership?.eventSource);

/**
 * Signals a rule can use, as the webhook sends them, and the subscription state each stands for.
 * Must match the backend (billing-events.ts and the EntitlementState enum).
 */
export const MEMBERSHIP_SIGNALS: {
  value: string;
  state: string;
  kind: "event" | "state";
}[] = [
  { value: "purchase", state: "active", kind: "event" },
  { value: "one_time_purchase", state: "active", kind: "event" },
  { value: "subscription_started", state: "active", kind: "event" },
  { value: "subscription_renewed", state: "active", kind: "event" },
  { value: "trial_converted", state: "active", kind: "event" },
  { value: "subscription_product_changed", state: "active", kind: "event" },
  { value: "subscription_upgraded", state: "active", kind: "event" },
  { value: "subscription_downgraded", state: "active", kind: "event" },
  { value: "subscription_renew_restored", state: "restored", kind: "event" },
  { value: "will_renew", state: "restored", kind: "event" },
  { value: "subscription_restored", state: "active", kind: "event" },
  { value: "purchase_restored", state: "active", kind: "event" },
  { value: "subscription_cancelled", state: "cancellation_scheduled", kind: "event" },
  { value: "trial_cancelled", state: "cancellation_scheduled", kind: "event" },
  { value: "subscription_billing_retry_entered", state: "billing_retry", kind: "event" },
  { value: "trial_billing_retry", state: "billing_retry", kind: "event" },
  { value: "trial_billing_retry_entered", state: "billing_retry", kind: "event" },
  { value: "in_app_refunded", state: "refunded", kind: "event" },
  { value: "trial_started", state: "trialing", kind: "event" },
  {
    value: "subscription_canceled",
    state: "cancellation_scheduled",
    kind: "event",
  },
  { value: "trial_canceled", state: "cancellation_scheduled", kind: "event" },
  {
    value: "subscription_billing_retry",
    state: "billing_retry",
    kind: "event",
  },
  { value: "subscription_expired", state: "expired", kind: "event" },
  { value: "trial_expired", state: "expired", kind: "event" },
  { value: "subscription_refunded", state: "refunded", kind: "event" },
  { value: "subscription_revoked", state: "revoked", kind: "event" },
  { value: "active", state: "active", kind: "state" },
  { value: "trialing", state: "trialing", kind: "state" },
  { value: "grace_period", state: "grace_period", kind: "state" },
  { value: "billing_retry", state: "billing_retry", kind: "state" },
  {
    value: "cancellation_scheduled",
    state: "cancellation_scheduled",
    kind: "state",
  },
  { value: "restored", state: "restored", kind: "state" },
  { value: "expired", state: "expired", kind: "state" },
  { value: "refunded", state: "refunded", kind: "state" },
  { value: "revoked", state: "revoked", kind: "state" },
];
const SIGNAL = new Map(MEMBERSHIP_SIGNALS.map((item) => [item.value, item]));

const PERIOD_LABEL: Record<string, string> = {
  weekly: "Weekly subscription",
  monthly: "Monthly subscription",
  quarterly: "Quarterly subscription",
  yearly: "Yearly subscription",
  one_time: "One-time payment",
};

const STATE_LABEL: Record<string, string> = {
  active: "active",
  restored: "restored",
  trialing: "in trial",
  grace_period: "in grace period",
  billing_retry: "in billing retry",
  cancellation_scheduled: "cancelled (access until period end)",
  expired: "expired",
  refunded: "refunded",
  revoked: "revoked",
};
const PERIOD_LABEL_DE: Record<string, string> = {
  weekly: "Wöchentliches Abonnement",
  monthly: "Monatliches Abonnement",
  quarterly: "Vierteljährliches Abonnement",
  yearly: "Jährliches Abonnement",
  one_time: "Einmalige Zahlung",
};
const STATE_LABEL_DE: Record<string, string> = {
  active: "aktiv",
  restored: "wiederhergestellt",
  trialing: "im Testzeitraum",
  grace_period: "in der Kulanzfrist",
  billing_retry: "Zahlungswiederholung läuft",
  cancellation_scheduled: "gekündigt (Zugriff bis zum Ende des Zeitraums)",
  expired: "abgelaufen",
  refunded: "erstattet",
  revoked: "widerrufen",
};

/** The subscription states a rule accepts; an active rule also accepts restored, as the backend does. */
export function membershipStates(signals: string[]): string[] {
  const states = new Set(
    signals
      .map((signal) => SIGNAL.get(signal)?.state)
      .filter((s): s is string => Boolean(s)),
  );
  if (states.has("active")) states.add("restored");
  return [...states];
}

/** Problems that block saving this row. Mirrors the backend's checks. */
export function membershipIssues(membership: Membership): string[] {
  if (isEventRule(membership)) return membership.signals.length ? [] : ["Choose at least one event."];
  const issues: string[] = [];
  if (!membership.products.length) issues.push("Choose at least one product.");
  if (!membership.signals.length)
    issues.push("Choose at least one event or state.");
  const unknown = membership.signals.filter((signal) => !SIGNAL.has(signal));
  if (unknown.length)
    issues.push(`Unknown event or state: ${unknown.join(", ")}.`);
  return issues;
}

/**
 * Why this row cannot be turned on yet, or null when it can. What is required comes from the
 * rules the row would publish, never from a name:
 * - product rules (any product or billing event set): a product and an event; user type may stay "Any";
 * - a predefined segment without product rules: nothing, its own events decide;
 * - otherwise (follows the server's segment): segment_entered received for it.
 */
export function enableBlocker(
  membership: Membership | undefined,
  suggestion: { enteredUsers?: number } | null | undefined,
  predefined = false,
): string | null {
  if (membership && (membership.products.length || membership.signals.length || membership.userTypes.length)) {
    const issues = membershipIssues(membership);
    return issues.length ? issues.join(" ") : null;
  }
  if (predefined) return null;
  if ((suggestion?.enteredUsers ?? 0) > 0) return null;
  return "Your server has not sent segment_entered for this segment yet, and it has no product rules.";
}

const SOURCE_FIELDS: [EventSource, string, string][] = [
  ["web", "Web SDK event", "Web-SDK-Ereignis"],
  ["mobile", "App SDK event", "App-SDK-Ereignis"],
  ["webhook", "Webhook event", "Webhook-Ereignis"],
];

/**
 * Events from one source (Web SDK, App SDK or Webhook) for segments that aren't purchase or
 * trial based. Events are OR'ed; once one source has a pick, the others are locked until it is cleared.
 * Options are only events actually received from that source, names exactly as sent.
 */
export function SourceEventsEditor({
  segmentName,
  membership,
  received,
  disabled,
  onChange,
}: {
  segmentName: string;
  membership: Membership | undefined;
  received: Record<EventSource, string[]>;
  disabled?: boolean;
  onChange: (membership: Membership | undefined) => void;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const active = membership?.eventSource;
  return (
    <Stack gap={0.75} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1, minWidth: 0, bgcolor: "background.paper" }} aria-label={`${segmentName} events`}>
      {SOURCE_FIELDS.map(([source, en, deLabel]) => (
        <ChipField
          key={source}
          label={de ? deLabel : en}
          value={active === source ? membership!.signals : []}
          options={received[source]}
          disabled={disabled || (Boolean(active) && active !== source)}
          placeholder={
            active && active !== source
              ? de ? "Nur eine Quelle pro Segment" : "One source per segment"
              : received[source].length
                ? de ? "Ereignis auswählen" : "Choose an event"
                : de ? "Erscheint, sobald Ereignisse eingehen" : "Appears once events are received"
          }
          onChange={(next) => onChange(next.length ? { products: [], signals: next, userTypes: [], eventSource: source } : undefined)}
        />
      ))}
      <Typography variant="caption" color="text.secondary">
        {de ? "Eines der gewählten Ereignisse genügt (ODER). Leere die Auswahl, um die Quelle zu wechseln." : "Any one of the chosen events puts users in (OR). Clear the selection to switch source."}
      </Typography>
    </Stack>
  );
}

const chipSx = {
  bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))",
  fontFamily: "var(--pp-mono)",
} as const;

function ChipField({
  label,
  value,
  options,
  freeSolo,
  disabled,
  placeholder,
  describe,
  onChange,
}: {
  /** Optional hint after an option, e.g. "Monthly" or "One-time". */
  describe?: (option: string) => string | null | undefined;
  label: string;
  value: string[];
  options: string[];
  freeSolo?: boolean;
  disabled?: boolean;
  placeholder: string;
  onChange: (value: string[]) => void;
}) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      gap={{ xs: 0.5, sm: 1 }}
      alignItems={{ sm: "center" }}
    >
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ width: { sm: 80 }, flexShrink: 0 }}
      >
        {label}
      </Typography>
      <Autocomplete
        multiple
        size="small"
        freeSolo={freeSolo}
        autoHighlight={!freeSolo}
        // Exact and prefix matches first, so typing "billing_retry" never picks "subscription_billing_retry".
        filterOptions={(items, { inputValue }) => {
          const query = inputValue.trim().toLowerCase();
          const rank = (item: string) =>
            item === query ? 0 : item.startsWith(query) ? 1 : 2;
          return items
            .filter((item) => item.toLowerCase().includes(query))
            .sort((a, b) => rank(a) - rank(b));
        }}
        options={options}
        value={value}
        disabled={disabled}
        filterSelectedOptions
        limitTags={2}
        getLimitTagsText={(more) => `+${more}`}
        onChange={(_, next) =>
          onChange([
            ...new Set(next.map((item) => item.trim()).filter(Boolean)),
          ])
        }
        renderOption={(props, option) => {
          const { key, ...rest } = props as typeof props & { key: string };
          const hint = describe?.(option);
          return (
            <li key={key} {...rest}>
              {option}
              {hint ? <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>{hint}</Typography> : null}
            </li>
          );
        }}
        renderTags={(items, getTagProps) =>
          items.map((item, index) => {
            const { key, ...props } = getTagProps({ index });
            return (
              <Chip
                key={key}
                size="small"
                label={item}
                sx={chipSx}
                {...props}
              />
            );
          })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder={value.length ? undefined : placeholder}
            inputProps={{ ...params.inputProps, "aria-label": label }}
            sx={{
              "& .MuiInputBase-root": { minHeight: 34, py: "2px !important" },
              "& .MuiAutocomplete-tag": { my: "1px" },
            }}
          />
        )}
        sx={{ flex: 1, minWidth: 0 }}
      />
    </Stack>
  );
}

/** Third column of a 3.1 row: membership rules on subscription data, with a suggestion from the webhook sample. */
export function MembershipEditor({
  segmentName,
  membership,
  products,
  observedSignals = [],
  productPeriods = {},
  userTypes = [],
  suggestion,
  disabled,
  onChange,
}: {
  segmentName: string;
  membership: Membership | undefined;
  /** Product ids seen in the webhook sample. */
  products: string[];
  /** Each product's billing period, sent by the server or detected (weekly … yearly, one_time). */
  productPeriods?: Record<string, string | null>;
  /** Subscription events seen in the sample; listed first. */
  observedSignals?: string[];
  /** user_type values seen in the sample. */
  userTypes?: string[];
  /** Proposed from the sample; applied only when the customer clicks "Use suggestion". */
  suggestion?: (Membership & { note: string }) | null;
  disabled?: boolean;
  onChange: (membership: Membership | undefined) => void;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const usable =
    suggestion && suggestion.products.length && suggestion.signals.length
      ? suggestion
      : null;
  // No saved rule yet: prefill from the webhook sample; it is saved when the customer publishes.
  const rule =
    membership ??
    (usable
      ? {
          products: usable.products,
          signals: usable.signals,
          userTypes: usable.userTypes,
        }
      : { products: [], signals: [], userTypes: [] });
  // An emptied rule is dropped, so the row saves without membership rules.
  const update = (next: Membership) =>
    onChange(
      next.products.length || next.signals.length || next.userTypes.length
        ? next
        : undefined,
    );
  const issues = membership ? membershipIssues(membership) : [];
  const states = membershipStates(rule.signals);
  const signalOptions = [
    ...observedSignals.filter((value) => SIGNAL.has(value)),
    ...MEMBERSHIP_SIGNALS.map((item) => item.value).filter(
      (value) => !observedSignals.includes(value),
    ),
  ];
  return (
    <Stack
      gap={0.75}
      sx={{
        position: "relative",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
        p: 1,
        pr: 4,
        minWidth: 0,
        bgcolor: "background.paper",
      }}
      aria-label={`${segmentName} membership rules`}
    >
      {/* Products only matter for product rules: shown once the rule has a product or a billing event. */}
      {(rule.products.length > 0 || rule.signals.length > 0) && <ChipField
        label={de ? "Produkt" : "Product"}
        value={rule.products}
        options={products}
        freeSolo
        disabled={disabled}
        placeholder={
          products.length ? (de ? "Produkt-ID auswählen" : "Choose a product id") : "z. B. premium_monthly"
        }
        describe={(product) => (de ? PERIOD_LABEL_DE : PERIOD_LABEL)[productPeriods[product] ?? ""] ?? null}
        onChange={(next) => update({ ...rule, products: next })}
      />}
      <ChipField
        label={de ? "Ereignis / Daten" : "Event / data"}
        value={rule.signals}
        options={signalOptions}
        disabled={disabled}
        placeholder={de ? "z. B. subscription_renewed" : "e.g. subscription_renewed"}
        onChange={(next) => update({ ...rule, signals: next })}
      />
      <ChipField
        label={de ? "Benutzertyp" : "User type"}
        value={rule.userTypes}
        options={userTypes}
        freeSolo
        disabled={disabled}
        placeholder={de ? "Beliebig" : "Any"}
        onChange={(next) => update({ ...rule, userTypes: next })}
      />
      {states.length > 0 && rule.products.length > 0 && (
        <Tooltip
          arrow
          title={
            de ? (
              <Box component="ul" sx={{ m: 0, pl: 2 }}>
                <li><b>Eintritt und Verbleib</b> solange ein {rule.products.join(" oder ")} Abonnement den Status {states.map((s) => STATE_LABEL_DE[s] ?? s).join(", ")}{rule.userTypes.length ? ` und der Benutzertyp ${rule.userTypes.join(" oder ")} ist` : ""} hat.</li>
                <li><b>Austritt</b> bei jedem anderen Status dieses Produkts oder wenn der Benutzertyp nicht mehr übereinstimmt.</li>
                <li>Andere Produkte ändern dieses Segment nie.</li>
              </Box>
            ) : (
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              <li>
                <b>Enters and stays</b> while a {rule.products.join(" or ")}{" "}
                {de ? "Abonnement hat den Status " : "subscription is "}
                {states.map((s) => (de ? STATE_LABEL_DE : STATE_LABEL)[s] ?? s).join(", ")}
                {rule.userTypes.length
                  ? de ? ` und der Benutzertyp ${rule.userTypes.join(" oder ")} ist` : ` and user type is ${rule.userTypes.join(" or ")}`
                  : ""}
                .
              </li>
              <li>
                <b>{de ? "Austritt" : "Exits"}</b>{de ? " bei jedem anderen Status dieses Produkts oder wenn der Benutzertyp nicht mehr übereinstimmt." : " on any other state for that product, or when the user type no longer matches."}
              </li>
              <li>{de ? "Andere Produkte ändern dieses Segment nie." : "Other products never change this segment."}</li>
            </Box>
            )
          }
        >
          <IconButton
            size="small"
            aria-label={de ? "So funktioniert die Mitgliedschaft" : "How membership works"}
            sx={{ position: "absolute", top: 4, right: 4 }}
          >
            <InfoOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {issues.map((issue) => (
        <Alert key={issue} severity="warning" sx={{ py: 0 }}>
          {de
            ? issue === "Choose at least one product."
              ? "Wähle mindestens ein Produkt aus."
              : issue === "Choose at least one event or state."
                ? "Wähle mindestens ein Ereignis oder einen Status aus."
                : issue
            : issue}
        </Alert>
      ))}
    </Stack>
  );
}

const CUSTOM = "__custom__";

/**
 * Second column: associate a predefined lifecycle segment, or create a custom one and
 * rename it inline with the pencil. No free text in the predefined list.
 */
export function LifecyclePicker({
  value,
  predefined,
  suggested,
  defaultCustomName,
  displayLabel,
  disabled,
  onChange,
}: {
  value: string | undefined;
  predefined: string[];
  suggested?: string;
  defaultCustomName: string;
  displayLabel?: (label: string) => string;
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const custom = Boolean(value) && !predefined.includes(value!);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const commit = () => {
    const name = draft.trim();
    if (name) onChange(name);
    setEditing(false);
  };
  const caption = (
    <Typography
      variant="caption"
      color="text.secondary"
      component="p"
      sx={{ mb: 0.5 }}
    >
      {de ? "PixlPush-Lifecycle-Segment" : "PixlPush lifecycle segment"}
    </Typography>
  );
  if (custom) {
    return (
      <Box sx={{ minWidth: 0 }}>
        {caption}
        <Stack
          direction="row"
          gap={0.75}
          alignItems="center"
          sx={{ minWidth: 0 }}
        >
          {editing ? (
            <TextField
              size="small"
              autoFocus
              label={de ? "Benutzerdefiniertes Lifecycle-Segment" : "Custom lifecycle segment"}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Enter") commit();
                if (event.key === "Escape") setEditing(false);
              }}
              inputProps={{ maxLength: 120 }}
              sx={{ flex: 1, minWidth: 0 }}
            />
          ) : (
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                px: 1.5,
                py: 0.75,
                borderRadius: 1.5,
                bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))",
              }}
            >
              <Typography variant="body2" noWrap title={value}>
                {value}
              </Typography>
            </Box>
          )}
          <IconButton
            size="small"
            color="primary"
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.5,
            }}
            aria-label={`Rename ${value}`}
            disabled={disabled}
            onClick={() => {
              setDraft(value ?? "");
              setEditing(true);
            }}
          >
            <EditRounded fontSize="small" />
          </IconButton>
          <Button
            size="small"
            disabled={disabled}
            onClick={() => onChange(undefined)}
          >
            {de ? "Ändern" : "Change"}
          </Button>
        </Stack>
      </Box>
    );
  }
  return (
    <Box sx={{ minWidth: 0 }}>
      {caption}
      <TextField
        select
        size="small"
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value;
          if (next === CUSTOM) {
            setDraft(defaultCustomName);
            onChange(defaultCustomName);
            setEditing(true);
            return;
          }
          onChange(next || undefined);
        }}
        SelectProps={{ displayEmpty: true, renderValue: (selected) => selected ? displayLabel?.(String(selected)) ?? String(selected) : undefined }}
        inputProps={{ "aria-label": de ? "PixlPush-Lifecycle-Segment" : "PixlPush lifecycle segment" }}
        sx={{ width: "100%", minWidth: 0 }}
      >
        <MenuItem value="">
          <Typography component="span" color="text.secondary">
            {de ? "Nicht zugeordnet" : "Not associated"}
          </Typography>
        </MenuItem>
        {predefined.map((label) => (
          <MenuItem key={label} value={label}>
            {displayLabel?.(label) ?? label}
            {label === suggested ? (de ? " (vorgeschlagen)" : " (suggested)") : ""}
          </MenuItem>
        ))}
        <MenuItem
          value={CUSTOM}
          sx={{
            color: "primary.main",
            borderTop: "1px solid",
            borderColor: "divider",
          }}
        >
          + {de ? "Benutzerdefiniertes Lifecycle-Segment erstellen" : "Create custom lifecycle segment"}
        </MenuItem>
      </TextField>
    </Box>
  );
}
