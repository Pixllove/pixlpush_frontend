"use client";

import {
  ArrowBackRounded,
  ArrowForwardRounded,
  CheckCircleRounded,
  CheckRounded,
  CloseRounded,
  ExpandMoreRounded,
  InfoOutlined,
  PersonAddAltOutlined,
  PersonRemoveOutlined,
  PhoneIphoneRounded,
} from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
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
  Skeleton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from "@mui/material";
import RadioButtonUncheckedRounded from "@mui/icons-material/RadioButtonUncheckedRounded";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { ProjectEventCatalogEntry } from "@/types/project";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import {
  eventsApi,
  integrationsApi,
  lifecycleSegmentsApi,
  projectKeys,
  type SegmentRulesInput,
} from "@/lib/projects/api";
import {
  SEGMENT_PURPOSES,
  type SegmentSource,
} from "@/lib/lifecycle-purposes";
import { trackNamedWebsiteEvent } from "@/lib/analytics/events";

type EventOption = ProjectEventCatalogEntry;
const STEPS = ["Define", "Connect data", "Review"];

/** One look for every option card in the dialog: white, purple on hover, tinted when picked. */
const optionCardSx = (selected: boolean) => ({
  gap: 2,
  p: 2,
  alignItems: "center",
  border: "1px solid",
  borderColor: selected ? "primary.main" : "divider",
  borderRadius: 2,
  bgcolor: "background.paper",
  transition: "border-color .15s, background-color .15s",
  "&:hover, &.Mui-focusVisible": { borderColor: "primary.main", bgcolor: "#faf7ff" },
  "&.Mui-selected, &.Mui-selected:hover": { bgcolor: "#f6f1ff" },
});
const CUSTOM_CHOICE = "__custom__";
const OptionMark = ({ selected }: { selected: boolean }) =>
  selected ? <CheckCircleRounded color="primary" /> : <RadioButtonUncheckedRounded sx={{ color: "divider" }} />;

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

type RuleSource = "webhook" | "mobile" | "web";
const RULE_SOURCES: [RuleSource, string][] = [["webhook", "Webhook"], ["mobile", "App SDK"], ["web", "Web SDK"]];

function RecommendedTag() {
  return <Chip size="small" label="Recommended" sx={{ height: 20, fontSize: 11, fontWeight: 500, bgcolor: "rgba(124, 58, 237, 0.12)", color: "primary.main", "& .MuiChip-label": { px: 0.75 } }} />;
}

