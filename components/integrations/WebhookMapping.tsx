"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AddRounded,
  CheckCircleRounded,
  ErrorOutlineRounded,
  EditRounded,
  ExpandMoreRounded,
  WarningAmberRounded,
  GroupsRounded,
  InsightsRounded,
  RouteRounded,
  ToggleOffRounded,
  ToggleOnRounded,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import {
  dataSyncApi,
  eventsApi,
  type MatchStatus,
  type SyncExternalSegment,
} from "@/lib/projects/api";
import { LifecyclePicker, MembershipEditor, SourceEventsEditor, enableBlocker, membershipIssues, purchaseExitSuggestions, type EventSource, type Membership, type SegmentType } from "./SegmentMembership";
import {
  SEGMENT_PURPOSES,
  entryExitChoices,
  matchPredefined,
  predefinedAssociationsToPublish,
  hasExitEvent,
} from "@/lib/lifecycle-purposes";
import EventMappingDialog from "./EventMappingDialog";
import { analyticsErrorCategory, trackWebsiteEvent } from "@/lib/analytics/events";
import {
  CampaignTable,
  HistoryNotice,
  JourneyTable,
  type Choice,
} from "./WebhookHistory";

type FieldRule = {
  source: string;
  target: string;
  enabled?: boolean;
  [key: string]: unknown;
};
type EventRule = {
  source: string;
  target: string;
  enabled?: boolean;
  liveTrigger?: boolean;
  properties?: { source: string; target: string }[];
};
type SegmentRule = {
  sourceName: string;
  namespace: string;
  key: string;
  displayName: string;
  enabled?: boolean;
  exclusive?: boolean;
  emitOnEnter?: string;
  /** The PixlPush lifecycle segment this server segment is associated with. */
  lifecycle?: string;
  /** How this external segment controls lifecycle membership. Omitted on old mappings. */
  segmentType?: SegmentType;
  /** Set: membership follows subscription data for these products instead of segment events. */
  membership?: Membership;
};
/** Only ongoing sync is switchable; imports, outbound updates and migrations are explicit actions. */
type DataCategories = {
  userAndSegments: { ongoingSync: boolean };
  activity: { ongoingSync: boolean };
  emailCampaigns: { ongoingSync: boolean };
  pushCampaigns: { ongoingSync: boolean };
  journeys: { ongoingSync: boolean };
};
type CampaignRule = {
  channel: "email" | "push";
  source: string;
  target: string | null;
};
type JourneyRule = {
  source: string;
  target: string | null;
  steps: { source: string; target: string | null }[];
};
type Config = {
  fields?: FieldRule[];
  consent?: {
    source: string;
    channel: string;
    optIn?: unknown[];
    optOut?: unknown[];
  }[];
  entitlements?: {
    products: {
      source: string;
      entitlementKey: string;
      tier?: string;
      enabled?: boolean;
    }[];
    states?: unknown[];
    events?: unknown;
  };
  events?: EventRule[];
  segments?: SegmentRule[];
  categories?: Partial<DataCategories>;
  campaigns?: CampaignRule[];
  journeys?: JourneyRule[];
  autoMap?: boolean;
  [key: string]: unknown;
};

const TARGETS = [
  ["", "Custom property"],
  ["email", "Email"],
  ["name", "Name"],
  ["preferredLanguage", "Language"],
  ["timezone", "Time zone"],
  ["country", "Country"],
  ["region", "Region"],
  ["accountStatus", "Account status"],
  ["userType", "User type"],
  ["properties.platform", "Platform"],
] as const;
const DEFAULT_CATEGORIES: DataCategories = {
  userAndSegments: { ongoingSync: true },
  activity: { ongoingSync: true },
  emailCampaigns: { ongoingSync: true },
  pushCampaigns: { ongoingSync: true },
  journeys: { ongoingSync: true },
};
const errorText = (error: unknown) =>
  (error as { message?: string })?.message ??
  "Something went wrong. Please try again.";
const sourceKey = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "segment";
/** PixlPush's built-in lifecycle segments a server segment can be associated with. */
/** Segment type · external segment · PixlPush segment · membership rules · sync switch. */
const segmentGrid = "minmax(124px, 0.7fr) minmax(190px, 0.85fr) minmax(230px, 1.2fr) minmax(0, 3fr)";
/** Table cell on desktop (lg+); plain block inside the stacked card below lg. */
const segmentCellSx = {
  minWidth: 0,
  px: { lg: 1.5 },
  py: { lg: 1.5 },
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
} as const;
const mobileCaption = { display: { lg: "none" }, mb: 0.25 } as const;
const LIFECYCLE_TARGETS = SEGMENT_PURPOSES.filter(
  (item) => item.key !== "other",
);
// First hit wins, so "uncancelled" is checked before "cancelled" and trials before subscriptions.
const LIFECYCLE_HINTS: [RegExp, string][] = [
  [/trial.*(cancel)|(cancel).*trial/, "trial_cancelled"],
  [/trial/, "trial_active"],
  [
    /un-?cancel|not.?cancel|active.?(sub|premium|vip)|^(premium|vip|paid|pro)\b(?!.*(cancel|expir))/,
    "subscription_active",
  ],
  [/cancel/, "subscription_cancelled"],
  [/expir|lapsed|churn/, "subscription_expired"],
  [/paywall/, "paywall_drop_off"],
  [/onboard|registr|sign.?up.?(start|incomplete)/, "registration_started"],
  [/pause/, "account_paused"],
  [/identif|known.?user|logged.?in/, "user_identified"],
  [/new.*user|account.?created|signed.?up|registered/, "registration_completed"],
];
/**
 * The predefined segment a server segment most likely means: first from the subscription or trial
 * events its users get (the webhook's suggested rules), then from its name. Only a suggestion: the
 * customer confirms it by choosing it.
 */
const suggestLifecycle = (name: string, signals: string[] = []) => {
  const fromEvents = LIFECYCLE_TARGETS.find((item) => item.server?.enter.some((event) => signals.includes(event)));
  if (fromEvents) return fromEvents.label;
  const key = LIFECYCLE_HINTS.find(([pattern]) =>
    pattern.test(name.toLowerCase()),
  )?.[1];
  return LIFECYCLE_TARGETS.find((item) => item.key === key)?.label;
};
/** Whether the selected PixlPush segment is one of the predefined ones (by its own name, never the external one). */
export const mappingType = (lifecycle?: string): "predefined" | "custom" | null =>
  !lifecycle ? null : LIFECYCLE_TARGETS.some((item) => item.label === lifecycle) ? "predefined" : "custom";
export const webhookSwitchSx = {
  width: 30,
  height: 18,
  p: 0,
  m: 0,
  flexShrink: 0,
  "& .MuiSwitch-switchBase": {
    p: "2px",
    transform: "translateX(0)",
    "&.Mui-checked": {
      transform: "translateX(12px)",
      color: "#fff",
    },
    "&.Mui-checked + .MuiSwitch-track": {
      opacity: 1,
      backgroundColor: "primary.main",
    },
  },
  "& .MuiSwitch-thumb": {
    width: 14,
    height: 14,
    boxShadow: "0 1px 2px rgba(30,20,41,.25)",
  },
  "& .MuiSwitch-track": {
    borderRadius: "999px",
    opacity: 1,
    backgroundColor: "#D8D2E1",
  },
} as const;
export const mappingSwitchLabelSx = {
  m: 0,
  gap: 0.75,
  alignItems: "center",
  "& .MuiSwitch-root": { m: 0, flexShrink: 0 },
  "& .MuiFormControlLabel-label": {
    fontSize: "var(--fs-13)",
    lineHeight: 1.35,
    color: "text.secondary",
  },
} as const;

/** A numbered, collapsible part of step 3 ("3.2 Segments and user association"). */
function Section({
  number,
  icon,
  title,
  detail,
  children,
}: {
  number: string;
  icon: ReactNode;
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: "10px !important",
        "&::before": { display: "none" },
        overflow: "hidden",
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreRounded />}
        sx={{
          bgcolor: "#f8f5ff",
          px: 2,
          "& .MuiAccordionSummary-content": {
            my: 1.5,
            gap: 1.5,
            alignItems: "center",
          },
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: 2,
            display: "grid",
            placeItems: "center",
            bgcolor: "#ece3fb",
            color: "primary.main",
          }}
        >
          {icon}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600}>
            {number} {title}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {detail}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 2 }}>
        <Stack gap={2}>{children}</Stack>
      </AccordionDetails>
    </Accordion>
  );
}

const STATUS_CHIP: Record<
  MatchStatus | "disabled" | "conflict",
  { label: string; color: "success" | "warning" | "default" | "error" | "info" }
> = {
  matched: { label: "Matched", color: "success" },
  suggested: { label: "Suggested", color: "info" },
  needs_mapping: { label: "Needs mapping", color: "warning" },
  disabled: { label: "Disabled", color: "default" },
  conflict: { label: "Conflict", color: "error" },
};
function StatusChip({ status }: { status: keyof typeof STATUS_CHIP }) {
  const de = useTranslation().language === "de";
  const labels = { matched: "Zugeordnet", suggested: "Vorgeschlagen", needs_mapping: "Zuordnung erforderlich", disabled: "Deaktiviert", conflict: "Konflikt" } as const;
  return (
    <Chip
      size="small"
      label={de ? labels[status] : STATUS_CHIP[status].label}
      color={STATUS_CHIP[status].color}
    />
  );
}

function existingSegmentMatch(name: string, segments: SyncExternalSegment[]) {
  const normalize = (value: string) =>
    value
      .trim()
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  const key = normalize(name);
  return segments.find(
    (segment) =>
      segment.status === "active" &&
      (normalize(segment.displayName) === key ||
        normalize(segment.key) === key),
  );
}

