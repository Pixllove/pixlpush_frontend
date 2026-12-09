"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { CheckRounded, CloseRounded, EditRounded, ExpandMoreRounded, InfoOutlined } from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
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
export type SegmentType = "purchase" | "other";

export type Membership = {
  products: string[];
  signals: string[];
  exitSignals?: string[];
  userTypes: string[];
  /** Legacy shared source from earlier webhook mappings. */
  eventSource?: EventSource;
  entrySource?: EventSource;
  exitSource?: EventSource;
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
/** Other spellings the backend also accepts; listed only when the webhook really sent them. */
const SPELLING_ALIAS = new Set(["trial_cancelled", "subscription_cancelled", "trial_billing_retry_entered", "subscription_billing_retry_entered"]);
/** Where users go next from each subscription state: the exit side of a purchase rule. */
const NEXT_STATES: Record<string, string[]> = {
  active: ["cancellation_scheduled", "expired", "refunded"],
  restored: ["cancellation_scheduled", "expired", "refunded"],
  cancellation_scheduled: ["restored", "expired", "refunded"],
  billing_retry: ["active", "expired"],
  trialing: ["active", "cancellation_scheduled", "expired"],
  expired: ["active"],
  refunded: ["active"],
};
/** Suggested exit events for purchase entry events: the events that move users to a next state. */
export function purchaseExitSuggestions(entry: string[]): string[] {
  const states = new Set(entry.flatMap((signal) => NEXT_STATES[SIGNAL.get(signal)?.state ?? ""] ?? []));
  return MEMBERSHIP_SIGNALS
    .filter((item) => states.has(item.state) && !SPELLING_ALIAS.has(item.value) && !entry.includes(item.value))
    .map((item) => item.value);
}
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
export function membershipIssues(membership?: Membership, selectedType?: SegmentType): string[] {
  const segmentType = selectedType ?? (membership?.products.length ? "purchase" : "other");
  if (!membership) {
    return selectedType
      ? segmentType === "purchase"
        ? ["Choose at least one product.", "Choose a source field and at least one entry event.", "Choose a source field and at least one exit event."]
        : ["Choose a source field and at least one entry event.", "Choose a source field and at least one exit event."]
      : [];
  }
  const legacyShape = selectedType === undefined && !membership.entrySource && !membership.exitSource;
  const overlap = (membership.exitSignals ?? []).filter((signal) => membership.signals.includes(signal));
  if (overlap.length) return [`An event cannot be both an entry and exit event: ${overlap.join(", ")}.`];
  if (legacyShape) {
    if (isEventRule(membership)) return membership.signals.length ? [] : ["Choose at least one event."];
    const oldIssues: string[] = [];
    if (!membership.products.length) oldIssues.push("Choose at least one product.");
    if (!membership.signals.length) oldIssues.push("Choose at least one event or state.");
    const unknown = membership.signals.filter((signal) => !SIGNAL.has(signal));
    if (unknown.length) oldIssues.push(`Unknown event or state: ${unknown.join(", ")}.`);
    return oldIssues;
  }
  const issues: string[] = [];
  if (segmentType === "purchase" && !membership.products.length) issues.push("Choose at least one product.");
  if (!membership.entrySource) issues.push("Choose at least one entry event.");
  if (!membership.signals.length) issues.push("Choose at least one entry event.");
  if (!membership.exitSource) issues.push("Choose at least one exit event.");
  if (!(membership.exitSignals ?? []).length) issues.push("Choose at least one exit event.");
  if (segmentType === "other" && membership.userTypes.length) issues.push("User type only applies to purchase rules.");
  if (segmentType === "purchase") {
    const unknown = [...membership.signals, ...(membership.exitSignals ?? [])].filter((signal) => !SIGNAL.has(signal));
    if (unknown.length) issues.push(`Unknown event or state: ${unknown.join(", ")}.`);
  }
  return [...new Set(issues)];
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
  segmentType?: SegmentType,
): string | null {
  if (segmentType) {
    const issues = membershipIssues(membership, segmentType);
    return issues.length ? issues.join(" ") : null;
  }
  if (membership && (membership.products.length || membership.signals.length || membership.userTypes.length)) {
    const issues = membershipIssues(membership);
    return issues.length ? issues.join(" ") : null;
  }
  if (predefined) return null;
  if ((suggestion?.enteredUsers ?? 0) > 0) return null;
  return "Your server has not sent segment_entered for this segment yet, and it has no product rules.";
}

// Display order; webhook is the recommended source.
const SOURCE_FIELDS: [EventSource, string, string][] = [
  ["webhook", "Webhook", "Webhook"],
  ["mobile", "App SDK", "App SDK"],
  ["web", "Web SDK", "Web SDK"],
];
const RECOMMENDED_SOURCE: EventSource = "webhook";

const sourceLabel = (source: EventSource, de: boolean) => {
  const match = SOURCE_FIELDS.find(([value]) => value === source)!;
  return de ? match[2] : match[1];
};

/** Rules lay out from the cell's own width: label | data source | event when wide, stacked when narrow. */
const WIDE = "@container rules (min-width: 500px)";
const ruleGridSx = {
  display: "grid",
  gap: 1,
  gridTemplateColumns: "minmax(0, 1fr)",
  alignItems: "start",
  minWidth: 0,
  [WIDE]: { gridTemplateColumns: "86px 172px minmax(0, 1fr)", columnGap: 1.5 },
} as const;
const ruleLabelSx = { fontSize: 13, fontWeight: 700, lineHeight: 1.25, minWidth: 0, [WIDE]: { pt: "8px" } } as const;

/** One rule line whose control spans both field columns (Product, User type). */
function RuleRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <Box sx={ruleGridSx}>
      <Typography component="div" sx={ruleLabelSx}>{label}</Typography>
      <Box sx={{ minWidth: 0, [WIDE]: { gridColumn: "2 / -1" } }}>{children}</Box>
    </Box>
  );
}


