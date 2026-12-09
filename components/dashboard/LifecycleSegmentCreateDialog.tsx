"use client";

import {
  ArrowBackRounded,
  ArrowForwardRounded,
  CheckCircleRounded,
  CheckRounded,
  CloseRounded,
  DnsRounded,
  ExpandMoreRounded,
  LanguageRounded,
  PhoneIphoneRounded,
  WebhookRounded,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemButton,
  MenuItem,
  Pagination,
  Skeleton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from "@mui/material";
import SearchOffRounded from "@mui/icons-material/SearchOffRounded";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";
import SearchField from "./SearchField";
import type { ProjectEventCatalogEntry } from "@/types/project";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import {
  dataSyncApi,
  eventsApi,
  integrationsApi,
  lifecycleSegmentsApi,
  projectKeys,
  type SegmentRulesInput,
} from "@/lib/projects/api";
import {
  SEGMENT_PURPOSES,
  SOURCE_COPY,
  type SegmentSource,
} from "@/lib/lifecycle-purposes";
import { trackNamedWebsiteEvent } from "@/lib/analytics/events";

type EventOption = ProjectEventCatalogEntry;
const STEPS = ["Define", "Connect data", "Review"];
const WEBHOOK_PAGE = "/dashboard/integrations/webhook";

function EventChips({ names, empty }: { names: string[]; empty: string }) {
  if (!names.length)
    return (
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {empty}
      </Typography>
    );
  return (
    <Stack direction="row" gap={0.75} flexWrap="wrap">
      {names.map((name) => (
        <Chip
          key={name}
          size="small"
          label={name}
          sx={{ fontFamily: "var(--pp-mono)" }}
        />
      ))}
    </Stack>
  );
}

/** Server events picker: suggestions are events already received, plus the purpose's standard names. */
function ServerEventField({
  label,
  helper,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  helper: string;
  value: string[];
  onChange: (next: string[]) => void;
  options: string[];
  disabled?: boolean;
}) {
  return (
    <Autocomplete
      multiple
      freeSolo
      options={options}
      value={value}
      disabled={disabled}
      onChange={(_, next) =>
        onChange([...new Set(next.map((item) => item.trim()).filter(Boolean))])
      }
      renderTags={(items, getTagProps) =>
        items.map((item, index) => (
          <Chip
            {...getTagProps({ index })}
            key={item}
            size="small"
            label={item}
            sx={{ fontFamily: "var(--pp-mono)" }}
          />
        ))
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          helperText={helper}
          placeholder={value.length ? "" : "Type an event name and press Enter"}
        />
      )}
    />
  );
}

const PAGE_SIZE = 20;