/** Entry/exit rule: icon and copy · data source · events with suggestions (stacks on narrow screens). */
function RuleRow({
  side, alone, source, sources, onSourceChange, value, onChange, options, suggestions, disabled,
}: {
  side: "entry" | "exit";
  /** No exit side shown: the entry row is just "Event". */
  alone?: boolean;
  source: RuleSource | undefined;
  /** Sources this segment may use; the rest are shown disabled. */
  sources: RuleSource[];
  onSourceChange: (source: RuleSource) => void;
  value: string[];
  onChange: (next: string[]) => void;
  options: string[];
  suggestions: string[];
  disabled?: boolean;
}) {
  const Icon = side === "entry" ? PersonAddAltOutlined : PersonRemoveOutlined;
  const caption = (text: string) => <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>{text}</Typography>;
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "minmax(180px, 0.9fr) minmax(170px, 0.9fr) minmax(0, 1.4fr)" }, alignItems: "start" }}>
      <Stack direction="row" gap={1.5} sx={{ minWidth: 0, borderRight: { md: "1px solid" }, borderColor: { md: "divider" }, pr: { md: 2 }, alignSelf: "stretch" }}>
        <Box sx={{ width: 44, height: 44, flexShrink: 0, borderRadius: 2, display: "grid", placeItems: "center", bgcolor: "#ece3fb", color: "primary.main" }}><Icon /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600}>{side === "entry" ? (alone ? "Event" : "Entry event") : "Exit event"}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {side === "entry" ? "Events that add users to the segment." : "Events that remove users from the segment."}
          </Typography>
        </Box>
      </Stack>
      <Box sx={{ minWidth: 0 }}>
        {caption("Data source")}
        <TextField
          select
          size="small"
          fullWidth
          value={source ?? ""}
          disabled={disabled}
          onChange={(event) => onSourceChange(event.target.value as RuleSource)}
          inputProps={{ "aria-label": `${side} data source` }}
          SelectProps={{
            displayEmpty: true,
            renderValue: (selected) => selected
              ? <Stack direction="row" gap={0.75} alignItems="center">{RULE_SOURCES.find(([key]) => key === selected)?.[1]}{selected === "webhook" && <RecommendedTag />}</Stack>
              : <Typography component="span" color="text.secondary">Select a source</Typography>,
          }}
        >
          {RULE_SOURCES.map(([key, label]) => (
            <MenuItem key={key} value={key} disabled={!sources.includes(key)} sx={{ gap: 0.75, "&.Mui-selected": { bgcolor: "#f1eaff" } }}>
              {source === key ? <CheckRounded fontSize="small" color="primary" /> : <Box sx={{ width: 20 }} />}
              {label}
              {key === "webhook" && <RecommendedTag />}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        {caption("Event")}
        <Autocomplete
          multiple
          freeSolo
          size="small"
          options={[...new Set([...suggestions, ...options])]}
          value={value}
          disabled={disabled || !source}
          filterSelectedOptions
          popupIcon={<ExpandMoreRounded />}
          onChange={(_, next) => onChange([...new Set(next.map((item) => item.trim()).filter(Boolean))])}
          renderTags={(items, getTagProps) => items.map((item, index) => {
            const { key, ...props } = getTagProps({ index });
            return <Chip key={key} size="small" label={item} sx={{ fontFamily: "var(--pp-mono)", bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))" }} {...props} />;
          })}
          renderInput={(params) => (
            <TextField {...params} placeholder={value.length ? undefined : source ? "Choose events" : "Choose a data source first"} inputProps={{ ...params.inputProps, "aria-label": `${side} events` }} />
          )}
        />
        {source && suggestions.some((name) => !value.includes(name)) && (
          <Box sx={{ mt: 1 }}>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 0.5 }}>Suggested events:</Typography>
            <Stack direction="row" gap={0.75} flexWrap="wrap">
              {suggestions.filter((name) => !value.includes(name)).map((name, index) => (
                <Chip
                  key={name}
                  size="small"
                  variant={index === 0 ? "filled" : "outlined"}
                  clickable={!disabled}
                  onClick={disabled ? undefined : () => onChange([...value, name])}
                  label={index === 0 ? <Stack direction="row" gap={0.5} alignItems="center" component="span">{name}<RecommendedTag /></Stack> : name}
                  sx={{ fontWeight: index === 0 ? 600 : 400, ...(index === 0 ? { bgcolor: "#f1eaff" } : {}) }}
                />
              ))}
            </Stack>
          </Box>
        )}
      </Box>
    </Box>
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
  /** Custom segments only: Purchase rules come from the server webhook; Other may use any source. */
  const [customType, setCustomType] = useState<"purchase" | "other">();
  const [chosenSource, setChosenSource] = useState<SegmentSource>();
  const [enter, setEnter] = useState<string[]>([]);
  const [exitDraft, setExit] = useState<string[]>([]);
  const purpose = SEGMENT_PURPOSES.find((item) => item.key === purposeKey);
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

  useEffect(() => {
    if (open) return;
    setStep(0);
    setName("");
    setDescription("");
    setPurposeKey("");
    setKind(undefined);
    setCustomType(undefined);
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
  const sdkEventNames = useMemo(() => eventOptions.map((item) => item.name), [eventOptions]);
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
  // Only Purchase segments (custom Purchase, or the subscription and trial defaults) show an exit event.
  // A hidden default keeps its configured exit events; a custom Other segment saves none.
  const exitShown = customType === "purchase" || /^(subscription|trial)_/.test(purpose?.key ?? "");
  const exit = exitShown || purpose ? exitDraft : [];
  // Membership rules card: one data source for the whole segment (saved as server or SDK rules).
  const ruleSource: RuleSource | undefined = isWebhook ? "webhook" : source === "sdk" ? selectedSdk : undefined;
  const ruleSources: RuleSource[] =
    purpose?.source === "webhook" || customType === "purchase"
      ? ["webhook"]
      : purpose?.source === "sdk"
        ? ["mobile", "web"]
        : ["webhook", "mobile", "web"];
  const changeRuleSource = (next: RuleSource) => {
    if (next === ruleSource) return;
    trackNamedWebsiteEvent("lifecycle_segment_source_selected", { source: next === "webhook" ? "webhook" : "sdk" });
    if (next === "webhook") setChosenSource("webhook");
    else {
      setChosenSource("sdk");
      onSdkSelect(next);
    }
    setEnter([]);
    setExit([]);
  };
  const ruleEventNames = isWebhook ? serverOptions : sdkEventNames;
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
      ? Boolean(purpose && source && (purpose.key !== "other" || (name.trim() && customType)))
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
            <Box>
              <Typography variant="h4" component="label" htmlFor="segment-choice" sx={{ display: "block", mb: 1.25 }}>
                Choose segment
              </Typography>
              <TextField
                id="segment-choice"
                select
                fullWidth
                disabled={loading}
                value={kind === "custom" ? CUSTOM_CHOICE : purposeKey}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === CUSTOM_CHOICE) {
                    if (kind === "custom") return;
                    setKind("custom");
                    setCustomType(undefined);
                    choosePurpose("other");
                    return;
                  }
                  setKind("predefined");
                  setCustomType(undefined);
                  choosePurpose(value);
                }}
                helperText={kind === "predefined" ? defineHelper : undefined}
                SelectProps={{
                  displayEmpty: true,
                  MenuProps: { PaperProps: { sx: { mt: 0.5, borderRadius: 2 } } },
                  renderValue: (value) =>
                    value === CUSTOM_CHOICE
                      ? "Custom segment"
                      : SEGMENT_PURPOSES.find((item) => item.key === value)?.label ?? (
                          <Typography component="span" color="text.secondary">Select a segment</Typography>
                        ),
                }}
              >
                {SEGMENT_PURPOSES.filter((item) => item.key !== "other")
                  // Already in the project's list (switched on): pick it there, not here. A default mapped in the
                  // Webhook mapping comes back with preset null, so its name identifies it too.
                  .map((item) => ({ item, added: segmentRows.data?.some((row) => (row.preset === item.key || row.name === item.label) && row.enabled !== false) ?? false }))
                  // Added ones first, then the rest; each group keeps its usual order.
                  .sort((a, b) => Number(b.added) - Number(a.added))
                  .map(({ item, added }) => {
                  return (
                    <MenuItem key={item.key} value={item.key} disabled={added} sx={{ gap: 1 }}>
                      {item.label}
                      <Chip size="small" variant="outlined" label={added ? "Added" : "Default"} sx={{ height: 20, fontSize: 11, color: "text.secondary", "& .MuiChip-label": { px: 0.75 } }} />
                    </MenuItem>
                  );
                })}
                <Divider />
                <MenuItem value={CUSTOM_CHOICE} sx={{ color: "primary.main", fontWeight: 500, bgcolor: "#faf7ff" }}>
                  + Create custom segment
                </MenuItem>
              </TextField>
            </Box>
            {kind === "custom" && (
              <Stack gap={2} sx={{ p: 2, borderRadius: 2, bgcolor: "#faf8ff", border: "1px solid", borderColor: "divider" }}>
                <TextField
                  label="Segment name"
                  placeholder="e.g. Requested a refund"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  inputProps={{ maxLength: 120 }}
                  autoFocus
                  sx={{ bgcolor: "background.paper" }}
                />
                <Box>
                  <Typography variant="h4" sx={{ mb: 1.25 }}>Custom segment type</Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
                    {(
                      [
                        ["purchase", "Purchase", "Define product and user type rules"],
                        ["other", "Other", "Define entry event rules"],
                      ] as const
                    ).map(([key, title, detail]) => (
                      <ListItemButton
                        key={key}
                        selected={customType === key}
                        disabled={loading}
                        onClick={() => {
                          if (customType === key) return;
                          setCustomType(key);
                          // Custom segments read from the server webhook (the recommended source).
                          setChosenSource("webhook");
                          setEnter([]);
                          setExit([]);
                        }}
                        sx={optionCardSx(customType === key)}
                      >
                        <OptionMark selected={customType === key} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography fontWeight={600}>{title}</Typography>
                          <Typography variant="body2" color="text.secondary">{detail}</Typography>
                        </Box>
                      </ListItemButton>
                    ))}
                  </Box>
                </Box>
              </Stack>
            )}
          </Stack>
        ) : step === 1 ? (
          <Stack gap={2.5}>
            {(

              <Box sx={{ p: { xs: 2, md: 2.5 }, border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
                <Typography variant="h4" sx={{ mb: 2 }}>Membership rules</Typography>
                <Stack gap={2.5} divider={<Divider flexItem />}>
                  {(exitShown ? (["entry", "exit"] as const) : (["entry"] as const)).map((side) => (
                    <RuleRow
                      key={side}
                      alone={!exitShown}
                      side={side}
                      source={ruleSource}
                      sources={ruleSources}
                      onSourceChange={changeRuleSource}
                      value={side === "entry" ? enter : exit}
                      onChange={(next) => {
                        trackNamedWebsiteEvent("lifecycle_segment_event_changed", { source: isWebhook ? "server" : "sdk", state: "enabled", selection_count: next.length });
                        (side === "entry" ? setEnter : setExit)(next);
                      }}
                      options={ruleEventNames}
                      suggestions={(isWebhook ? purpose?.server : purpose?.sdk)?.[side === "entry" ? "enter" : "exit"] ?? []}
                      disabled={loading || presetLinked || (!isWebhook && eventListLoading)}
                    />
                  ))}
                </Stack>
                <Stack direction="row" gap={1} alignItems="center" sx={{ mt: 2.5, px: 1.5, py: 1, borderRadius: 1.5, bgcolor: "#f6f1ff" }}>
                  <InfoOutlined sx={{ fontSize: 18, color: "primary.main" }} />
                  <Typography fontSize="var(--fs-12)">{exitShown ? "Entry events add users to the segment, and exit events remove users from it." : "Events add users to the segment."}</Typography>
                </Stack>
              </Box>
            )}
            {!isWebhook && error && <Typography color="error" fontSize="var(--fs-12)">{error}</Typography>}
            {presetLinked && (
              <Alert severity="info">
                This default segment is linked to a webhook segment in Webhook mapping. Change its events there.
              </Alert>
            )}
            {overlap.length > 0 && (
              <Alert severity="error">{overlap.join(", ")} cannot both add and remove users.</Alert>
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
                {exitShown && (isWebhook || purpose?.sdk) && (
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