function RecommendedBadge({ de }: { de: boolean }) {
  return <Chip size="small" label={de ? "Empfohlen" : "Recommended"} sx={{ height: 18, flexShrink: 0, fontSize: 10, fontWeight: 500, bgcolor: "rgba(124, 58, 237, 0.12)", color: "primary.main", "& .MuiChip-label": { px: 0.5 } }} />;
}

/** One independently sourced event rule: data source, then events from it, with suggestions. */
export function MembershipEventField({
  segmentName,
  label,
  side,
  source,
  values,
  received,
  sourceOptions,
  suggestions = [],
  suggestionsBySource,
  extraOptions = [],
  receivedReady = true,
  disabled,
  onSourceChange,
  onValuesChange,
  onPrefill,
}: {
  /** Prefill goes here when given (a pending change, merged into the latest state), else to onValuesChange. */
  onPrefill?: (events: string[]) => void;
  /** False while received events load: nothing is marked inactive until they arrive. */
  receivedReady?: boolean;
  /** Known events offered in the list without counting as received (e.g. standard billing events). */
  extraOptions?: string[];
  segmentName: string;
  label: string;
  side: "entry" | "exit";
  source?: EventSource;
  values: string[];
  received: Record<EventSource, string[]>;
  sourceOptions: EventSource[];
  suggestions?: string[];
  suggestionsBySource?: Partial<Record<EventSource, string[]>>;
  disabled?: boolean;
  onSourceChange: (source: EventSource | undefined) => void;
  onValuesChange: (events: string[]) => void;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const sources = SOURCE_FIELDS.map(([value]) => value).filter((value) => sourceOptions.includes(value));
  const sourceEvents = source ? received[source] ?? [] : [];
  const sourceSuggestions = [...new Set(sourceSuggestionsFor(source, suggestions, suggestionsBySource))];
  const options = [...new Set([...sourceSuggestions, ...[...sourceEvents].sort(), ...(source === "webhook" ? extraOptions : []), ...values])];
  const caption = (text: string) => <Typography component="div" sx={{ fontSize: 12, fontWeight: 600, mb: 0.5 }}>{text}</Typography>;
  // Every segment needs entry and exit events: an empty side starts with its suggestions, once, so clearing sticks.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || disabled || !source || values.length || !sourceSuggestions.length) return;
    prefilled.current = true;
    (onPrefill ?? onValuesChange)(sourceSuggestions);
  }, [source, values.length, sourceSuggestions.join(","), disabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Box sx={ruleGridSx} data-side={side}>
      <Typography component="div" sx={{ ...ruleLabelSx, [WIDE]: { pt: "26px" } }}>{label}</Typography>
      <Box sx={{ minWidth: 0 }}>
        {caption(de ? "Datenquelle" : "Data source")}
        <TextField
          select
          size="small"
          fullWidth
          value={source ?? ""}
          disabled={disabled}
          onChange={(event) => onSourceChange((event.target.value || undefined) as EventSource | undefined)}
          SelectProps={{
            displayEmpty: true,
            renderValue: (selected) => selected
              ? <Stack direction="row" gap={0.75} alignItems="center" sx={{ minWidth: 0 }}><span>{sourceLabel(selected as EventSource, de)}</span>{selected === RECOMMENDED_SOURCE && <RecommendedBadge de={de} />}</Stack>
              : <Typography component="span" color="text.secondary" sx={{ fontSize: 13 }}>{de ? "Quelle auswählen" : "Select a source"}</Typography>,
          }}
          inputProps={{ "aria-label": `${segmentName} ${label} source field` }}
          sx={{ "& .MuiSelect-select": { fontSize: 13, py: "7px", pl: "10px", pr: "26px !important" }, "& .MuiSelect-icon": { right: 4 } }}
        >
          {sources.map((item) => (
            <MenuItem key={item} value={item} sx={{ gap: 0.75, fontSize: 13, "&.Mui-selected": { bgcolor: "rgba(124, 58, 237, 0.08)" } }}>
              {item === source ? <CheckRounded sx={{ fontSize: 18, color: "primary.main" }} /> : <Box sx={{ width: 18 }} />}
              {sourceLabel(item, de)}
              {item === RECOMMENDED_SOURCE && <RecommendedBadge de={de} />}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        {caption(de ? "Ereignis" : "Event")}
        <ChipField
          label={`${label} events`}
          showLabel={false}
          value={values}
          options={options}
          disabled={disabled || !source}
          placeholder={source ? (de ? "Ereignisse auswählen" : "Choose events") : (de ? "Zuerst eine Quelle auswählen" : "Choose a source first")}
          inactive={receivedReady ? (event) => !sourceEvents.includes(event) : undefined}
          onChange={onValuesChange}
        />
      </Box>
    </Box>
  );
}

function sourceSuggestionsFor(
  source: EventSource | undefined,
  fallback: string[],
  bySource?: Partial<Record<EventSource, string[]>>,
) {
  return source && bySource ? bySource[source] ?? [] : fallback;
}

/** Entry and exit event rules for Other segments. Each list uses OR logic. */
export function SourceEventsEditor({
  segmentName,
  membership,
  received,
  sourceOptions,
  entrySuggestions,
  exitSuggestions,
  entrySuggestionsBySource,
  exitSuggestionsBySource,
  disabled,
  onChange,
  receivedReady,
  onPrefill,
}: {
  /** Merge a prefilled side into the latest membership (see MembershipEventField). */
  onPrefill?: (patch: Partial<Membership>) => void;
  receivedReady?: boolean;
  segmentName: string;
  membership: Membership | undefined;
  received: Record<EventSource, string[]>;
  sourceOptions: EventSource[];
  entrySuggestions?: string[];
  exitSuggestions?: string[];
  entrySuggestionsBySource?: Partial<Record<EventSource, string[]>>;
  exitSuggestionsBySource?: Partial<Record<EventSource, string[]>>;
  disabled?: boolean;
  onChange: (membership: Membership | undefined) => void;
}) {
  const fallback = sourceOptions.includes(RECOMMENDED_SOURCE) ? RECOMMENDED_SOURCE : undefined;
  const entrySource = membership?.entrySource ?? membership?.eventSource ?? fallback;
  const exitSource = membership?.exitSource ?? membership?.eventSource ?? fallback;
  const update = (patch: Partial<Membership>) => onChange({
    products: [],
    signals: membership?.signals ?? [],
    exitSignals: membership?.exitSignals ?? [],
    userTypes: [],
    ...membership,
    ...patch,
  });
  return (
    <Stack gap={1.5} sx={rulesCardSx} aria-label={`${segmentName} membership rules`}>
      <MembershipEventField
        receivedReady={receivedReady}
        segmentName={segmentName}
        label="Entry event"
        side="entry"
        source={entrySource}
        values={membership?.signals ?? []}
        received={received}
        sourceOptions={sourceOptions}
        suggestions={entrySuggestions}
        suggestionsBySource={entrySuggestionsBySource}
        disabled={disabled}
        onSourceChange={(entrySource) => update({ entrySource, eventSource: undefined, signals: [] })}
        onValuesChange={(signals) => update({ signals, entrySource, eventSource: undefined })}
        onPrefill={onPrefill && ((signals) => onPrefill({ signals, entrySource }))}
      />
      <MembershipEventField
        receivedReady={receivedReady}
        segmentName={segmentName}
        label="Exit event"
        side="exit"
        source={exitSource}
        values={membership?.exitSignals ?? []}
        received={received}
        sourceOptions={sourceOptions}
        suggestions={exitSuggestions}
        suggestionsBySource={exitSuggestionsBySource}
        disabled={disabled}
        onSourceChange={(exitSource) => update({ exitSource, exitSignals: [] })}
        onValuesChange={(exitSignals) => update({ exitSignals, exitSource })}
        onPrefill={onPrefill && ((exitSignals) => onPrefill({ exitSignals, exitSource }))}
      />
    </Stack>
  );
}

const rulesCardSx = {
  containerType: "inline-size",
  containerName: "rules",
  minWidth: 0,
  width: "100%",
} as const;

const chipSx = {
  bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))",
  fontFamily: "var(--pp-mono)",
  // One line, compact, so full event names fit; "…" only as a last resort, with the name on hover.
  height: 22,
  fontSize: 11,
  maxWidth: "100%",
  "& .MuiChip-label": { px: 0.75 },
  "& .MuiChip-deleteIcon": { fontSize: 16, mr: 0.5 },
} as const;

function ChipField({
  label,
  value,
  options,
  freeSolo,
  disabled,
  placeholder,
  describe,
  showLabel = true,
  labelNode,
  inactive,
  onChange,
}: {
  labelNode?: React.ReactNode;
  /** Events the source has not sent yet: shown greyed and dashed. */
  inactive?: (option: string) => boolean;
  /** Optional hint after an option, e.g. "Monthly" or "One-time". */
  describe?: (option: string) => string | null | undefined;
  showLabel?: boolean;
  label: string;
  value: string[];
  options: string[];
  freeSolo?: boolean;
  disabled?: boolean;
  placeholder: string;
  onChange: (value: string[]) => void;
}) {
  const field = (
      <Autocomplete
        multiple
        size="small"
        clearIcon={<CloseRounded fontSize="small" />}
        popupIcon={<ExpandMoreRounded />}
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
        disableCloseOnSelect
        limitTags={2}
        getLimitTagsText={(more) => `+${more}`}
        onChange={(_, next) =>
          onChange([
            ...new Set(next.map((item) => item.trim()).filter(Boolean)),
          ])
        }
        renderOption={(props, option, { selected }) => {
          const { key, ...rest } = props as typeof props & { key: string };
          const hint = describe?.(option);
          return (
            <li key={key} {...rest}>
              <Checkbox size="small" checked={selected} sx={{ p: 0.5, mr: 1 }} />
              <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{option}</Box>
              {hint ? <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>{hint}</Typography> : null}
              {inactive?.(option) && <Chip size="small" variant="outlined" label="Inactive" sx={{ ml: "auto", pl: 0, flexShrink: 0, height: 18, fontSize: 10, color: "text.secondary", "& .MuiChip-label": { px: 0.75 } }} />}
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
                label={inactive?.(item) ? `${item} · inactive` : item}
                title={inactive?.(item) ? `${item}: not received from this source yet` : item}
                sx={inactive?.(item) ? { ...chipSx, bgcolor: "transparent", color: "text.secondary", border: "1px dashed", borderColor: "divider" } : chipSx}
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
              "& .MuiInputBase-root": { minHeight: 36, py: "2px !important", fontSize: 13 },
              "& .MuiAutocomplete-tag": { my: "1px" },
              // Always show the clear × and chevron, as in the design.
              "& .MuiAutocomplete-clearIndicator": { visibility: value.length ? "visible" : "hidden" },
            }}
          />
        )}
        sx={{ flex: 1, minWidth: 0 }}
        slotProps={{
          clearIndicator: { sx: { mr: 0.25, p: 0.25, color: "text.secondary" } },
          popupIndicator: { sx: { p: 0.25, color: "text.secondary" } },
          // Same look as an MUI Select menu: raised paper, dense items.
          paper: { elevation: 0, sx: { mt: 0.5, boxShadow: "none", borderRadius: 2, border: "1px solid", borderColor: "divider" } },
          listbox: { sx: { p: 0.5, maxHeight: 300, "& .MuiAutocomplete-option": { fontSize: 13, minHeight: 36, px: "8px !important", borderRadius: 1.5, fontFamily: "var(--pp-mono)" }, '& .MuiAutocomplete-option[aria-selected="true"]': { bgcolor: "rgba(124, 58, 237, 0.08)" } } },
        }}
      />
  );
  return showLabel ? <RuleRow label={labelNode ?? label}>{field}</RuleRow> : field;
}