/** Step 3 of the Webhook page. `activity` and `journeys` add the one-off tools under 3.1 and 3.3. */
/** The webhook sample and per-source event catalog; also prefetched by the Webhook page so they load in parallel. */
export const webhookSampleQuery = (projectId: string) => ({
  queryKey: ["projects", projectId, "webhook-sample"],
  queryFn: () => dataSyncApi.serverSample(projectId),
  staleTime: 5 * 60_000,
  retry: false,
});
export const receivedEventsQuery = (projectId: string) => ({
  queryKey: ["projects", projectId, "event-catalog", "by-source"],
  queryFn: async () => {
    const [web, mobile, server] = await Promise.all((["web", "mobile", "server"] as const).map((platform) => eventsApi.listCatalog(projectId, platform)));
    const names = (list: { events: { name: string }[] }) => list.events.map((event) => event.name);
    return { web: names(web!), mobile: names(mobile!), webhook: names(server!) } as Record<EventSource, string[]>;
  },
  staleTime: 5 * 60_000,
});

export default function WebhookMapping({
  projectId,
  sourceId,
  canEdit,
  activity,
  journeys,
}: {
  projectId: string;
  sourceId: string;
  canEdit: boolean;
  activity?: ReactNode;
  journeys?: ReactNode;
}) {
  const de = useTranslation().language === "de";
  const tr = (en: string, german: string) => (de ? german : en);
  const targetLabel = (label: string) => de ? ({ "Custom property": "Benutzerdefinierte Eigenschaft", Email: "E-Mail", Name: "Name", Language: "Sprache", "Time zone": "Zeitzone", Country: "Land", Region: "Region", "Account status": "Kontostatus", "User type": "Benutzertyp", Platform: "Plattform" } as Record<string, string>)[label] ?? label : label;
  const lifecycleLabel = (label: string) => de ? ({ "Registration started": "Registrierung gestartet", "Registration completed": "Registrierung abgeschlossen", "Paywall drop-off": "Paywall-Abbruch", "Uncancelled active subscription": "Aktives, nicht gekündigtes Abonnement", "Cancelled active subscription": "Gekündigtes, noch aktives Abonnement", "Expired subscription": "Abgelaufenes Abonnement", "Uncancelled trial user": "Nicht gekündigter Testbenutzer", "Cancelled trial user": "Gekündigter Testbenutzer", "Paused account": "Pausiertes Konto", "User identified": "Identifizierter Nutzer", "Something else": "Etwas anderes" } as Record<string, string>)[label] ?? label : label;
  const client = useQueryClient();
  const mappingKey = ["projects", projectId, "data-sync", sourceId, "mappings"];
  const mappings = useQuery({
    queryKey: mappingKey,
    queryFn: () => dataSyncApi.mappings(projectId, sourceId),
  });
  const sample = useQuery(webhookSampleQuery(projectId));
  // Events received per source, for the Web SDK / App SDK / Webhook event fields.
  const receivedEvents = useQuery(receivedEventsQuery(projectId));
  const knownSegments = useQuery({
    queryKey: ["projects", projectId, "data-sync", "segments"],
    queryFn: () => dataSyncApi.segments(projectId),
  });
  const active = mappings.data?.find((item) => item.status === "active");
  const config = (active?.config ?? {}) as Config;
  const [fields, setFields] = useState<Record<string, string>>({});
  const [fieldEnabled, setFieldEnabled] = useState<Record<string, boolean>>({});
  // `confirmed`: saved, exactly matched, or chosen by the customer. Unconfirmed suggestions are not saved.
  const [events, setEvents] = useState<
    Record<string, { target: string; enabled: boolean; confirmed: boolean }>
  >({});
  const [fieldConfirmed, setFieldConfirmed] = useState<Record<string, boolean>>(
    {},
  );
  const [editing, setEditing] = useState<string>();
  const [campaignChoices, setCampaignChoices] = useState<
    Record<string, Choice>
  >({});
  const [journeyChoices, setJourneyChoices] = useState<Record<string, Choice>>(
    {},
  );
  const [stepChoices, setStepChoices] = useState<
    Record<string, Record<string, Choice>>
  >({});
  const [segments, setSegments] = useState<SegmentRule[]>([]);
  const [membershipDrafts, setMembershipDrafts] = useState<Record<string, Partial<Record<SegmentType, Membership>>>>({});
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [autoMappedSegments, setAutoMappedSegments] = useState<Set<string>>(
    new Set(),
  );
  const suppressAutoMapping = useRef(false);
  useEffect(() => setDraftVersion(null), [projectId, sourceId]);
  const [categories, setCategories] =
    useState<DataCategories>(DEFAULT_CATEGORIES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const consent = useMemo(
    () => new Set((config.consent ?? []).map((rule) => rule.source)),
    [config.consent],
  );

  // Unsaved-changes tracking: the snapshot taken right after loading is the baseline.
  const [resetToken, setResetToken] = useState(0);
  const [baseline, setBaseline] = useState<string | null>(null);
  const pendingBaseline = useRef(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const router = useRouter();
  useEffect(() => {
    const current = active?.config as Config | undefined;
    if (!current) return;
    const nextFields: Record<string, string> = {};
    const nextEnabled: Record<string, boolean> = {};
    const nextConfirmed: Record<string, boolean> = {};
    for (const name of sample.data?.fields ?? []) {
      const found = sample.data?.fieldMatches.find(
        (item) => item.source === name,
      );
      // Only a confident match is applied; a suggestion waits for the customer.
      nextFields[name] =
        found?.status === "matched" && found.target
          ? found.target
          : current.autoMap
            ? `properties.${sourceKey(name)}`
            : "";
      nextEnabled[name] = true;
      nextConfirmed[name] = found?.status === "matched";
    }
    for (const rule of current.fields ?? []) {
      nextFields[rule.source] = rule.target;
      nextEnabled[rule.source] = rule.enabled !== false;
      nextConfirmed[rule.source] = true;
    }
    const nextEvents: Record<
      string,
      { target: string; enabled: boolean; confirmed: boolean }
    > = {};
    for (const source of new Set([
      ...(sample.data?.events ?? []),
      ...(current.events ?? []).map((rule) => rule.source),
    ])) {
      const rule = current.events?.find((item) => item.source === source);
      const found = sample.data?.eventMatches.find(
        (item) => item.source === source,
      );
      nextEvents[source] = {
        target:
          rule?.target ??
          (found?.status === "matched"
            ? found.target!
            : (found?.target ?? source)),
        enabled: rule?.enabled !== false,
        confirmed: Boolean(rule) || found?.status === "matched",
      };
    }
    setFields(nextFields);
    setFieldEnabled(nextEnabled);
    setFieldConfirmed(nextConfirmed);
    setEvents(nextEvents);
    const currentSegments = current.segments ?? [];
    setSegments(currentSegments);
    // A saved side with a source but no events was emptied on purpose: keep it empty after reload.
    setClearedSides(new Set(currentSegments.flatMap((segment) => {
      const m = segment.membership;
      if (!m) return [];
      return [
        ...(m.entrySource && !m.signals.length ? [`${segment.sourceName}:enter`] : []),
        // Other rows had no exit field until Paywall drop-off / Paused account got one: an empty saved exit there
        // was never emptied by the customer, so it is prefilled (the backend also falls back to the default exits).
        ...(m.exitSource && !(m.exitSignals ?? []).length && (segment.segmentType ?? (m.products.length ? "purchase" : "other")) === "purchase" ? [`${segment.sourceName}:exit`] : []),
      ];
    })));
    setMembershipDrafts(Object.fromEntries(currentSegments.flatMap((segment) => {
      if (!segment.membership) return [];
      const type = segment.segmentType ?? (segment.membership.products.length ? "purchase" : "other");
      return [[segment.sourceName, { [type]: segment.membership }]];
    })));
    setAutoMappedSegments(
      new Set(
        suppressAutoMapping.current
          ? []
          : predefinedAssociationsToPublish(currentSegments),
      ),
    );
    suppressAutoMapping.current = false;
    setCategories({
      userAndSegments: {
        ongoingSync: current.categories?.userAndSegments?.ongoingSync ?? true,
      },
      activity: {
        ongoingSync: current.categories?.activity?.ongoingSync ?? true,
      },
      emailCampaigns: {
        ongoingSync: current.categories?.emailCampaigns?.ongoingSync ?? true,
      },
      pushCampaigns: {
        ongoingSync: current.categories?.pushCampaigns?.ongoingSync ?? true,
      },
      journeys: {
        ongoingSync: current.categories?.journeys?.ongoingSync ?? true,
      },
    });
    // Step 3.3: saved choices win; otherwise only an exact match is applied, suggestions wait.
    const nextCampaigns: Record<string, Choice> = {};
    for (const match of sample.data?.campaignMatches ?? []) {
      nextCampaigns[`${match.channel}:${match.source}`] = {
        target: match.target,
        confirmed: match.status === "matched",
      };
    }
    for (const rule of current.campaigns ?? [])
      nextCampaigns[`${rule.channel}:${rule.source}`] = {
        target: rule.target,
        confirmed: true,
      };
    const nextJourneys: Record<string, Choice> = {};
    const nextSteps: Record<string, Record<string, Choice>> = {};
    for (const match of sample.data?.journeyMatches ?? []) {
      nextJourneys[match.source] = {
        target: match.target,
        confirmed: match.status === "matched",
      };
      nextSteps[match.source] = Object.fromEntries(
        match.steps.map((step) => [
          step.source,
          { target: step.target, confirmed: step.status === "matched" },
        ]),
      );
    }
    for (const rule of current.journeys ?? []) {
      nextJourneys[rule.source] = { target: rule.target, confirmed: true };
      nextSteps[rule.source] = {
        ...nextSteps[rule.source],
        ...Object.fromEntries(
          rule.steps.map((step) => [
            step.source,
            { target: step.target, confirmed: true },
          ]),
        ),
      };
    }
    setCampaignChoices(nextCampaigns);
    setJourneyChoices(nextJourneys);
    setStepChoices(nextSteps);
    pendingBaseline.current = true;
  }, [active, sample.data, resetToken]);

  const shown = sample.data?.fields.length
    ? sample.data.fields
    : Object.keys(fields);
  const eventNames = [
    ...new Set([...(sample.data?.events ?? []), ...Object.keys(events)]),
  ].sort();
  const externalSegments =
    knownSegments.data?.filter((item) => item.sourceId === sourceId) ?? [];
  const fieldConflicts = useMemo(() => {
    const enabled = shown
      .filter((source) => fieldEnabled[source] !== false && fields[source])
      .map((source) => fields[source]!);
    return new Set(
      enabled.filter(
        (target) => enabled.indexOf(target) !== enabled.lastIndexOf(target),
      ),
    );
  }, [shown, fieldEnabled, fields]);
  const needsAttention =
    shown.filter((source) => fieldEnabled[source] !== false && !fields[source])
      .length +
    eventNames.filter(
      (source) => events[source]?.enabled && !events[source]?.confirmed,
    ).length;
  const mappingStatuses = useMemo(
    () => ({
      matched:
        shown.filter(
          (source) =>
            fieldEnabled[source] !== false &&
            Boolean(fields[source]) &&
            !fieldConflicts.has(fields[source]!),
        ).length +
        eventNames.filter(
          (source) => events[source]?.enabled && events[source]?.confirmed,
        ).length +
        segments.filter((item) => item.enabled !== false).length,
      conflicts: fieldConflicts.size,
    }),
    [shown, fieldEnabled, fields, fieldConflicts, eventNames, events, segments],
  );

  const setCategory = <
    K extends keyof DataCategories,
    F extends keyof DataCategories[K],
  >(
    category: K,
    field: F,
    value: DataCategories[K][F],
  ) => {
    setCategories((current) => ({
      ...current,
      [category]: { ...current[category], [field]: value },
    }));
  };

  // Every segment name seen in the data is listed; names without a saved rule start off.
  const seenSegments = [
    ...new Set([
      ...(sample.data?.segmentNames ?? []),
      ...externalSegments
        .filter((item) => item.namespace === "webhook")
        .map((item) => item.displayName),
    ]),
  ];
  const allSegments: SegmentRule[] = [
    ...segments,
    ...seenSegments
      .filter(
        (name) =>
          !segments.some(
            (item) => item.sourceName.toLowerCase() === name.toLowerCase(),
          ),
      )
      .sort()
      .map((name) => ({
        sourceName: name,
        namespace: "webhook",
        key:
          existingSegmentMatch(name, externalSegments)?.key ?? sourceKey(name),
        displayName: name,
        enabled: false,
        exclusive: false,
      })),
  ];

  const updateSegment = (sourceName: string, patch: Partial<SegmentRule>) =>
    (setAutoMappedSegments((current) => {
      const next = new Set(current);
      next.delete(sourceName);
      return next;
    }), setSegments((current) =>
      current.some((item) => item.sourceName === sourceName)
        ? current.map((item) =>
            item.sourceName === sourceName ? { ...item, ...patch } : item,
          )
        : [
            ...current,
            {
              ...allSegments.find((item) => item.sourceName === sourceName)!,
              ...patch,
            },
          ],
    ));

  const changeSegmentType = (segment: SegmentRule, nextType: SegmentType) => {
    const currentType = segment.segmentType ?? (segment.membership?.products.length ? "purchase" : "other");
    const currentMembership = segment.membership ?? { products: [], signals: [], exitSignals: [], userTypes: [] };
    const restored = membershipDrafts[segment.sourceName]?.[nextType];
    const suggested = nextType === "purchase" ? suggestionFor(segment.sourceName) : null;
    const defaultSource: EventSource = nextType === "other" ? otherSource : "webhook";
    const nextMembership = restored ?? (suggested
      ? {
          products: suggested.products,
          signals: suggested.signals,
          exitSignals: suggested.exitSignals ?? [],
          userTypes: [],
          entrySource: defaultSource,
          exitSource: defaultSource,
        }
      : { products: [], signals: [], exitSignals: [], userTypes: [], entrySource: defaultSource, exitSource: defaultSource });
    setMembershipDrafts((drafts) => ({
      ...drafts,
      [segment.sourceName]: {
        ...drafts[segment.sourceName],
        [currentType]: currentMembership,
      },
    }));
    updateSegment(segment.sourceName, { segmentType: nextType, membership: nextMembership });
  };

  const snapshot = JSON.stringify({
    fields,
    fieldEnabled,
    events,
    segments,
    membershipDrafts,
    categories,
    campaignChoices,
    journeyChoices,
    stepChoices,
  });
  // Until the customer edits something, the baseline follows the loaded state (sections
  // finish loading at different times), so the bar never shows without a real change.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!pendingBaseline.current && touched) return;
    pendingBaseline.current = false;
    setBaseline(snapshot);
  }, [snapshot, touched]);
  const dirty =
    autoMappedSegments.size > 0 ||
    (touched && baseline !== null && snapshot !== baseline);
  const discard = () => {
    suppressAutoMapping.current = true;
    setAutoMappedSegments(new Set());
    setClearedSides(new Set());
    setTouched(false);
    setResetToken((value) => value + 1);
  };
  // The bar is fixed to the screen bottom (a parent card clips overflow, so sticky
  // cannot work) and lined up with this section so it never covers the sidebar.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [barBox, setBarBox] = useState<{ left: number; width: number } | null>(
    null,
  );
  useEffect(() => {
    // From the sidebar's right edge to the window's right edge (no sidebar on phones).
    const sidebar = document.querySelector(
      '[aria-label="PixlPush navigation"]',
    );
    const measure = () => {
      const rect = sidebar?.getBoundingClientRect();
      const left = rect && rect.width > 0 && rect.right > 0 ? rect.right : 0;
      const width = document.documentElement.clientWidth - left;
      setBarBox((current) =>
        current && current.left === left && current.width === width
          ? current
          : { left, width },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (sidebar) observer.observe(sidebar);
    observer.observe(document.documentElement);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [mappings.isLoading]);
  // The floating bar is only needed while the Review mapping card is off-screen.
  const reviewRef = useRef<HTMLDivElement | null>(null);
  const [reviewVisible, setReviewVisible] = useState(false);
  useEffect(() => {
    const node = reviewRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setReviewVisible(Boolean(entry?.isIntersecting)),
    );
    observer.observe(node);
    return () => observer.disconnect();
  });


  // Suggestions from the webhook sample, used when a row has no saved rule (see MembershipEditor).
  const suggestionFor = (name: string) =>
    sample.data?.membershipSuggestions?.find((item) => item.segment === name) ?? null;
  const hasRuleSuggestion = (name: string) => {
    const suggestion = suggestionFor(name);
    return Boolean(suggestion?.products.length && suggestion.signals.length);
  };
  // Webhook is always a source here, so rows show it right away instead of "Select a source" while the catalog loads.
  const eventSourceOptions = receivedEvents.data
    ? (Object.keys(receivedEvents.data) as EventSource[]).filter((source) => Array.isArray(receivedEvents.data?.[source]))
    : (["webhook"] as EventSource[]);
  const eventsForSource = (source: EventSource) => [...new Set([
    ...(receivedEvents.data?.[source] ?? []),
    ...(source === "webhook" ? [...(sample.data?.events ?? []), ...(sample.data?.billingEvents ?? [])] : []),
  ])].sort();
  const eventCatalog = {
    web: eventsForSource("web"),
    mobile: eventsForSource("mobile"),
    webhook: eventsForSource("webhook"),
  };
  // The SDK this project has integrated: the one that sent events (App SDK first when both did).
  const projectSdk: EventSource | undefined = eventCatalog.mobile.length >= eventCatalog.web.length
    ? (eventCatalog.mobile.length ? "mobile" : undefined)
    : "web";
  const otherSource: EventSource = projectSdk ?? "webhook";
  const eventSuggestions = (lifecycle: string | undefined, externalName: string, source: EventSource, side: "enter" | "exit") => {
    const purpose = SEGMENT_PURPOSES.find((item) => item.label === lifecycle);
    if (source === "webhook") {
      const serverSuggestions = purpose?.server?.[side];
      if (serverSuggestions) return serverSuggestions;
      return side === "enter" ? suggestionFor(externalName)?.signals ?? [] : [];
    }
    if (!purpose?.sdk) return [];
    // SDK recommendations already distinguish mobile and web for presets where their events differ.
    const observed = eventCatalog[source];
    const recommendationSource = source === "mobile" ? "mobile" : "web";
    const choices = entryExitChoices(purpose.key, recommendationSource, undefined, observed);
    return (side === "enter" ? choices.entry : choices.exit)
      .filter((choice) => choice.state === "recommended")
      .map((choice) => choice.name);
  };
  // Rows whose segment the customer picked in this session; never re-matched.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  /**
   * The segment a row is associated with until the customer changes it:
   * 1. a predefined segment the name clearly means ("Paywall Drop Off" → Paywall drop-off), also
   *    replacing an automatic custom copy saved under the row's own name;
   * 2. otherwise, with prefilled rules, its own custom segment named like the row;
   * 3. otherwise nothing; looser matches are only suggested in the picker.
   */
  const lifecycleOf = (segment: SegmentRule) => {
    const predefined = matchPredefined(segment.sourceName);
    if (segment.lifecycle !== undefined) {
      // "": the customer cleared it, so no automatic choice.
      if (predefined && segment.lifecycle === segment.sourceName && !picked.has(segment.sourceName)) return predefined;
      return segment.lifecycle || undefined;
    }
    return predefined ?? (hasRuleSuggestion(segment.sourceName) ? segment.sourceName : undefined);
  };
  const segmentDataReady = receivedEvents.isSuccess && !sample.isLoading;
  // Rows the customer tried to turn on while rules were missing: only these show why they can't be on.
  const [triedOn, setTriedOn] = useState<Set<string>>(new Set());
  // Sides the customer emptied on purpose ("name:enter" / "name:exit"): never refilled with suggestions.
  const [clearedSides, setClearedSides] = useState<Set<string>>(new Set());
  const changeMembership = (sourceName: string, membership: Membership | undefined) => {
    // Editing rules turns a row off quietly when it becomes incomplete; the warning only follows a turn-on attempt.
    setTriedOn((current) => {
      if (!current.has(sourceName)) return current;
      const next = new Set(current);
      next.delete(sourceName);
      return next;
    });
    setClearedSides((current) => {
      const next = new Set(current);
      for (const [side, events] of [["enter", membership?.signals], ["exit", membership?.exitSignals]] as const) {
        if (events && events.length === 0) next.add(`${sourceName}:${side}`);
        else next.delete(`${sourceName}:${side}`);
      }
      return next;
    });
    updateSegment(sourceName, { membership });
  };
  /**
   * Suggested events for one side when it is empty, so every imported segment has entry and exit events.
   * Webhook: the purpose's events, else the server's own segment events (Other) or, for Purchase, the
   * events that move users out of the entry state, kept to those the webhook really sent when any match.
   */
  const sideSuggestions = (segment: SegmentRule, kind: SegmentType, source: EventSource, side: "enter" | "exit", entry: string[]): string[] => {
    const lifecycle = lifecycleOf(segment);
    if (source !== "webhook") return kind === "other" ? eventSuggestions(lifecycle, segment.sourceName, source, side) : [];
    // Only events the customer's server really sent: nothing inactive is suggested.
    const sent = (events: string[]) => events.filter((event) => eventCatalog.webhook.includes(event));
    const found = sent(eventSuggestions(lifecycle, segment.sourceName, "webhook", side));
    if (found.length) return found;
    if (kind === "other") return [`segment_${side === "enter" ? "entered" : "exited"}:${segment.sourceName}`];
    if (side === "enter") return sent(suggestionFor(segment.sourceName)?.signals ?? []);
    return sent(purchaseExitSuggestions(entry));
  };
  /**
   * The row as it is shown, checked and published: suggested rules, empty sides filled with suggestions,
   * and the Webhook source the editors show by default. One place, so the screen and the checks agree.
   */
  const withSuggestion = (segment: SegmentRule): SegmentRule => {
    const filled = suggestRule(segment);
    // Suggestions come from the webhook sample and received events: fill nothing until both loaded.
    if (!segmentDataReady) return filled;
    const m = filled.membership;
    const kind: SegmentType = filled.segmentType ?? (m?.products.length ? "purchase" : "other");
    // A default segment without own rules keeps its built-in events, unless the project's SDK has its recommended events.
    const sdkRecommends = kind === "other" && !!projectSdk && sideSuggestions(filled, kind, projectSdk, "enter", []).length > 0;
    if (!m && mappingType(filled.lifecycle) === "predefined" && !sdkRecommends) return filled;
    const base = m ?? { products: [], signals: [], exitSignals: [], userTypes: [] };
    // Other rows default to the project's SDK where it has a suggestion for that side, else Webhook.
    const sideDefault = (side: "enter" | "exit"): EventSource =>
      kind === "other" && projectSdk && sideSuggestions(filled, kind, projectSdk, side, []).length ? projectSdk : "webhook";
    const entrySource = base.entrySource ?? base.eventSource ?? sideDefault("enter");
    const exitSource = base.exitSource ?? base.eventSource ?? sideDefault("exit");
    // Webhook sides keep only events the customer's server really sent (and its own segment events).
    const sentOnly = (events: string[], source: EventSource) =>
      source === "webhook" ? events.filter((event) => event.startsWith("segment_") || eventCatalog.webhook.includes(event)) : events;
    const savedEntry = sentOnly(base.signals, entrySource);
    const savedExit = sentOnly(base.exitSignals ?? [], exitSource);
    const signals = savedEntry.length || clearedSides.has(`${segment.sourceName}:enter`) ? savedEntry : sideSuggestions(filled, kind, entrySource, "enter", []);
    // Other rows show an Exit event only for Paywall drop-off / Paused account: nothing hidden is filled in.
    const exitSignals = kind === "other" && !hasExitEvent(filled.lifecycle) ? savedExit : savedExit.length || clearedSides.has(`${segment.sourceName}:exit`) ? savedExit : sideSuggestions(filled, kind, exitSource, "exit", signals);
    if (!m && !signals.length && !exitSignals.length) return filled;
    return { ...filled, segmentType: kind, membership: { ...base, signals, exitSignals, entrySource, exitSource, eventSource: undefined } };
  };

  const suggestRule = (segment: SegmentRule): SegmentRule => {
    const suggestion = suggestionFor(segment.sourceName);
    segment = { ...segment, lifecycle: lifecycleOf(segment) };
    if (segment.enabled === false) return segment;
    if (segment.membership || !segment.lifecycle) return segment;
    // A predefined segment brings its own events; product rules are only added by hand.
    if (mappingType(segment.lifecycle) === "predefined") return segment;
    if (!suggestion?.products.length || !suggestion.signals.length) return segment;
    // A lifecycle segment shared with another row keeps following server events.
    if (allSegments.some((other) => other.sourceName !== segment.sourceName && other.enabled !== false && lifecycleOf(other) === segment.lifecycle)) return segment;
    return { ...segment, membership: { products: suggestion.products, signals: suggestion.signals, userTypes: [] } };
  };
  // Saved rows whose empty sides are filled with suggestions still need publishing (rows only seen, not saved, stay off).
  const unsaved = dirty || segmentDataReady && segments.some((segment) => {
    const filled = withSuggestion(segment).membership;
    return Boolean(filled) && (filled!.signals.length !== (segment.membership?.signals.length ?? 0) || (filled!.exitSignals?.length ?? 0) !== (segment.membership?.exitSignals?.length ?? 0));
  });
  // Leaving with unsaved changes: the browser asks on reload/close; in-app links ask here.
  useEffect(() => {
    if (!unsaved) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href");
      if (
        !href ||
        !href.startsWith("/") ||
        link?.getAttribute("target") === "_blank"
      )
        return;
      if (href.split("#")[0] === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(href);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);

  /** Why a row can't be on (it is saved off while this is set), or null. */
  const blockerOf = (segment: SegmentRule) => {
    const filled = withSuggestion({ ...segment, enabled: true });
    const type = filled.segmentType;
    return enableBlocker(filled.membership, suggestionFor(segment.sourceName), mappingType(filled.lifecycle) === "predefined", type);
  };
  // 3.2 membership rules: one rule set per lifecycle segment. Every product is processed automatically.
  const segmentProblems = allSegments
    .map(withSuggestion)
    .filter((segment) => (segment.enabled !== false && !blockerOf(segment) && (segment.segmentType !== undefined || segment.membership)) || triedOn.has(segment.sourceName))
    .flatMap((segment) => {
      const issues = membershipIssues(segment.membership, segment.segmentType);
      if (!segment.lifecycle) issues.unshift("Choose a PixlPush lifecycle segment.");
      const shared = allSegments.find(
        (other) =>
          other.sourceName !== segment.sourceName &&
          other.enabled !== false &&
          lifecycleOf(other) === segment.lifecycle,
      );
      if (shared)
        issues.push(
          `"${segment.lifecycle}" is also used by "${shared.sourceName}". Use one external segment per lifecycle segment with membership rules.`,
        );
      return issues.map((issue) => `${segment.sourceName}: ${issue}`);
    });

  const save = async () => {
    setBusy(true);
    setError("");
    setSaved(false);
    trackWebsiteEvent('data_sync_publish_started', { source: 'webhook_mapping' });
    try {
      if (fieldConflicts.size)
        throw new Error(
          `Resolve duplicate PixlPush field mappings: ${[...fieldConflicts].join(", ")}.`,
        );
      if (segmentProblems.length) throw new Error(segmentProblems[0]);
      const previous = new Map(
        (config.fields ?? []).map((rule) => [rule.source, rule]),
      );
      const chosen = shown
        .filter(
          (source) =>
            fields[source] &&
            fieldEnabled[source] !== false &&
            !consent.has(source),
        )
        .map((source) => fields[source]!);
      const keep = (source: string, target: string) =>
        shown.includes(source) || !chosen.includes(target);
      const next: Config = {
        ...config,
        fields: [
          ...(config.fields ?? []).filter(
            (rule) =>
              rule.target.startsWith("properties.") && !fields[rule.source],
          ),
          ...Object.entries(fields)
            .filter(
              ([source, target]) =>
                target && !consent.has(source) && keep(source, target),
            )
            .map(([source, target]) => ({
              ...(previous.get(source)?.target === target
                ? previous.get(source)
                : {}),
              source,
              target,
              enabled: fieldEnabled[source] !== false,
            })),
        ],
        // Unconfirmed events are left out, so they keep arriving under their own name.
        events: eventNames
          .filter((source) => events[source]?.confirmed)
          .map((source) => ({
            source,
            target: events[source]?.target.trim() || source,
            enabled: events[source]?.enabled !== false,
            liveTrigger: true,
            ...(config.events?.find((rule) => rule.source === source)
              ?.properties
              ? {
                  properties: config.events.find(
                    (rule) => rule.source === source,
                  )!.properties,
                }
              : {}),
          })),
        // A row with missing data is saved off, never half-on.
        segments: segments.map(withSuggestion).map((segment) => (segment.enabled !== false && blockerOf(segment) ? { ...segment, enabled: false } : segment)),
        categories,
        // Only confirmed 3.3 choices are saved; unconfirmed history is still stored, just not linked.
        campaigns: Object.entries(campaignChoices)
          .filter(([, choice]) => choice.confirmed)
          .map(([key, choice]) => ({
            channel: key.split(":")[0] as "email" | "push",
            source: key.slice(key.indexOf(":") + 1),
            target: choice.target,
          })),
        journeys: Object.entries(journeyChoices)
          .filter(([, choice]) => choice.confirmed)
          .map(([source, choice]) => ({
            source,
            target: choice.target,
            steps: choice.target
              ? Object.entries(stepChoices[source] ?? {})
                  .filter(([, step]) => step.confirmed)
                  .map(([step, value]) => ({
                    source: step,
                    target: value.target,
                  }))
              : [],
          })),
        ...(config.entitlements ? { entitlements: config.entitlements } : {}),
      };
      // Reuse a draft from a previous failed publish. This keeps retries on the same
      // mapping version instead of leaving a trail of unpublished versions behind.
      const existingDraftVersion =
        draftVersion ?? mappings.data?.find((item) => item.status === "draft")?.version;
      const draft = existingDraftVersion
        ? await dataSyncApi.updateMapping(projectId, sourceId, existingDraftVersion, next)
        : await dataSyncApi.createMapping(projectId, sourceId, next);
      setDraftVersion(draft.version);
      if (!draft.validation.valid)
        throw new Error(
          draft.validation.errors[0]?.message ?? "This mapping is not valid.",
        );
      await dataSyncApi.publishMapping(projectId, sourceId, draft.version);
      await client.invalidateQueries({ queryKey: mappingKey });
      setSaved(true);
      setDraftVersion(null);
      setBaseline(snapshot);
      setAutoMappedSegments(new Set());
      setTouched(false);
      trackWebsiteEvent('data_sync_publish_succeeded', { source: 'webhook_mapping' });
      return true;
    } catch (cause) {
      trackWebsiteEvent('data_sync_publish_failed', { source: 'webhook_mapping', error_category: analyticsErrorCategory(cause) });
      setError(errorText(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const fieldMatch = (name: string) =>
    sample.data?.fieldMatches.find((item) => item.source === name);
  const eventMatch = (name: string) =>
    sample.data?.eventMatches.find((item) => item.source === name);

  if (mappings.isLoading) return <Skeleton height={200} />;
  const fieldNames = shown.filter((name) => !consent.has(name)).sort();
  const products = [...(sample.data?.products ?? [])].sort();

  return (
    <Stack
      gap={2}
      ref={rootRef}
      onChangeCapture={() => setTouched(true)}
      onClickCapture={(event) => {
        // Switches, selects and buttons inside the mapping count as edits.
        if ((event.target as Element).closest("input, [role=option], button"))
          setTouched(true);
      }}
    >
      {sample.isError && (
        <Alert severity="warning">
          {tr(`Could not read a sample from your server: ${errorText(sample.error)} You can still add mappings manually.`, `Ein Beispiel konnte nicht von deinem Server gelesen werden: ${errorText(sample.error)} Du kannst Zuordnungen weiterhin manuell hinzufügen.`)}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError("")}>
          {error}
        </Alert>
      )}
      {saved && (
        <Alert severity="success" onClose={() => setSaved(false)}>
          {tr("Mapping published. It applies to new data from your server.", "Zuordnung veröffentlicht. Sie wird auf neue Daten von deinem Server angewendet.")}
        </Alert>
      )}

      <Section
        number="3.1"
        icon={<InsightsRounded fontSize="small" />}
        title={tr("User data", "Benutzerdaten")}
        detail={tr("Profile fields, plans and events from your server. New events can start journeys; older ones are stored but never send anything.", "Profilfelder, Abonnements und Ereignisse von deinem Server. Neue Ereignisse können Journeys starten; ältere werden gespeichert, lösen aber niemals einen Versand aus.")}
      >
        <FormControlLabel
          sx={mappingSwitchLabelSx}
          control={
            <Switch
              size="small"
              sx={webhookSwitchSx}
              checked={categories.activity.ongoingSync}
              disabled={!canEdit || busy}
              onChange={(_, on) => setCategory("activity", "ongoingSync", on)}
            />
          }
          label={tr("Sync profile fields, subscriptions and new events from your server", "Profilfelder, Abonnements und neue Ereignisse von deinem Server synchronisieren")}
        />
        <Typography variant="caption" color="text.secondary">
          {tr("Events used by a lifecycle segment are always kept, so those segments stay correct even when this is off.", "Ereignisse, die von einem Lifecycle-Segment verwendet werden, bleiben immer erhalten, damit diese Segmente auch bei deaktivierter Synchronisierung korrekt bleiben.")}
        </Typography>
        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          {tr("Profile fields", "Profilfelder")}
        </Typography>
        {sample.isLoading ? (
          <Skeleton height={80} />
        ) : fieldNames.length ? (
          fieldNames.map((name) => {
            const conflict = fields[name] && fieldConflicts.has(fields[name]!);
            const enabled = fieldEnabled[name] !== false;
            return (
              <Stack
                key={name}
                direction={{ xs: "column", sm: "row" }}
                gap={1}
                alignItems={{ sm: "center" }}
                sx={{ py: 0.5, borderTop: "1px solid", borderColor: "divider" }}
              >
                <Typography
                  variant="body2"
                  sx={{
                    flex: 1,
                    fontFamily: "var(--pp-mono)",
                    overflowWrap: "anywhere",
                  }}
                >
                  {name}
                  {enabled && !fieldConfirmed[name] && fieldMatch(name) && (
                    <Typography
                      component="span"
                      variant="caption"
                      color="warning.main"
                      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                    >
                      <WarningAmberRounded sx={{ fontSize: 14 }} />
                      {fieldMatch(name)!.status === "suggested" &&
                      fieldMatch(name)!.target ? (
                        <>
                      {tr("Suggested: ", "Vorgeschlagen: ")}
                          {targetLabel(TARGETS.find(
                            ([value]) => value === fieldMatch(name)!.target,
                          )?.[1] ?? fieldMatch(name)!.target ?? "")}
                          .
                          <Button
                            size="small"
                            sx={{ minWidth: 0, p: 0, ml: 0.5 }}
                            disabled={!canEdit || busy}
                            onClick={() => {
                              setFields((current) => ({
                                ...current,
                                [name]: fieldMatch(name)!.target!,
                              }));
                              setFieldConfirmed((current) => ({
                                ...current,
                                [name]: true,
                              }));
                            }}
                          >
                            {tr("Use", "Verwenden")}
                          </Button>
                        </>
                      ) : (
                        fieldMatch(name)!.reason
                      )}
                    </Typography>
                  )}
                  {fieldMatch(name)?.samples.length ? (
                    <Typography
                      component="span"
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", fontFamily: "inherit" }}
                    >
                      {de ? "z. B." : "e.g."} {fieldMatch(name)!.samples.join(", ")}
                    </Typography>
                  ) : null}
                </Typography>
                <TextField
                  select
                  size="small"
                  sx={{ minWidth: 220 }}
                  value={fields[name] ?? ""}
                  disabled={!canEdit || busy || !enabled}
                  onChange={(event) => {
                    setFields((current) => ({
                      ...current,
                      [name]: event.target.value,
                    }));
                    setFieldConfirmed((current) => ({
                      ...current,
                      [name]: true,
                    }));
                  }}
                  SelectProps={{ displayEmpty: true }}
                  inputProps={{ "aria-label": `PixlPush field for ${name}` }}
                >
                  {TARGETS.map(([value, label]) => (
                    <MenuItem key={value} value={value}>
                      {targetLabel(label)}
                    </MenuItem>
                  ))}
                  {`properties.${sourceKey(name)}` !==
                    "properties.platform" && (
                    <MenuItem value={`properties.${sourceKey(name)}`}>
                      {tr("Custom property", "Benutzerdefinierte Eigenschaft")} · {sourceKey(name)}
                    </MenuItem>
                  )}
                </TextField>
                <StatusChip
                  status={
                    !enabled
                      ? "disabled"
                      : conflict
                        ? "conflict"
                        : fieldConfirmed[name]
                          ? "matched"
                          : (fieldMatch(name)?.status ?? "needs_mapping")
                  }
                />
                <FormControlLabel
                  sx={mappingSwitchLabelSx}
                  control={
                    <Switch
                      size="small"
                      sx={webhookSwitchSx}
                      checked={enabled}
                      disabled={!canEdit || busy}
                      onChange={(_, on) =>
                        setFieldEnabled((current) => ({
                          ...current,
                          [name]: on,
                        }))
                      }
                    />
                  }
                  label={enabled ? tr("Enabled", "Aktiviert") : tr("Disabled", "Deaktiviert")}
                />
              </Stack>
            );
          })
        ) : (
          <Typography variant="body2" color="text.secondary">
            {tr("No profile fields found yet. They appear once your server sends a user object.", "Noch keine Profilfelder gefunden. Sie erscheinen, sobald dein Server ein Benutzerobjekt sendet.")}
          </Typography>
        )}
        {consent.size > 0 && (
          <Stack
            direction="row"
            gap={1}
            alignItems="center"
            flexWrap="wrap"
            sx={{ pt: 1, borderTop: "1px solid", borderColor: "divider" }}
          >
            <Typography variant="caption" color="text.secondary">
              {tr("Consent fields:", "Einwilligungsfelder:")}
            </Typography>
            {[...consent].map((name) => (
              <Chip
                key={name}
                size="small"
                label={name}
                sx={{ fontFamily: "var(--pp-mono)" }}
              />
            ))}
          </Stack>
        )}
        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          {tr("Events", "Ereignisse")}
        </Typography>
        <Stack gap={1}>
          {eventNames.map((source) => {
            const value = events[source] ?? { target: source, enabled: true };
            const match = value.target.trim() === source.trim();
            return (
              <Stack
                key={source}
                direction={{ xs: "column", md: "row" }}
                gap={1}
                alignItems={{ md: "center" }}
                sx={{ py: 1, borderTop: "1px solid", borderColor: "divider" }}
              >
                <Typography
                  variant="body2"
                  sx={{
                    flex: 1,
                    fontFamily: "var(--pp-mono)",
                    overflowWrap: "anywhere",
                  }}
                >
                  {source}
                  {value.enabled && !value.confirmed && (
                    <Typography
                      component="span"
                      variant="caption"
                      color="warning.main"
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.5,
                        fontFamily: "inherit",
                      }}
                    >
                      <WarningAmberRounded sx={{ fontSize: 14 }} />
                      {eventMatch(source)?.status === "suggested"
                        ? tr("Suggested match. Review and confirm.", "Vorgeschlagene Zuordnung. Prüfe und bestätige sie.")
                        : tr("Needs mapping. Not saved until you review it.", "Zuordnung erforderlich. Wird erst nach deiner Prüfung gespeichert.")}
                    </Typography>
                  )}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    minWidth: 200,
                    fontFamily: "var(--pp-mono)",
                    overflowWrap: "anywhere",
                    color: value.confirmed ? "text.primary" : "text.secondary",
                  }}
                >
                  → {value.target}
                </Typography>
                <StatusChip
                  status={
                    !value.enabled
                      ? "disabled"
                      : value.confirmed
                        ? "matched"
                        : (eventMatch(source)?.status ?? "needs_mapping")
                  }
                />
                <IconButton
                  size="small"
                  aria-label={`Edit mapping for ${source}`}
                  disabled={!canEdit || busy}
                  onClick={() => setEditing(source)}
                >
                  <EditRounded fontSize="small" />
                </IconButton>
                <FormControlLabel
                  sx={mappingSwitchLabelSx}
                  control={
                    <Switch
                      size="small"
                      sx={webhookSwitchSx}
                      checked={value.enabled}
                      disabled={!canEdit || busy}
                      onChange={(_, on) =>
                        setEvents((current) => ({
                          ...current,
                          [source]: { ...value, enabled: on },
                        }))
                      }
                    />
                  }
                  label={value.enabled ? tr("Enabled", "Aktiviert") : tr("Disabled", "Deaktiviert")}
                />
              </Stack>
            );
          })}
        </Stack>
        {!eventNames.length && (
          <Typography variant="body2" color="text.secondary">
            {tr("No events from your server yet. They appear here once your server sends them.", "Noch keine Ereignisse von deinem Server. Sie erscheinen hier, sobald dein Server sie sendet.")}
          </Typography>
        )}
        {activity}
      </Section>

      {editing && (
        <EventMappingDialog
          open
          projectId={projectId}
          source={editing}
          match={eventMatch(editing)}
          known={sample.data?.knownEvents ?? []}
          current={events[editing]?.target}
          canCreate={canEdit}
          onClose={() => setEditing(undefined)}
          onConfirm={(target) => {
            setEvents((current) => ({
              ...current,
              [editing]: {
                ...(current[editing] ?? { enabled: true }),
                target,
                confirmed: true,
              },
            }));
            setEditing(undefined);
            void sample.refetch();
          }}
          onLeave={() => {
            // Stored under its own name; never dropped.
            setEvents((current) => ({
              ...current,
              [editing]: {
                ...(current[editing] ?? { enabled: true }),
                target: editing,
                confirmed: false,
              },
            }));
            setEditing(undefined);
          }}
        />
      )}

      <Section
        number="3.2"
        icon={<InsightsRounded fontSize="small" />}
        title={tr("Products", "Produkte")}
        detail={tr("Products discovered from webhook data are grouped by detected billing period.", "Über Webhook-Daten erkannte Produkte werden nach dem ermittelten Abrechnungszeitraum gruppiert.")}
      >
        {!products.length ? (
          <Typography variant="body2" color="text.secondary">
            {tr("No products found yet. They will appear when your server sends a product_id in webhook events.", "Noch keine Produkte gefunden. Sie erscheinen, sobald dein Server eine product_id in Webhook-Ereignissen sendet.")}
          </Typography>
        ) : null}
        {([
          ["one_time", tr("One-time products", "Einmalige Produkte")],
          ["subscription", tr("Subscription products", "Abonnementprodukte")],
          ["unknown", tr("Other products", "Weitere Produkte")],
        ] as const).map(([group, label]) => {
          const groupProducts = products.filter((product) => {
            const period = sample.data?.productPeriods?.[product];
            return group === "one_time" ? period === "one_time" : group === "subscription" ? Boolean(period && period !== "one_time") : !period;
          }).sort();
          if (!groupProducts.length) return null;
          return (
            <Box key={group} sx={{ mt: 1.5 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{label}</Typography>
              <Stack gap={1}>
                {groupProducts.map((product) => {
                  return (
                    <Paper key={product} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" gap={1.5} alignItems="center" justifyContent="space-between">
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontFamily: "var(--pp-mono)", overflowWrap: "anywhere" }}>{product}</Typography>
                        </Box>
                        <Chip
                          size="small"
                          label={sample.data?.productPeriods?.[product] ?? tr("Period unknown", "Zeitraum unbekannt")}
                          color={group === "unknown" ? "default" : "secondary"}
                          sx={{ textTransform: "capitalize", flexShrink: 0 }}
                        />
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            </Box>
          );
        })}
      </Section>

      <Section
        number="3.3"
        icon={<GroupsRounded fontSize="small" />}
        title={tr("Segments and user association", "Segmente und Benutzerzuordnung")}
        detail={tr("Users are matched by user_id. Map the segment names your server sends to PixlPush segments.", "Benutzer werden über user_id zugeordnet. Ordne die von deinem Server gesendeten Segmentnamen den PixlPush-Segmenten zu.")}
      >
        <FormControlLabel
          sx={mappingSwitchLabelSx}
          control={
            <Switch
              size="small"
              sx={webhookSwitchSx}
              checked={categories.userAndSegments.ongoingSync}
              disabled={!canEdit || busy}
              onChange={(_, on) =>
                setCategory("userAndSegments", "ongoingSync", on)
              }
            />
          }
          label={tr("Sync users and segments from your server", "Benutzer und Segmente von deinem Server synchronisieren")}
        />
        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          {tr("Segments", "Segmente")}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {tr("Every segment your server sends is listed here, turned off. Turn one on, choose a predefined PixlPush lifecycle segment or create a custom one, and set its membership rules: the product (Purchase only) and the entry and exit events that put users in and take them out. Rules are prefilled from your webhook data; review them, then publish.", "Jedes von deinem Server gesendete Segment wird hier zunächst deaktiviert aufgelistet. Aktiviere ein Segment, wähle ein vordefiniertes PixlPush-Lifecycle-Segment oder erstelle ein eigenes und lege die Mitgliedschaftsregeln fest: das Produkt (nur bei Kauf) sowie die Eintritts- und Austrittsereignisse, durch die Benutzer aufgenommen oder entfernt werden. Die Regeln werden aus deinen Webhook-Daten vorausgefüllt. Prüfe sie und veröffentliche sie anschließend.")}
        </Typography>
        <Box sx={{ mt: 1, border: { lg: "1px solid" }, borderColor: { lg: "divider" }, borderRadius: { lg: 3 }, overflow: { lg: "hidden" } }}>
        {!segmentDataReady && (
          <Stack direction="row" gap={1.5} alignItems="center" justifyContent="center" sx={{ py: 4, color: "text.secondary" }}>
            <CircularProgress size={18} />
            <Typography sx={{ fontSize: 13 }}>{tr("Loading segments from your webhook data…", "Segmente aus deinen Webhook-Daten werden geladen…")}</Typography>
          </Stack>
        )}
        {segmentDataReady && allSegments.length > 0 && (
          <Box
            sx={{
              display: { xs: "none", lg: "grid" },
              gridTemplateColumns: segmentGrid,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.06))",
            }}
          >
            {[tr("Segment type", "Segmenttyp"), tr("External segment", "Externes Segment"), tr("PixlPush lifecycle segment", "PixlPush-Lifecycle-Segment"), tr("Membership rules", "Mitgliedschaftsregeln")].map((label) => (
              <Typography key={label || "switch"} fontWeight={700} sx={{ fontSize: 13, px: 1.5, py: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {label}
              </Typography>
            ))}
          </Box>
        )}
        {/* Other rows first, Purchase rows last; stable sort keeps the original order within each group. */}
        {segmentDataReady && [...allSegments].sort((a, b) => Number(Boolean(a.segmentType === "purchase" || (!a.segmentType && a.membership?.products.length))) - Number(Boolean(b.segmentType === "purchase" || (!b.segmentType && b.membership?.products.length)))).map((segment) => {
          const type = mappingType(lifecycleOf(segment));
          // Missing data turns the row off (saved off on publish) until the data arrives.
          const blocker = blockerOf(segment);
          const enabled = segment.enabled !== false && !blocker;
          const segmentKind = segment.segmentType ?? (segment.membership?.products.length ? "purchase" : "other");
          const suggested = suggestLifecycle(segment.sourceName, segment.membership?.signals ?? suggestionFor(segment.sourceName)?.signals ?? []);
          const sourceEventSuggestions = (side: "enter" | "exit"): Partial<Record<EventSource, string[]>> => ({
            web: segmentKind === "other" ? eventSuggestions(lifecycleOf(segment), segment.sourceName, "web", side) : [],
            mobile: segmentKind === "other" ? eventSuggestions(lifecycleOf(segment), segment.sourceName, "mobile", side) : [],
            webhook: sideSuggestions(segment, segmentKind, "webhook", side, segment.membership?.signals ?? []),
          });
          const received = eventCatalog;
          const purchaseReceived = { web: [], mobile: [], webhook: eventCatalog.webhook };
          const purchaseSources = eventSourceOptions.filter((source) => source === "webhook");
          return (
            <Box
              key={segment.sourceName}
              sx={{
                display: "grid",
                // Below lg: a stacked card (type + switch on top). lg+: one table row.
                gridTemplateColumns: { xs: "minmax(0, 1fr) auto", lg: segmentGrid },
                gap: { xs: 1.25, lg: 0 },
                alignItems: "stretch",
                p: { xs: 1.5, lg: 0 },
                mt: { xs: 1.5, lg: 0 },
                borderStyle: "solid",
                borderWidth: { xs: 1, lg: "0 0 1px 0" },
                borderColor: "divider",
                "&:last-of-type": { borderBottomWidth: { lg: 0 } },
                borderRadius: { xs: 2, lg: 0 },
                "& > *:not(:first-of-type):not(:last-child)": { gridColumn: { xs: "1 / -1", lg: "auto" } },
              }}
            >
              <Box sx={{ ...segmentCellSx, maxWidth: { xs: 220, lg: "none" } }}>
                <TextField
                  select
                  size="small"
                  value={segmentKind}
                  disabled={!canEdit || busy}
                  onChange={(event) => changeSegmentType(segment, event.target.value as SegmentType)}
                  SelectProps={{ displayEmpty: true }}
                  inputProps={{ "aria-label": `${segment.sourceName} segment type` }}
                  sx={{ width: "100%", "& .MuiSelect-select": { fontSize: 13, py: "7px" } }}
                >
                  <MenuItem value="other">{tr("Other", "Sonstige")}</MenuItem>
                  <MenuItem value="purchase">{tr("Purchase", "Kauf")}</MenuItem>
                </TextField>
              </Box>
              <Box sx={segmentCellSx}>
                <Typography variant="caption" color="text.secondary" sx={mobileCaption}>{tr("External segment", "Externes Segment")}</Typography>
                <Typography
                  fontWeight={600}
                  sx={{ fontFamily: "var(--pp-mono)", fontSize: 12, fontWeight: 600, overflowWrap: "break-word" }}
                >
                  {segment.sourceName}
                </Typography>
                {blocker && triedOn.has(segment.sourceName) && (
                  <Typography variant="caption" color="warning.main" sx={{ display: "flex", gap: 0.5, mt: 0.5 }}>
                    <WarningAmberRounded sx={{ fontSize: 14, mt: "2px" }} />
                    {`${tr("Off until this is fixed:", "Aus, bis das behoben ist:")} ${blocker}`}
                  </Typography>
                )}
              </Box>
              <Stack gap={0.75} alignItems="flex-start" sx={segmentCellSx}>
                <Box sx={{ width: "100%", minWidth: 0 }}>
                  <LifecyclePicker
                    value={lifecycleOf(segment)}
                    predefined={LIFECYCLE_TARGETS.map((item) => item.label)}
                    displayLabel={lifecycleLabel}
                    suggested={suggested}
                    defaultCustomName={segment.sourceName}
                    disabled={!canEdit || busy}
                    // Associating never turns import on; only the switch does.
                    onChange={(lifecycle) => {
                      setPicked((current) => new Set(current).add(segment.sourceName));
                      updateSegment(segment.sourceName, { lifecycle: lifecycle ?? "" });
                    }}
                  />
                </Box>
                <Chip
                  size="small"
                  label={type === "predefined" ? tr("Default", "Standard") : type === "custom" ? tr("Custom", "Eigenes") : tr("Not associated", "Nicht zugeordnet")}
                  color={type === "predefined" ? "success" : type === "custom" ? "secondary" : "default"}
                />
              </Stack>
              {segmentKind === "other" ? (
                <Box sx={segmentCellSx}>
                  <SourceEventsEditor
                    receivedReady={segmentDataReady}
                    segmentName={segment.sourceName}
                    membership={withSuggestion(segment).membership}
                    received={received}
                    sourceOptions={eventSourceOptions}
                    recommendedSource={otherSource}
                    showExit={hasExitEvent(lifecycleOf(segment))}
                    entrySuggestionsBySource={sourceEventSuggestions("enter")}
                    exitSuggestionsBySource={sourceEventSuggestions("exit")}
                    disabled={!canEdit || busy}
                    onChange={(membership) => changeMembership(segment.sourceName, membership)}
                  />
                </Box>
              ) : (
              <Box sx={segmentCellSx}>
              <MembershipEditor
                receivedReady={segmentDataReady}
                segmentName={segment.sourceName}
                membership={withSuggestion(segment).membership}
                segmentType="purchase"
                products={products}
                received={purchaseReceived}
                sourceOptions={purchaseSources}
                observedSignals={sample.data?.billingEvents ?? []}
                productPeriods={sample.data?.productPeriods ?? {}}
                suggestion={suggestionFor(segment.sourceName)}
                entrySuggestionsBySource={sourceEventSuggestions("enter")}
                exitSuggestionsBySource={sourceEventSuggestions("exit")}
                disabled={!canEdit || busy}
                onChange={(membership) => changeMembership(segment.sourceName, membership)}
              />
              </Box>
              )}
              <FormControlLabel
                // lg+: its own line under the membership rules, on the right.
                sx={{ ...mappingSwitchLabelSx, minWidth: 0, gridColumn: { xs: 2, lg: 4 }, gridRow: { xs: 1, lg: 2 }, justifySelf: "end", alignSelf: "center", px: { lg: 1.5 }, pb: { lg: 1.5 }, mt: { lg: -0.5 } }}
                control={
                  <Switch
                    size="small"
                    sx={webhookSwitchSx}
                    checked={enabled}
                    // Turning off always works; turning on needs real webhook data (see enableBlocker).
                    disabled={!canEdit || busy}
                    onChange={(_, on) => {
                      // Missing entry or exit events: stay off and say why (only after this attempt).
                      if (on && blocker) {
                        setTriedOn((current) => new Set(current).add(segment.sourceName));
                        return;
                      }
                      updateSegment(segment.sourceName, {
                        enabled: on,
                        // Turning a segment on: a row with prefilled membership rules gets its own
                        // custom segment (so "VIP Cancelled" never merges into a generic one);
                        // otherwise the matching predefined segment. Both can be changed.
                        ...(on && !segment.lifecycle
                          ? hasRuleSuggestion(segment.sourceName)
                            ? { lifecycle: segment.sourceName }
                            : suggested
                              ? { lifecycle: suggested }
                              : {}
                          : {}),
                      });
                    }}
                  />
                }
                label={enabled ? tr("Enabled", "Aktiviert") : tr("Disabled", "Deaktiviert")}
              />
            </Box>
          );
        })}
        </Box>
        {allSegments.some((segment) => segment.membership) && (
          <Alert severity="info" sx={{ mt: 1 }}>
            {tr("Membership rules match only the selected products and user types, so Premium and VIP stay separate. Products are processed automatically.", "Mitgliedschaftsregeln berücksichtigen nur die ausgewählten Produkte und Benutzertypen, sodass Premium und VIP getrennt bleiben. Produkte werden automatisch verarbeitet.")}
          </Alert>
        )}
        {segmentProblems.length > 0 && (
          <Alert severity="warning" sx={{ mt: 1 }}>
            {tr("Fix before publishing: ", "Vor der Veröffentlichung beheben: ")}{segmentProblems[0]}
            {segmentProblems.length > 1 ? ` (+${segmentProblems.length - 1} more)` : ""}
          </Alert>
        )}
        {!allSegments.length && (
          <Typography variant="body2" color="text.secondary">
            {tr("No segments found in your server data yet. They appear here, turned off, as soon as your feed sends segment_entered or segment_exited.", "In deinen Serverdaten wurden noch keine Segmente gefunden. Sie erscheinen hier deaktiviert, sobald dein Feed segment_entered oder segment_exited sendet.")}
          </Typography>
        )}
      </Section>

      <Section
        number="3.4"
        icon={<RouteRounded fontSize="small" />}
        title={tr("Journeys and campaigns data", "Daten zu Journeys und Kampagnen")}
        detail={tr("Map email campaigns, push campaigns and journeys from your previous tool, and import who received what.", "Ordne E-Mail-Kampagnen, Push-Kampagnen und Journeys aus deinem vorherigen Tool zu und importiere, wer was erhalten hat.")}
      >
        <HistoryNotice unknownChannel={sample.data?.unknownChannel ?? 0} />
        {(
          [
            [
              "emailCampaigns",
              "3.4.1 E-Mail campaigns",
              "email",
              "Sent, delivered, opened, clicked, bounced, failed, unsubscribed and complained.",
            ],
            [
              "pushCampaigns",
              "3.4.2 Push campaigns",
              "push",
              "Sent, delivered, opened and failed. PixlPush records push opens, not link clicks.",
            ],
          ] as const
        ).map(([key, label, channel, statuses]) => (
          <Box
            key={key}
            sx={{ pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              gap={1}
              justifyContent="space-between"
              alignItems={{ sm: "center" }}
            >
              <Box>
                <Typography fontWeight={600}>{tr(label, key === "emailCampaigns" ? "3.4.1 E-Mail-Kampagnen" : "3.4.2 Push-Kampagnen")}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {tr(statuses, key === "emailCampaigns" ? "Gesendet, zugestellt, geöffnet, angeklickt, abgewiesen, fehlgeschlagen, abgemeldet und als Spam gemeldet." : "Gesendet, zugestellt, geöffnet und fehlgeschlagen. PixlPush erfasst Push-Öffnungen, nicht Link-Klicks.")}
                </Typography>
              </Box>
              <FormControlLabel
                sx={mappingSwitchLabelSx}
                control={
                  <Switch
                    size="small"
                    sx={webhookSwitchSx}
                    checked={categories[key].ongoingSync}
                    disabled={!canEdit || busy}
                    onChange={(_, on) => setCategory(key, "ongoingSync", on)}
                  />
                }
                label={categories[key].ongoingSync ? tr("Import", "Importieren") : tr("Skip", "Überspringen")}
              />
            </Stack>
            {categories[key].ongoingSync && (
              <Box sx={{ mt: 1 }}>
                <CampaignTable
                  channel={channel}
                  matches={sample.data?.campaignMatches ?? []}
                  targets={sample.data?.targets[channel] ?? []}
                  choices={Object.fromEntries(
                    Object.entries(campaignChoices)
                      .filter(([itemKey]) => itemKey.startsWith(`${channel}:`))
                      .map(([itemKey, value]) => [
                        itemKey.slice(channel.length + 1),
                        value,
                      ]),
                  )}
                  disabled={!canEdit || busy}
                  onChange={(source, target) =>
                    setCampaignChoices((current) => ({
                      ...current,
                      [`${channel}:${source}`]: { target, confirmed: true },
                    }))
                  }
                />
              </Box>
            )}
          </Box>
        ))}
        <Box sx={{ pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            gap={1}
            justifyContent="space-between"
            alignItems={{ sm: "center" }}
          >
            <Box>
              <Typography fontWeight={600}>3.4.3 Journeys</Typography>
              <Typography variant="caption" color="text.secondary">
                {tr("Which step each user reached. History only: nobody is added to or moved through a PixlPush journey.", "Welchen Schritt jeder Benutzer erreicht hat. Nur Verlauf: Niemand wird einer PixlPush-Journey hinzugefügt oder durch sie bewegt.")}
              </Typography>
            </Box>
            <FormControlLabel
              sx={mappingSwitchLabelSx}
              control={
                <Switch
                  size="small"
                  sx={webhookSwitchSx}
                  checked={categories.journeys.ongoingSync}
                  disabled={!canEdit || busy}
                  onChange={(_, on) =>
                    setCategory("journeys", "ongoingSync", on)
                  }
                />
              }
              label={categories.journeys.ongoingSync ? tr("Import", "Importieren") : tr("Skip", "Überspringen")}
            />
          </Stack>
          {categories.journeys.ongoingSync && (
            <Box sx={{ mt: 1 }}>
              <JourneyTable
                matches={sample.data?.journeyMatches ?? []}
                targets={sample.data?.targets.journeys ?? []}
                choices={journeyChoices}
                stepChoices={stepChoices}
                disabled={!canEdit || busy}
                onJourney={(source, target) => {
                  setJourneyChoices((current) => ({
                    ...current,
                    [source]: { target, confirmed: true },
                  }));
                  // A different journey has different steps; start them over.
                  setStepChoices((current) => ({ ...current, [source]: {} }));
                }}
                onStep={(journey, step, target) =>
                  setStepChoices((current) => ({
                    ...current,
                    [journey]: {
                      ...current[journey],
                      [step]: { target, confirmed: true },
                    },
                  }))
                }
              />
            </Box>
          )}
          {journeys && (
            <Box sx={{ mt: 2 }}>
              <Typography fontWeight={600}>
                {tr("Move users who are mid-journey (optional)", "Benutzer in laufenden Journeys verschieben (optional)")}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                component="p"
                sx={{ mb: 1 }}
              >
                {tr("A separate, staged step for switching running journeys to PixlPush. Participants stay paused until you review and switch over.", "Ein separater, vorbereiteter Schritt zum Wechsel laufender Journeys zu PixlPush. Teilnehmer bleiben pausiert, bis du den Wechsel geprüft und bestätigt hast.")}
              </Typography>
              {journeys}
            </Box>
          )}
        </Box>
      </Section>

      <Card className="saas-card" ref={reviewRef}>
        <Stack gap={1.5}>
          <Typography variant="h4">{tr("Review mapping", "Zuordnung prüfen")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {tr("Sample: ", "Beispiel: ")}{sample.data?.fields.length ?? 0} {tr("profile fields", "Profilfelder")} ·{" "}
            {sample.data?.events.length ?? 0} {tr("event names", "Ereignisnamen")} ·{" "}
            {sample.data?.products.length ?? 0} {tr("products", "Produkte")}. {tr("Disabled rows will not be synced. Unmapped optional values can remain custom properties.", "Deaktivierte Zeilen werden nicht synchronisiert. Nicht zugeordnete optionale Werte können als benutzerdefinierte Eigenschaften erhalten bleiben.")}
          </Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Chip
              icon={<CheckCircleRounded />}
              color="success"
                label={`${mappingStatuses.matched} ${tr("matched", "zugeordnet")}`}
            />
            {needsAttention > 0 && (
              <Chip
                icon={<ErrorOutlineRounded />}
                color="warning"
                label={`${needsAttention} ${tr("need mapping", "benötigen Zuordnung")}`}
              />
            )}
            {mappingStatuses.conflicts > 0 && (
              <Chip
                color="error"
                label={`${mappingStatuses.conflicts} ${tr("conflicts", "Konflikte")}`}
              />
            )}
            {eventNames.filter((source) => events[source]?.enabled === false)
              .length > 0 && (
              <Chip
                icon={<ToggleOffRounded />}
                label={`${eventNames.filter((source) => events[source]?.enabled === false).length} ${tr("event types disabled", "Ereignistypen deaktiviert")}`}
              />
            )}
            {eventNames.some((source) => events[source]?.enabled) && (
              <Chip
                icon={<ToggleOnRounded />}
                label={tr("Ongoing events can start configured journeys", "Laufende Ereignisse können konfigurierte Journeys starten")}
              />
            )}
          </Stack>
          {canEdit && (
            <Button
              variant="contained"
              sx={{ alignSelf: { xs: "stretch", sm: "flex-start" } }}
              disabled={
                busy || !active || mappingStatuses.conflicts > 0 || !unsaved
              }
              onClick={() => void save()}
              startIcon={
                busy ? (
                  <CircularProgress size={16} color="inherit" />
                ) : undefined
              }
            >
              {busy
                ? tr("Publishing…", "Veröffentlichen…")
                : unsaved
                  ? tr("Save and publish", "Speichern und veröffentlichen")
                  : tr("No changes to publish", "Keine Änderungen zu veröffentlichen")}
            </Button>
          )}
        </Stack>
      </Card>

      {canEdit && unsaved && !reviewVisible && (
        <Paper
          elevation={0}
          square
          role="region"
          aria-label={tr("Unsaved mapping changes", "Nicht gespeicherte Zuordnungsänderungen")}
          sx={{
            position: "fixed",
            bottom: 0,
            left: barBox ? barBox.left : 0,
            width: barBox ? barBox.width : "100%",
            zIndex: (theme) => theme.zIndex.appBar,
            px: { xs: 2, sm: 3, md: 4 },
            py: { xs: 1.5, sm: 1.75 },
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "background.paper",
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "stretch", sm: "center" },
            gap: 1.5,
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600}>
              {tr("You have unsaved changes", "Du hast ungespeicherte Änderungen")}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {tr("Save and publish to apply them to data from your server.", "Speichere und veröffentliche, um sie auf die Daten deines Servers anzuwenden.")}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} justifyContent="flex-end">
            <Button onClick={discard} disabled={busy}>
              {tr("Discard", "Verwerfen")}
            </Button>
            <Button
              variant="contained"
              onClick={() => void save()}
              disabled={busy || !active || mappingStatuses.conflicts > 0}
              startIcon={
                busy ? (
                  <CircularProgress size={16} color="inherit" />
                ) : undefined
              }
            >
              {busy ? tr("Publishing…", "Veröffentlichen…") : tr("Save and publish", "Speichern und veröffentlichen")}
            </Button>
          </Stack>
        </Paper>
      )}

      <Dialog
        open={leaveTo !== null}
        onClose={() => !busy && setLeaveTo(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{tr("Save your mapping changes?", "Zuordnungsänderungen speichern?")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {tr("You changed the Webhook mapping but did not publish it. Save and publish now, or discard the changes and leave.", "Du hast die Webhook-Zuordnung geändert, aber noch nicht veröffentlicht. Jetzt speichern und veröffentlichen oder Änderungen verwerfen und verlassen.")}
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setLeaveTo(null)} disabled={busy}>
            {tr("Keep editing", "Weiter bearbeiten")}
          </Button>
          <Button
            color="error"
            disabled={busy}
            onClick={() => {
              const href = leaveTo!;
              setTouched(false);
              setLeaveTo(null);
              router.push(href);
            }}
          >
            {tr("Discard changes", "Änderungen verwerfen")}
          </Button>
          <Button
            variant="contained"
            disabled={busy || !active || mappingStatuses.conflicts > 0}
            startIcon={
              busy ? <CircularProgress size={16} color="inherit" /> : undefined
            }
            onClick={async () => {
              const href = leaveTo!;
              if (await save()) {
                setLeaveTo(null);
                router.push(href);
              }
            }}
          >
            {busy ? tr("Publishing…", "Veröffentlichen…") : tr("Save and publish", "Speichern und veröffentlichen")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