/** Searchable, paged event checklist. The same picker serves app (SDK) and server events. */
function EventPicker({
  options,
  selected,
  onToggle,
  loading,
  disabled,
  allowAssigned = false,
  detailOf,
  emptyDescription,
  describe,
  blocked = [],
}: {
  options: EventOption[];
  selected: string[];
  onToggle: (name: string) => void;
  loading?: boolean;
  disabled?: boolean;
  allowAssigned?: boolean;
  detailOf?: (option: EventOption) => string;
  emptyDescription: string;
  /** Line under each event; defaults to its claim or "Tracked events". */
  describe?: (option: EventOption) => string;
  /** Events chosen on the other side (entry vs exit): can't be picked here. */
  blocked?: string[];
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const visible = options.filter((option) =>
    option.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selectedCount = options.reduce(
    (count, option) => count + Number(selected.includes(option.name)),
    0,
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const paged = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return (
    <Stack gap={2.5}>
      <SearchField
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder="Search events"
      />
      <Box
        sx={{
          border: "1px solid #e3dcef",
          borderRadius: 2,
          overflow: "hidden",
          bgcolor: "#fcfbff",
        }}
      >
        {loading ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            }}
          >
            {Array.from({ length: 8 }, (_, index) => (
              <Stack
                key={index}
                direction="row"
                gap={2}
                alignItems="center"
                sx={{ px: 2, py: 1.6, borderBottom: "1px solid #eeeaf5" }}
              >
                <Skeleton variant="rounded" width={22} height={22} />
                <Skeleton variant="text" width="68%" />
              </Stack>
            ))}
          </Box>
        ) : paged.length ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            }}
          >
            {paged.map((option) => {
              const checked = selected.includes(option.name);
              const isBlocked = blocked.includes(option.name);
              const locked = (Boolean(option.assignedSegment) && !allowAssigned) || disabled || isBlocked;
              return (
                <ListItemButton
                  key={option.name}
                  onClick={() => !locked && onToggle(option.name)}
                  disabled={locked}
                  sx={{
                    minHeight: 78,
                    py: 1.1,
                    px: 1.5,
                    borderRight: { sm: "1px solid #eeeaf5" },
                    borderBottom: "1px solid #eeeaf5",
                    bgcolor: checked ? "#f1eaff" : "transparent",
                    "&:hover": { bgcolor: checked ? "#ede3ff" : "#f8f5ff" },
                  }}
                >
                  <Checkbox
                    checked={checked}
                    disabled={locked}
                    onChange={() => onToggle(option.name)}
                    onClick={(event) => event.stopPropagation()}
                    sx={{ mr: 1 }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontSize="var(--fs-12)" fontWeight={500} noWrap>
                      {option.name}
                    </Typography>
                    <Typography
                      color="text.secondary"
                      fontSize="var(--fs-12)"
                      noWrap
                    >
                      {isBlocked
                        ? "Chosen on the other list"
                        : describe
                          ? describe(option)
                          : detailOf?.(option) ??
                            (option.assignedSegment
                              ? `Already assigned to ${option.assignedSegment.name}`
                              : "Tracked events")}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    color={option.active ? "success" : "default"}
                    label={option.active ? "Active" : "Inactive"}
                    sx={{ ...(!option.active ? { bgcolor: "#f1eef5", color: "text.secondary" } : {}) }}
                  />
                </ListItemButton>
              );
            })}
          </Box>
        ) : (
          <EmptyState
            size="compact"
            icon={<SearchOffRounded />}
            title={
              search ? "No matching events found" : "No events received yet"
            }
            description={
              search
                ? "Check the spelling or try a different search."
                : emptyDescription
            }
          />
        )}
      </Box>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        gap={1}
      >
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {selectedCount} event{selectedCount === 1 ? "" : "s"} selected ·
          Showing {paged.length} of {visible.length}
        </Typography>
        {pageCount > 1 && (
          <Pagination
            size="small"
            page={page}
            count={pageCount}
            onChange={(_event, value) => setPage(value)}
            color="primary"
            shape="rounded"
          />
        )}
      </Stack>
    </Stack>
  );
}

function RecommendedEventLists({
  entry,
  exit,
  observed,
  observedNames,
  catalog,
  sourceLabel,
  selectedEntry,
  selectedExit,
  onEntryToggle,
  onExitToggle,
  showOtherObservedInExit = false,
  disabled,
}: {
  entry: string[];
  exit: string[];
  observed: Set<string>;
  observedNames: string[];
  catalog: EventOption[];
  sourceLabel: "SDK" | "real-time webhook";
  selectedEntry: string[];
  selectedExit: string[];
  onEntryToggle: (name: string) => void;
  onExitToggle: (name: string) => void;
  showOtherObservedInExit?: boolean;
  disabled?: boolean;
}) {
  const group = (
    title: string,
    names: string[],
    selected: string[],
    toggle: (name: string) => void,
    showOtherObserved: boolean,
    allowAssigned: boolean,
  ) => {
    const otherObserved = (showOtherObserved ? [...new Set(observedNames)] : [])
      .filter((name) => !names.includes(name))
      .sort();
    const availableNames = [...new Set([...names, ...otherObserved])];
    const pickerOptions = (eventNames: string[]) => eventNames.map((name) =>
      catalog.find((option) => option.name === name) ?? {
        name,
        firstSeenAt: null,
        lastSeenAt: null,
        eventCount: 0,
        active: false,
        assignedSegment: null,
      },
    );
    const eventDetail = (option: EventOption) => observed.has(option.name)
      ? `Received from ${sourceLabel}${selected.includes(option.name) ? " · selected for this segment" : " · select to add"}`
      : observedNames.includes(option.name)
        ? `Received from ${sourceLabel} · inactive now${selected.includes(option.name) ? " · selected for this segment" : ""}`
        : selected.includes(option.name)
          ? "Selected for this segment · waiting for this event"
          : "Not received yet · optional recommendation";
    return (
      <Box>
        <Typography fontWeight={600}>{title}</Typography>
        {observedNames.length === 0 && (
          <Alert severity="info" sx={{ mt: 1 }}>
            No events have been received from this source yet. Recommendations stay inactive until selected.
          </Alert>
        )}
        {observedNames.length > 0 && observed.size === 0 && (
          <Alert severity="info" sx={{ mt: 1 }}>
            Events have been seen before, but none are currently active from this source.
          </Alert>
        )}
        {observed.size > 0 && !names.some((name) => observed.has(name)) && (
          <Alert severity="info" sx={{ mt: 1 }}>
            No recommended events are currently active from this source.{" "}
            {showOtherObserved
              ? "Received events are available in the list below."
              : "Recommendations remain optional until selected."}
          </Alert>
        )}
        {!availableNames.length ? (
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            No events are available for this list yet.
          </Typography>
        ) : (
          <Stack gap={0.5} sx={{ mt: 1 }}>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              Events from this source · recommendations and received events
            </Typography>
              <EventPicker
                options={pickerOptions(availableNames)}
                selected={selected}
                onToggle={toggle}
                disabled={disabled}
                allowAssigned={allowAssigned}
                detailOf={eventDetail}
                emptyDescription="No events are available for this list yet."
              />
          </Stack>
        )}
      </Box>
    );
  };
  return (
    <Stack gap={2.5}>
      {group(
        "Choose entry events · any selected event adds a user",
        entry,
        selectedEntry,
        onEntryToggle,
        true,
        false,
      )}
      {group(
        "Choose exit events · any selected event removes a user",
        exit,
        selectedExit,
        onExitToggle,
        showOtherObservedInExit,
        true,
      )}
      {selectedEntry.some((name) => selectedExit.includes(name)) && <Alert severity="error">The same event cannot add and remove users.</Alert>}
    </Stack>
  );
}