/** Membership rules on subscription data, with suggestions from the webhook sample. */
export function MembershipEditor({
  segmentName,
  membership,
  segmentType = "purchase",
  products,
  received,
  sourceOptions,
  observedSignals = [],
  productPeriods = {},
  userTypes = [],
  suggestion,
  entrySuggestions = [],
  exitSuggestions = [],
  entrySuggestionsBySource,
  exitSuggestionsBySource,
  disabled,
  onChange,
  receivedReady,
  onPrefill,
}: {
  /** Merge a prefilled side into the latest membership (see MembershipEventField). */
  onPrefill?: (patch: Partial<Membership>) => void;
  receivedReady?: boolean;
  segmentName: string;
  membership: Membership | undefined;
  segmentType?: SegmentType;
  /** Product ids seen in the webhook sample. */
  products: string[];
  received: Record<EventSource, string[]>;
  sourceOptions: EventSource[];
  /** Each product's billing period, sent by the server or detected (weekly … yearly, one_time). */
  productPeriods?: Record<string, string | null>;
  /** Subscription events seen in the sample; listed first. */
  observedSignals?: string[];
  /** user_type values seen in the sample. */
  userTypes?: string[];
  /** Proposed from the sample; applied only when the customer clicks "Use suggestion". */
  suggestion?: (Membership & { note: string }) | null;
  entrySuggestions?: string[];
  exitSuggestions?: string[];
  entrySuggestionsBySource?: Partial<Record<EventSource, string[]>>;
  exitSuggestionsBySource?: Partial<Record<EventSource, string[]>>;
  disabled?: boolean;
  onChange: (membership: Membership | undefined) => void;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const usable =
    segmentType === "purchase" && suggestion && suggestion.products.length && suggestion.signals.length
      ? suggestion
      : null;
  // No saved rule yet: prefill from the webhook sample; it is saved when the customer publishes.
  const rule: Membership =
    (membership ? {
      ...membership,
      entrySource: membership.entrySource ?? membership.eventSource ?? "webhook",
      exitSource: membership.exitSource ?? membership.eventSource ?? "webhook",
    } : undefined) ??
    (usable
      ? {
          products: usable.products,
          signals: usable.signals,
          exitSignals: usable.exitSignals ?? [],
          userTypes: usable.userTypes,
          entrySource: "webhook" as const,
          exitSource: "webhook" as const,
        }
      : { products: [], signals: [], exitSignals: [], userTypes: [] });
  const update = (next: Membership) => onChange(next);
  const states = membershipStates(rule.signals);
  const signalOptions = [
    ...observedSignals.filter((value) => SIGNAL.has(value)),
    ...MEMBERSHIP_SIGNALS.map((item) => item.value).filter(
      (value) => !observedSignals.includes(value) && !SPELLING_ALIAS.has(value),
    ),
  ];
  return (
    <Stack gap={1.5} sx={rulesCardSx} aria-label={`${segmentName} membership rules`}>
      <ChipField
        label={de ? "Produkt" : "Product"}
        labelNode={<>{de ? "Produkt" : "Product"}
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
            sx={{ p: 0.25 }}
          >
            <InfoOutlined sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}</>}
        value={rule.products}
        options={products}
        freeSolo
        disabled={disabled}
        placeholder={
          products.length ? (de ? "Produkt-ID auswählen" : "Choose a product id") : "z. B. premium_monthly"
        }
        describe={(product) => (de ? PERIOD_LABEL_DE : PERIOD_LABEL)[productPeriods[product] ?? ""] ?? null}
        onChange={(next) => update({ ...rule, products: next })}
      />
      <MembershipEventField
        receivedReady={receivedReady}
        segmentName={segmentName}
        label={de ? "Eintrittsereignis" : "Entry event"}
        side="entry"
        source={rule.entrySource ?? rule.eventSource ?? "webhook"}
        values={rule.signals}
        received={received}
        extraOptions={signalOptions}
        sourceOptions={sourceOptions}
        suggestions={entrySuggestions}
        suggestionsBySource={entrySuggestionsBySource}
        disabled={disabled}
        onSourceChange={(entrySource) => update({ ...rule, entrySource, eventSource: undefined, signals: [] })}
        onValuesChange={(signals) => update({ ...rule, signals })}
        onPrefill={onPrefill && ((signals) => onPrefill({ ...rule, signals }))}
      />
      <MembershipEventField
        receivedReady={receivedReady}
        segmentName={segmentName}
        label={de ? "Austrittsereignis" : "Exit event"}
        side="exit"
        source={rule.exitSource ?? rule.eventSource ?? "webhook"}
        values={rule.exitSignals ?? []}
        received={received}
        extraOptions={signalOptions}
        sourceOptions={sourceOptions}
        suggestions={exitSuggestions}
        suggestionsBySource={exitSuggestionsBySource}
        disabled={disabled}
        onSourceChange={(exitSource) => update({ ...rule, exitSource, exitSignals: [] })}
        onValuesChange={(exitSignals) => update({ ...rule, exitSignals })}
        onPrefill={onPrefill && ((exitSignals) => onPrefill({ exitSignals, exitSource: rule.exitSource ?? "webhook" }))}
      />
      {segmentType === "purchase" && <ChipField
        label={de ? "Benutzertyp" : "User type"}
        labelNode={<Box component="span" sx={{ display: "flex", flexDirection: "column", whiteSpace: "nowrap" }}>{de ? "Benutzertyp" : "User type"}<Typography component="span" sx={{ fontSize: 12, fontWeight: 400, color: "text.secondary" }}>(optional)</Typography></Box>}
        value={rule.userTypes}
        options={userTypes}
        freeSolo
        disabled={disabled}
        placeholder={de ? "Beliebig" : "Any"}
        onChange={(next) => update({ ...rule, userTypes: next })}
      />}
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
      color="text.secondary"
      component="p"
      // The table header names this column on desktop; only the stacked mobile card needs it.
      sx={{ mb: 0.5, fontSize: 11, display: { lg: "none" } }}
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
          flexWrap="wrap"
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
                flex: "0 1 auto",
                minWidth: 0,
                px: 1.25,
                py: 0.6,
                borderRadius: 1.5,
                bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))",
              }}
            >
              <Typography title={value} sx={{ fontSize: 13, overflowWrap: "anywhere" }}>
                {value}
              </Typography>
            </Box>
          )}
          <IconButton
            size="small"
            color="primary"
            sx={{
              p: 0.5,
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
            sx={{ fontSize: 13, minWidth: 0, px: 0.75 }}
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
        sx={{ width: "100%", minWidth: 0, "& .MuiSelect-select": { fontSize: 13, py: "7px" } }}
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