export default function LifecycleSegmentCreateDialog({
  open,
  onClose,
  onCreate,
  events,
  eventsLoading,
  selectedSdk,
  onSdkSelect,
  loading,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    description: string;
    rules: SegmentRulesInput;
    /** Set for a predefined segment: its entry/exit events are updated instead of creating a segment. */
    presetId?: string;
  }) => void;
  events?: ProjectEventCatalogEntry[];
  eventsLoading?: boolean;
  selectedSdk?: "web" | "mobile";
  onSdkSelect: (sdk: "web" | "mobile") => void;
  loading?: boolean;
  error?: string;
}) {
  const { active } = useActiveProject();
  const projectId = active?.id;
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [purposeKey, setPurposeKey] = useState("");
  const [kind, setKind] = useState<"predefined" | "custom">();
  const [chosenSource, setChosenSource] = useState<SegmentSource>();
  const [enter, setEnter] = useState<string[]>([]);
  const [exit, setExit] = useState<string[]>([]);
  const purpose = SEGMENT_PURPOSES.find((item) => item.key === purposeKey);
  const segmentType = purposeKey === "other" ? "custom" : "predefined";
  // The predefined segment rows, to configure the existing one instead of creating a copy.
  const segmentRows = useQuery({
    queryKey: ["projects", "lifecycle-segments", projectId],
    queryFn: () => lifecycleSegmentsApi.list(projectId!),
    enabled: Boolean(open && projectId),
  });
  const presetRow = purpose && purpose.key !== "other" ? segmentRows.data?.find((row) => row.preset === purpose.key) : undefined;
  const presetRules = presetRow?.rules as { source?: string; enter?: string[]; exit?: string[] } | undefined;
  // Linked to a webhook segment in Webhook mapping: configured there, not here.
  const presetLinked = Boolean(presetRules && presetRules.source !== "preset");
  // Preset purposes use their recommended source; only "Something else" lets the customer choose.
  const source = purpose?.source ?? chosenSource;
  const isWebhook = source === "webhook";

  const webhook = useQuery({
    queryKey: [...projectKeys.integrations(projectId ?? ""), "webhook"],
    queryFn: () => integrationsApi.get(projectId!, "webhook"),
    enabled: Boolean(open && isWebhook && projectId),
  });
  const serverEvents = useQuery({
    queryKey: ["projects", "events", "catalog", projectId, "server"],
    queryFn: () => eventsApi.listCatalog(projectId!, "server"),
    enabled: Boolean(open && isWebhook && step >= 1 && projectId),
  });
  const connection = webhook.data?.connected ? webhook.data : undefined;
  // The customer's own segments (turned on in Webhook mapping) can drive a lifecycle segment.
  const serverSegments = useQuery({
    queryKey: ["projects", projectId, "data-sync", "segments"],
    queryFn: () => dataSyncApi.segments(projectId!),
    enabled: Boolean(open && isWebhook && step >= 1 && projectId),
  });
  const followable = (serverSegments.data ?? []).filter(
    (item) => item.status === "active" && item.namespace === "webhook",
  );
  const followed =
    enter.length === 1 && enter[0]!.startsWith("segment_entered:")
      ? enter[0]!.slice("segment_entered:".length)
      : "";

  useEffect(() => {
    if (open) return;
    setStep(0);
    setName("");
    setDescription("");
    setPurposeKey("");
    setKind(undefined);
    setChosenSource(undefined);
    setEnter([]);
    setExit([]);
  }, [open]);

  const choosePurpose = (key: string) => {
    const next = SEGMENT_PURPOSES.find((item) => item.key === key);
    trackNamedWebsiteEvent("lifecycle_segment_purpose_selected", { purpose: key });
    setPurposeKey(key);
    setChosenSource(undefined);
    setName(next?.suggestedName ?? "");
    // A predefined segment starts from the events it is configured with now (active), else its defaults.
    const row = segmentRows.data?.find((item) => item.preset === key)?.rules as { source?: string; enter?: string[]; exit?: string[] } | undefined;
    const configured = row?.source === "preset" ? row : undefined;
    setEnter(configured?.enter ?? next?.server?.enter ?? []);
    setExit(configured?.exit ?? next?.server?.exit ?? []);
  };

  const eventOptions = useMemo<EventOption[]>(() => events ?? [], [events]);
  const eventListLoading = open && eventsLoading && !error;
  const toggleIn =
    (setter: (update: (current: string[]) => string[]) => void) =>
    (name: string, source: "server" | "sdk") =>
      setter((current) => {
        const next = current.includes(name)
          ? current.filter((item) => item !== name)
          : [...current, name];
        trackNamedWebsiteEvent("lifecycle_segment_event_changed", { source, state: next.includes(name) ? "enabled" : "disabled", selection_count: next.length });
        return next;
      });

  const serverEventNames = useMemo(
    () => (serverEvents.data?.events ?? []).map((item) => item.name),
    [serverEvents.data],
  );
  const received = useMemo(
    () => new Set((serverEvents.data?.events ?? []).filter((item) => item.active).map((item) => item.name)),
    [serverEvents.data],
  );
  const sdkEventNames = useMemo(() => eventOptions.map((item) => item.name), [eventOptions]);
  const sdkReceived = useMemo(
    () => new Set(eventOptions.filter((item) => item.active).map((item) => item.name)),
    [eventOptions],
  );
  const serverOptions = useMemo(
    () => [
      ...new Set([
        ...serverEventNames,
        ...(purpose?.server?.enter ?? []),
        ...(purpose?.server?.exit ?? []),
      ]),
    ],
    [serverEventNames, purpose],
  );
  const overlap = enter.filter((item) => exit.includes(item));
  const serverReady = enter.length > 0 && overlap.length === 0;

  const close = () => {
    if (!loading) {
      trackNamedWebsiteEvent("lifecycle_segment_creation_cancelled", { step_number: step + 1 });
      onClose();
    }
  };
  const canAdvance =
    step === 0
      ? Boolean(purpose && source && (purpose.key !== "other" || name.trim()))
      : isWebhook
        ? serverReady
        : Boolean(selectedSdk) && serverReady && !presetLinked;
  const subtitle = [
    "Choose how users enter this segment.",
    isWebhook
      ? "Connect your server and choose the events that move users in and out."
      : "Choose where the events come from and which ones add users.",
    "Review the segment, then create it.",
  ][step];
  const defineHelper = !purpose
    ? "Pick the moment or status this segment is about."
    : purpose.key === "other"
      ? "Name your segment, then choose where the data comes from."
      : purpose.source === "webhook"
        ? "Users enter when your server confirms this status."
        : "Users enter when this event is received.";
  const canCreate =
    Boolean(name.trim()) &&
    !loading &&
    serverReady &&
    !presetLinked;
  const create = () =>
    onCreate(
      presetRow
        ? // Predefined: configure the existing segment's entry and exit events (any source).
          { name: presetRow.name, description: "", presetId: presetRow.id, rules: { source: "preset", enter, exit } }
        : {
            name: name.trim(),
            description: description.trim(),
            rules: isWebhook
              ? { source: "server", enter, exit }
              : { source: "sdk", platform: selectedSdk ?? "mobile", enter, exit },
          },
    );

  const SOURCES: {
    key: SegmentSource;
    title: string;
    detail: string;
    Icon: typeof DnsRounded;
  }[] = [
    {
      key: "webhook",
      title: "Connect your server",
      detail: "Send subscription status and user updates to PixlPush.",
      Icon: DnsRounded,
    },
    {
      key: "sdk",
      title: "Track it in your app",
      detail: "Send this event from your app or website with the PixlPush SDK.",
      Icon: PhoneIphoneRounded,
    },
  ];

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="md">
      <DialogTitle sx={{ px: { xs: 3, md: 5 }, pt: 3.5, pb: 2 }}>
        <Typography variant="h3">Create a lifecycle segment</Typography>
        <Typography
          color="text.secondary"
          fontSize="var(--fs-13)"
          sx={{ mt: 0.7 }}
        >
          {subtitle}
        </Typography>
        <IconButton
          onClick={close}
          aria-label="Close"
          sx={{ position: "absolute", right: 18, top: 20 }}
        >
          <CloseRounded />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ px: { xs: 3, md: 5 }, py: 3.5 }}>
        <Stepper activeStep={step} alternativeLabel sx={{ mb: 3 }}>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {step === 0 ? (
          <Stack gap={2}>
            <Typography variant="h4">Segment type</Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
              {(
                [
                  ["predefined", "PixlPush predefined", "Use a ready-made lifecycle segment"],
                  ["custom", "Custom segment", "Name it and choose its events"],
                ] as const
              ).map(([key, title, detail]) => (
                <ListItemButton
                  key={key}
                  selected={kind === key}
                  disabled={loading}
                  onClick={() => {
                    if (kind === key) return;
                    setKind(key);
                    if (key === "custom") choosePurpose("other");
                    else {
                      setPurposeKey("");
                      setName("");
                      setEnter([]);
                      setExit([]);
                    }
                  }}
                  sx={{ p: 2, border: "1px solid", borderColor: kind === key ? "primary.main" : "divider", borderRadius: 2, "&.Mui-selected": { bgcolor: "#f6f1ff" } }}
                >
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={600}>{title}</Typography>
                    <Typography variant="body2" color="text.secondary">{detail}</Typography>
                  </Box>
                  {kind === key && <CheckCircleRounded color="primary" />}
                </ListItemButton>
              ))}
            </Box>
            {kind === "predefined" && (
            <Box>
              <Typography
                variant="h4"
                component="label"
                htmlFor="segment-purpose"
                sx={{ display: "block", mb: 1.25 }}
              >
                What should put a user in this segment?
              </Typography>
              <TextField
                id="segment-purpose"
                select
                fullWidth
                value={purposeKey}
                onChange={(event) => choosePurpose(event.target.value)}
                helperText={defineHelper}
                SelectProps={{
                  displayEmpty: true,
                  renderValue: (value) =>
                    SEGMENT_PURPOSES.find((item) => item.key === value)
                      ?.label ?? (
                      <Typography component="span" color="text.secondary">
                        Choose one
                      </Typography>
                    ),
                }}
              >
                {SEGMENT_PURPOSES.filter((item) => item.key !== "other").map((item) => (
                  <MenuItem key={item.key} value={item.key}>
                    {item.label}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            )}
            {purposeKey === "other" && (
              <Stack gap={1.5}>
                <TextField
                  label="Segment name"
                  placeholder="e.g. Requested a refund"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  inputProps={{ maxLength: 120 }}
                  autoFocus
                />
              </Stack>
            )}
            {purpose && (
              <>
                <Divider />
                <Typography variant="h4">
                  Where will this data come from?
                </Typography>
                <Stack gap={1.25}>
                  {SOURCES.map(({ key, title, detail, Icon }) => {
                    const selected = source === key;
                    // Only the recommended source can be picked; the other is shown dimmed for context.
                    const locked =
                      Boolean(purpose.source) && purpose.source !== key;
                    return (
                      <ListItemButton
                        key={key}
                        selected={selected}
                        onClick={() => { trackNamedWebsiteEvent("lifecycle_segment_source_selected", { source: key }); setChosenSource(key); setEnter([]); setExit([]); }}
                        disabled={locked}
                        aria-disabled={locked}
                        sx={{
                          gap: 2,
                          p: 2,
                          alignItems: "center",
                          border: "1px solid",
                          borderColor: selected ? "primary.main" : "divider",
                          borderRadius: 2,
                          "&.Mui-selected": { bgcolor: "#f6f1ff" },
                          "&.Mui-disabled": {
                            opacity: 0.45,
                            filter: "blur(0.6px) grayscale(1)",
                          },
                        }}
                      >
                        <Box
                          sx={{
                            width: 56,
                            height: 56,
                            flexShrink: 0,
                            borderRadius: 2,
                            display: "grid",
                            placeItems: "center",
                            bgcolor: "#ece3fb",
                            color: "primary.main",
                          }}
                        >
                          <Icon />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography fontWeight={600}>{title}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {detail}
                          </Typography>
                          {purpose.source === key && (
                            <Chip
                              size="small"
                              label="Recommended for this segment"
                              sx={{
                                mt: 1,
                                bgcolor: "#ece3fb",
                                color: "primary.main",
                                fontWeight: 500,
                              }}
                            />
                          )}
                        </Box>
                        {selected && <CheckCircleRounded color="primary" />}
                      </ListItemButton>
                    );
                  })}
                </Stack>
                {purpose.source && (
                  <Accordion
                    disableGutters
                    elevation={0}
                    sx={{
                      border: "1px solid",
                      borderColor: "divider",
                      borderRadius: "8px !important",
                      bgcolor: "action.hover",
                      "&::before": { display: "none" },
                    }}
                  >
                    <AccordionSummary expandIcon={<ExpandMoreRounded />}>
                      <Box>
                        <Typography fontWeight={600}>
                          Why this is recommended
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {purpose.why}
                        </Typography>
                      </Box>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Typography variant="body2">
                        {SOURCE_COPY[purpose.source].detail}
                      </Typography>
                    </AccordionDetails>
                  </Accordion>
                )}
              </>
            )}
          </Stack>
        ) : step === 1 && isWebhook ? (
          <Stack gap={2.5}>
            <Box
              sx={{
                p: 2,
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              {webhook.isLoading ? (
                <Skeleton height={40} />
              ) : connection ? (
                <Stack direction="row" gap={1.5} alignItems="center">
                  <CheckCircleRounded color="success" />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={600}>Webhook connected</Typography>
                    <Typography
                      color="text.secondary"
                      fontSize="var(--fs-12)"
                      sx={{ overflowWrap: "anywhere" }}
                    >
                      {connection.accountLabel} · PixlPush checks it every 2
                      minutes.
                    </Typography>
                  </Box>
                </Stack>
              ) : (
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  gap={1.5}
                  alignItems={{ sm: "center" }}
                >
                  <WebhookRounded color="action" />
                  <Box sx={{ flex: 1 }}>
                    <Typography fontWeight={600}>
                      Your server is not connected yet
                    </Typography>
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      You can create this segment now. Users join once your
                      server is connected and sends these events.
                    </Typography>
                  </Box>
                  <Button
                    variant="outlined"
                    href={WEBHOOK_PAGE}
                    target="_blank"
                    rel="noopener"
                    sx={{ flexShrink: 0 }}
                  >
                    Connect server
                  </Button>
                </Stack>
              )}
            </Box>

            {!purpose?.server && followable.length > 0 && (
              <TextField
                select
                size="small"
                label="Follow one of your server’s segments (optional)"
                value={followed}
                disabled={loading}
                onChange={(event) => {
                  const name = event.target.value;
                  setEnter(name ? [`segment_entered:${name}`] : []);
                  setExit(name ? [`segment_exited:${name}`] : []);
                }}
                helperText="Users join when your server puts them in this segment and leave when it takes them out. Turn segments on under Integrations → Webhook → 3.1."
                SelectProps={{ displayEmpty: true }}
                InputLabelProps={{ shrink: true }}
              >
                <MenuItem value="">
                  <Typography component="span" color="text.secondary">
                    Choose events instead
                  </Typography>
                </MenuItem>
                {followable.map((item) => (
                  <MenuItem key={item.id} value={item.displayName}>
                    {item.displayName} · {item.memberCount} users
                  </MenuItem>
                ))}
              </TextField>
            )}
            {!purpose?.server && !followed && (
              <Box>
                <Typography fontWeight={600}>
                  Entry events from your server
                </Typography>
                <Typography
                  color="text.secondary"
                  fontSize="var(--fs-12)"
                  sx={{ mb: 1.25 }}
                >
                  Any selected event adds users to this segment.
                </Typography>
                <EventPicker
                  options={serverEvents.data?.events ?? []}
                  selected={enter}
                  onToggle={(name) => toggleIn(setEnter)(name, "server")}
                  loading={serverEvents.isLoading}
                  disabled={loading}
                  detailOf={(option) => option.active ? "Received from real-time webhook" : "Received from real-time webhook · inactive"}
                  emptyDescription="Events sent by your server will appear here."
                />
                <Typography fontWeight={600} sx={{ mt: 2.5 }}>
                  Exit events from your server (optional)
                </Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 1.25 }}>
                  Any selected event removes users from this segment.
                </Typography>
                <EventPicker
                  options={serverEvents.data?.events ?? []}
                  selected={exit}
                  onToggle={(name) => toggleIn(setExit)(name, "server")}
                  loading={serverEvents.isLoading}
                  disabled={loading}
                  allowAssigned
                  detailOf={(option) => option.active ? "Received from real-time webhook" : "Received from real-time webhook · inactive"}
                  emptyDescription="Events sent by your server will appear here."
                />
                {overlap.length > 0 && (
                  <Alert severity="error" sx={{ mt: 1 }}>
                    {overlap.join(", ")} cannot both add and remove users.
                  </Alert>
                )}
              </Box>
            )}
            {!purpose?.server && followed && (
              <Stack gap={2}>
                <ServerEventField
                  label="Add users when your server sends"
                  helper="Following a server segment uses its entry event. You can edit this list."
                  value={enter}
                  onChange={setEnter}
                  options={serverOptions}
                  disabled={loading}
                />
                <ServerEventField
                  label="Remove users when your server sends"
                  helper="Any selected exit event removes users."
                  value={exit}
                  onChange={setExit}
                  options={serverOptions}
                  disabled={loading}
                />
                {overlap.length > 0 && (
                  <Alert severity="error">
                    {overlap.join(", ")} cannot both add and remove users.
                  </Alert>
                )}
              </Stack>
            )}
            {purpose?.server && (
              <>
                <RecommendedEventLists
                  entry={purpose.server.enter}
                  exit={purpose.server.exit}
                  observed={received}
                  observedNames={serverEventNames}
                  catalog={serverEvents.data?.events ?? []}
                  sourceLabel="real-time webhook"
                  selectedEntry={enter}
                  selectedExit={exit}
                  onEntryToggle={(event) => toggleIn(setEnter)(event, "server")}
                  onExitToggle={(event) => toggleIn(setExit)(event, "server")}
                  showOtherObservedInExit
                  disabled={loading}
                />
              </>
            )}
          </Stack>
        ) : step === 1 ? (
          <Stack gap={2.5}>
            <Box>
              <Typography fontWeight={600}>Where does this happen?</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                Choose the SDK that sends these events.
              </Typography>
            </Box>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 1.5,
              }}
            >
              {(
                [
                  [
                    "mobile",
                    "Mobile App",
                    "React Native or Flutter SDK events",
                    PhoneIphoneRounded,
                  ],
                  ["web", "Website", "Website SDK events", LanguageRounded],
                ] as const
              ).map(([sdk, title, subtitle, Icon]) => {
                const selected = selectedSdk === sdk;
                return (
                  <ListItemButton
                    key={sdk}
                    selected={selected}
                    onClick={() => {
                      trackNamedWebsiteEvent("lifecycle_segment_sdk_selected", { sdk });
                      onSdkSelect(sdk);
                      setEnter([]);
                      setExit([]);
                    }}
                    sx={{
                      minHeight: 88,
                      border: "1px solid",
                      borderColor: selected ? "primary.main" : "divider",
                      borderRadius: 2,
                    }}
                  >
                    <Icon
                      color={selected ? "primary" : "action"}
                      sx={{ mr: 1.5 }}
                    />
                    <Box>
                      <Typography fontWeight={600}>{title}</Typography>
                      <Typography
                        color="text.secondary"
                        fontSize="var(--fs-12)"
                      >
                        {subtitle}
                      </Typography>
                    </Box>
                    {selected && (
                      <CheckRounded color="primary" sx={{ ml: "auto" }} />
                    )}
                  </ListItemButton>
                );
              })}
            </Box>
            {selectedSdk && (
              <Stack gap={2.5}>
                {error && (
                  <Typography color="error" fontSize="var(--fs-12)">
                    {error}
                  </Typography>
                )}
                {presetLinked && (
                  <Alert severity="info">
                    This predefined segment is linked to a webhook segment in Webhook mapping. Change its events there.
                  </Alert>
                )}
                {segmentType === "predefined" && !eventOptions.length && !eventListLoading && (
                  <Alert severity="info">
                    This SDK hasn&apos;t sent any events yet. The recommended events below are optional suggestions; they start working once your app sends them.
                  </Alert>
                )}
                {purpose?.sdk ? (
                  <RecommendedEventLists
                    entry={purpose.sdk.enter}
                    exit={purpose.sdk.exit}
                    observed={sdkReceived}
                    observedNames={sdkEventNames}
                    catalog={eventOptions}
                    sourceLabel="SDK"
                    selectedEntry={enter}
                    selectedExit={exit}
                    onEntryToggle={(event) => toggleIn(setEnter)(event, "sdk")}
                    onExitToggle={(event) => toggleIn(setExit)(event, "sdk")}
                    disabled={loading || eventListLoading}
                  />
                ) : (
                  <>
                    <Box><Typography fontWeight={600}>Entry events</Typography><Typography color="text.secondary" fontSize="var(--fs-12)">Any selected event adds a user.</Typography></Box>
                    <EventPicker key={`${selectedSdk}-entry`} options={eventOptions} selected={enter} onToggle={(name) => toggleIn(setEnter)(name, "sdk")} loading={eventListLoading} disabled={loading} detailOf={(option) => option.active ? "Received from SDK" : "Received from SDK · inactive"} emptyDescription="Events sent by this SDK will appear here." />
                    <Box><Typography fontWeight={600}>Exit events</Typography><Typography color="text.secondary" fontSize="var(--fs-12)">Any selected event removes a user.</Typography></Box>
                    <EventPicker key={`${selectedSdk}-exit`} options={eventOptions} selected={exit} onToggle={(name) => toggleIn(setExit)(name, "sdk")} loading={eventListLoading} disabled={loading} allowAssigned detailOf={(option) => option.active ? "Received from SDK" : "Received from SDK · inactive"} emptyDescription="Events sent by this SDK will appear here." />
                    {overlap.length > 0 && <Alert severity="error">{overlap.join(", ")} cannot both add and remove users.</Alert>}
                  </>
                )}
              </Stack>
            )}
          </Stack>
        ) : (
          <Stack gap={2.5}>
            <TextField
              label="Segment name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Cancelled, still active"
              autoFocus
              disabled={loading}
              inputProps={{ maxLength: 120 }}
            />
            <TextField
              label="Description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What this segment represents"
              multiline
              minRows={2}
              disabled={loading}
              inputProps={{ maxLength: 500 }}
            />
            <Box
              sx={{
                p: 2,
                border: "1px solid #e3dcef",
                borderRadius: 2,
                bgcolor: "#faf8ff",
              }}
            >
              <Stack gap={1.5}>
                <Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    Source
                  </Typography>
                  <Typography fontWeight={600} fontSize="var(--fs-13)">
                    {isWebhook
                      ? `Webhook/API${connection ? ` · ${connection.accountLabel}` : " · not connected yet"}`
                      : `SDK · ${selectedSdk === "web" ? "Website" : "Mobile App"}`}
                  </Typography>
                </Box>
                <Box>
                  <Typography
                    color="text.secondary"
                    fontSize="var(--fs-12)"
                    sx={{ mb: 0.5 }}
                  >
                    {isWebhook
                      ? "Users join when your server sends"
                      : "Users join when they do any of"}
                  </Typography>
                  <EventChips
                    names={enter}
                    empty="—"
                  />
                </Box>
                {(isWebhook || purpose?.sdk) && (
                  <Box>
                    <Typography
                      color="text.secondary"
                      fontSize="var(--fs-12)"
                      sx={{ mb: 0.5 }}
                    >
                      Users leave
                    </Typography>
                    <EventChips
                      names={exit}
                      empty="Only when they join another lifecycle segment"
                    />
                  </Box>
                )}
                <Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    How it updates
                  </Typography>
                  <Typography fontSize="var(--fs-13)">
                    {isWebhook
                      ? "Automatically, each time PixlPush syncs with your server (every 2 minutes). The most recent event decides, and users already in your system are placed right away."
                      : purpose?.sdk ? "Automatically, when any selected entry event is newer than the latest selected exit event." : "Automatically, as soon as the app or website sends one of these events."}
                  </Typography>
                </Box>
              </Stack>
            </Box>
            {error && (
              <Typography color="error" fontSize="var(--fs-12)">
                {error}
              </Typography>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions
        sx={{ px: { xs: 3, md: 5 }, py: 2.5, justifyContent: "space-between" }}
      >
        <Button
          startIcon={step === 0 ? undefined : <ArrowBackRounded />}
          variant={step === 0 ? "text" : "outlined"}
          onClick={() => {
            if (step === 0) close();
            else {
              trackNamedWebsiteEvent("lifecycle_segment_step_back_clicked", { step_number: step + 1 });
              setStep(step - 1);
            }
          }}
          disabled={loading}
        >
          {step === 0 ? "Cancel" : "Back"}
        </Button>
        {step < 2 ? (
          <Button
            variant="contained"
            endIcon={<ArrowForwardRounded />}
            onClick={() => { trackNamedWebsiteEvent("lifecycle_segment_step_submitted", { step_number: step + 1 }); setStep(step + 1); }}
            disabled={!canAdvance || loading}
          >
            Continue
          </Button>
        ) : (
          <Button variant="contained" onClick={() => { trackNamedWebsiteEvent("lifecycle_segment_creation_submitted", { source: isWebhook ? "webhook" : "sdk", event_count: enter.length + exit.length }); create(); }} disabled={!canCreate}>
            {loading ? (
              <CircularProgress size={18} color="inherit" />
            ) : (
              "Create segment"
            )}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
