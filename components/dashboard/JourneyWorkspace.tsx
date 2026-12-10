"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowForwardRounded,
  AutoGraphRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  EditRounded,
  EmailRounded,
  GroupsRounded,
  PlayCircleOutlineRounded,
  RocketLaunchRounded,
  SendRounded,
  StopCircleRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  Grid,
  IconButton,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { listEmpty } from "./EmptyState";
import ReusableDataTable, { DataTableColumn } from "./ReusableDataTable";
import DeleteConfirmDialog from "./DeleteConfirmDialog";
import { Toast } from "@/components/auth/AuthFeedback";
import { journeysApi } from "@/lib/projects/api";
import { journeyError } from "@/lib/journeys";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import type { JourneyDisplayStatus, JourneyListItem } from "@/types/project";
import SearchField from "./SearchField";
import PremiumWorkspaceTabs from "./PremiumWorkspaceTabs";
import { formatUserDateTime } from "@/lib/timezone";
import { analyticsErrorCategory, trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { journeyText } from "./journeyI18n";

type JourneyStatus = "Running" | "Draft" | "Paused" | "Scheduled" | "Stopped";
type JourneyRow = {
  id: string;
  name: string;
  status: JourneyStatus;
  type: string;
  started: string;
  completed: string;
  created: string;
  live: string;
  paused: boolean;
  createdAt: string;
};

const statusLabel: Record<JourneyDisplayStatus, JourneyRow["status"]> = {
  running: "Running",
  scheduled: "Scheduled",
  draft: "Draft",
  paused: "Paused",
  stopped: "Stopped",
};
const when = (value: string | null) => formatUserDateTime(value);
const toRow = (journey: JourneyListItem): JourneyRow => ({
  id: journey.id,
  name: journey.name,
  status: statusLabel[journey.displayStatus],
  type:
    journey.messageType === "email"
      ? "Email"
      : journey.messageType === "push"
        ? "Push"
        : journey.messageType === "mixed"
          ? "Email + Push"
          : "—",
  started: journey.started.toLocaleString("en-US"),
  completed: journey.completed.toLocaleString("en-US"),
  created: when(journey.createdAt),
  live: when(journey.activatedAt),
  paused:
    journey.displayStatus !== "running" &&
    journey.displayStatus !== "scheduled",
  createdAt: journey.createdAt,
});

const guide = [
  [
    "1",
    "Create reusable content",
    "Design reusable email, notification, or in-app messages you’ll use in your journeys.",
    EmailRounded,
  ],
  [
    "2",
    "Start your journey",
    "Give your journey a name, set a goal and choose the right type.",
    GroupsRounded,
  ],
  [
    "3",
    "Select audience",
    "Choose a Lifecycle Segment or Audience Group you want to target.",
    GroupsRounded,
  ],
  [
    "4",
    "Add steps",
    "Add Email, Push, In-App message, Delay or Condition steps to build your flow.",
    AutoGraphRounded,
  ],
  [
    "5",
    "Add exit conditions",
    "Define when users should exit the journey.",
    ArrowForwardRounded,
  ],
  [
    "6",
    "Review & activate",
    "Review your journey, test it and turn it on.",
    PlayCircleOutlineRounded,
  ],
] as const;

export default function JourneyWorkspace() {
  const { language } = useTranslation();
  const german = language === "de";
  const jt = (value: string) => journeyText(value, german);
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams.get("highlight");
  const [tab, setTab] = useState<"All" | JourneyStatus>("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"created" | "name">("created");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<JourneyRow | null>(null);
  const [toEmergencyStop, setToEmergencyStop] = useState<JourneyRow | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    severity: "success" | "error";
  } | null>(null);
  const { active } = useActiveProject();
  const projectId = active?.id;
  const queryClient = useQueryClient();
  // What the server was last asked for: set once the user pauses typing.
  const [term, setTerm] = useState("");
  const LIMIT = 25;
  // The tab and the search are answered by the server; `counts` fills the tab badges.
  const list = useQuery({
    queryKey: ["projects", projectId, "journeys", "list", tab, term, page],
    queryFn: () =>
      journeysApi.list(projectId!, {
        status:
          tab === "All"
            ? undefined
            : (tab.toLowerCase() as JourneyDisplayStatus),
        search: term || undefined,
        page,
        limit: LIMIT,
      }),
    enabled: Boolean(projectId),
    // Keeps the counts and rows on screen while the next tab, search or page loads.
    placeholderData: (previous) => previous,
  });
  // True while the rows on hand belong to another tab, search or page.
  // Also true from the first key typed, so the list reacts at once rather than after the pause and the request.
  const listLoading =
    list.isPending || list.isPlaceholderData || search.trim() !== term;
  const counts = list.data?.counts ?? {};
  const rows = useMemo(() => {
    // The previous tab/page stays visible (dimmed, with a progress bar) until the new rows arrive.
    const mapped = (list.data?.items ?? []).map(
      toRow,
    );
    return sort === "name"
      ? [...mapped].sort((a, b) => a.name.localeCompare(b.name))
      : mapped;
  }, [list.data, list.isPlaceholderData, sort]);
  const total = list.data?.total ?? 0;

  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(
      () => router.replace("/dashboard/journeys", { scroll: false }),
      4600,
    );
    return () => window.clearTimeout(timer);
  }, [highlightedId, router]);

  // A tab represents a fresh server view. Revalidate the journey list whenever
  // it opens so drafts or status changes made elsewhere are reflected.
  useEffect(() => {
    if (projectId)
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectId, "journeys"],
        refetchType: "active",
      });
  }, [projectId, queryClient, tab]);

  /** One row action at a time; the list is re-read after it. */
  const act = async (
    key: string,
    work: () => Promise<unknown>,
    done: string,
  ) => {
    if (busy || !projectId) return;
    const action = key.split("-")[0] || "journey_action";
    trackNamedWebsiteEvent("journey_action_started", { action });
    setBusy(key);
    try {
      await work();
      await queryClient.invalidateQueries({
        queryKey: ["projects", projectId, "journeys"],
      });
      setNotice({ message: done, severity: "success" });
      trackNamedWebsiteEvent("journey_action_succeeded", { action });
    } catch (error) {
      trackNamedWebsiteEvent("journey_action_failed", { action, error_category: analyticsErrorCategory(error) });
      setNotice({ message: journeyError(error), severity: "error" });
    } finally {
      setBusy(null);
    }
  };
  const canToggle = (row: JourneyRow) =>
    row.status === "Running" ||
    row.status === "Scheduled" ||
    row.status === "Paused";
  /** A running or paused journey is stopped before it can be hidden. */
  const remove = (row: JourneyRow) =>
    act(
      `delete-${row.id}`,
      async () => journeysApi.remove(projectId!, row.id),
      jt("Journey deleted"),
    );
  const columns: DataTableColumn<JourneyRow>[] = [
    {
      key: "name",
      label: jt("Name"),
      render: (row) => (
        <Box>
          <Typography
            component="button"
            type="button"
            fontSize="var(--fs-12)"
            fontWeight={500}
            onClick={() => { trackNamedWebsiteEvent("journey_edit_opened", { journey_id: row.id }); router.push(`/dashboard/journeys/builder?id=${row.id}`); }}
            sx={{
              display: "block",
              p: 0,
              border: 0,
              background: "transparent",
              color: "inherit",
              font: "inherit",
              textAlign: "left",
              cursor: "pointer",
              "&:hover": { color: "#4775de", textDecoration: "underline" },
            }}
          >
            {row.name}
          </Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {jt("Automated journey")}
          </Typography>
        </Box>
      ),
    },
    {
      key: "status",
      label: jt("Status"),
      render: (row) => (
        <Chip
          label={jt(row.status)}
          size="small"
          className={`journey-status-chip ${row.status.toLowerCase()}`}
        />
      ),
    },
    {
      key: "type",
      label: jt("Message type"),
      render: (row) => (
        <Stack
          direction="row"
          alignItems="center"
          gap={0.7}
          color="text.secondary"
          fontSize="var(--fs-12)"
        >
          {row.type === "Email" ? (
            <EmailRounded fontSize="small" />
          ) : (
            <SendRounded fontSize="small" />
          )}
          <span>{jt(row.type)}</span>
        </Stack>
      ),
    },
    {
      key: "paused",
      label: jt("Pause / resume"),
      render: (row) => (
        <Stack direction="row" alignItems="center" gap={0.3}>
          <Switch
            disableRipple
            className="journey-switch"
            inputProps={{
              "aria-label": `${jt(row.paused ? "Resume" : "Pause")} ${row.name}`,
            }}
            checked={!row.paused}
            disabled={!canToggle(row) || Boolean(busy)}
            onChange={() =>
              act(
                `toggle-${row.id}`,
                () =>
                  journeysApi.action(
                    projectId!,
                    row.id,
                    row.paused ? "resume" : "pause",
                  ),
                jt(row.paused ? "Journey resumed" : "Journey paused"),
              )
            }
          />
          <Typography
            fontSize="var(--fs-12)"
            color={canToggle(row) ? "#4775de" : "#a59bb2"}
            fontWeight={500}
          >
            {jt(row.paused ? "Resume" : "Pause")}
          </Typography>
        </Stack>
      ),
    },
    { key: "started", label: jt("Started"), align: "right" },
    { key: "completed", label: jt("Completed"), align: "right" },
    {
      key: "created",
      label: jt("Created at"),
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.created}
        </Typography>
      ),
    },
    {
      key: "live",
      label: jt("Went live"),
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.live}
        </Typography>
      ),
    },
    {
      key: "actions",
      label: jt("Actions"),
      align: "right",
      render: (row) => (
        <Stack
          direction="row"
          justifyContent="flex-end"
          className="email-table-row-actions"
        >
          <IconButton
            size="small"
            className="edit-action"
            aria-label={`${german ? "Bearbeiten" : "Edit"} ${row.name}`}
            onClick={() => { trackNamedWebsiteEvent("journey_edit_opened", { journey_id: row.id }); router.push(`/dashboard/journeys/builder?id=${row.id}`); }}
          >
            <EditRounded fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            className="duplicate-action"
            aria-label={`${german ? "Duplizieren" : "Duplicate"} ${row.name}`}
            disabled={Boolean(busy)}
            onClick={() =>
              act(
                `duplicate-${row.id}`,
                () => journeysApi.action(projectId!, row.id, "duplicate"),
                jt("Journey duplicated as a draft"),
              )
            }
          >
            <ContentCopyRounded fontSize="small" />
          </IconButton>
          {/* A draft has never run: nothing to stop. */}
          {row.status !== "Draft" && <IconButton
            size="small"
            aria-label={`${jt("Emergency stop")} ${row.name}`}
            disabled={Boolean(busy) || !canToggle(row)}
            onClick={() => { trackNamedWebsiteEvent("journey_emergency_stop_dialog_opened", { journey_id: row.id }); setToEmergencyStop(row); }}
          >
            <StopCircleRounded fontSize="small" />
          </IconButton>}
          <IconButton
            size="small"
            className="delete-action"
            aria-label={`${jt("Delete")} ${row.name}`}
            disabled={Boolean(busy)}
            onClick={() => { trackNamedWebsiteEvent("journey_delete_started", { journey_id: row.id }); setToDelete(row); }}
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconButton>
        </Stack>
      ),
    },
  ];

  return (
    <Stack gap={2.5} className="journey-workspace" data-firebase-editor="journey">
      <Stack direction="row" justifyContent="flex-end" alignItems="center">
        <Button
          variant="contained"
          startIcon={<RocketLaunchRounded />}
          onClick={() => { trackNamedWebsiteEvent("journey_creation_started", { source: "journey_workspace" }); router.push("/dashboard/journeys/create"); }}
        >
          {jt("Create journey")}
        </Button>
      </Stack>

      <Card className="journey-guide-card">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={1}
        >
          <Box>
            <Typography variant="h3">
              {jt("Get started with Journey Automations")}{" "}
              <AutoGraphRounded className="journey-sparkle" />
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {jt("Build automated journeys that send the right message to the right user at the right time.")}
            </Typography>
          </Box>
          <Button size="small" variant="outlined">
            {jt("View documentation")} <ArrowForwardRounded fontSize="small" />
          </Button>
        </Stack>
        <Grid container spacing={1} sx={{ mt: 1 }}>
          {guide.map(([number, title, description, Icon], index) => (
            <Grid item xs={12} sm={6} md={4} lg={2} key={title}>
              <Box className="journey-guide-step">
                <Stack direction="row" alignItems="center" gap={0.7}>
                  <Box className="journey-guide-number">{number}</Box>
                  <Box className="journey-guide-icon">
                    <Icon fontSize="small" />
                  </Box>
                </Stack>
                <Typography fontWeight={500} fontSize="var(--fs-12)" sx={{ mt: 1.5 }}>
                  {jt(title)}
                </Typography>
                <Typography
                  color="text.secondary"
                  fontSize="var(--fs-12)"
                  lineHeight={1.45}
                  className="journey-guide-description"
                  sx={{ mt: 0.6 }}
                >
                  {jt(description)}
                </Typography>
                <Box className="journey-guide-arrow" aria-hidden="true">
                  <ArrowForwardRounded />
                </Box>
              </Box>
              {index < guide.length - 1 && (
                <Box className="journey-guide-connector" />
              )}
            </Grid>
          ))}
        </Grid>
      </Card>

      <PremiumWorkspaceTabs
        value={tab}
        onChange={(value) => {
          setTab(value);
          setPage(1);
        }}
        ariaLabel={jt("Journey status views")}
        options={(
          ["All", "Running", "Draft", "Paused", "Scheduled", "Stopped"] as const
        ).map((item) => ({
          value: item,
          label: jt(item),
          count: counts[item.toLowerCase()] ?? 0,
        }))}
      />
      <Card className="saas-card journey-table-card">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          gap={1.5}
          className="journey-toolbar"
        >
          <SearchField
            value={search}
            onChange={setSearch}
            onSearch={(value) => {
              setTerm(value);
              setPage(1);
            }}
            placeholder={jt("Search journeys")}
          />
          <Select
            size="small"
            value={sort}
            onChange={(event) =>
              setSort(event.target.value as "created" | "name")
            }
            className="filter-select"
          >
            <MenuItem value="created">{jt("Date created")}</MenuItem>
            <MenuItem value="name">{jt("Name")}</MenuItem>
          </Select>
        </Stack>
        <ReusableDataTable
          columns={columns}
          rows={rows}
          totalCount={total}
          noun="journeys"
          showMenu={false}
          loading={listLoading}
          highlightedRowId={highlightedId}
          empty={listEmpty({
            icon: <AutoGraphRounded />,
            noun: "journeys",
            description:
              tab === "All"
                ? jt("Journeys send the right message automatically as users reach each step.")
                : jt("Journeys appear here when they are in this state."),
            search: term,
            onClear: () => {
              setSearch("");
              setTerm("");
              setPage(1);
            },
            error:
              list.isError &&
              journeyError(list.error, jt("Journeys could not be loaded.")),
            onRetry: () => list.refetch(),
            create:
              tab === "All"
                ? {
                    label: jt("Create journey"),
                    onClick: () => router.push("/dashboard/journeys/create"),
                  }
                : undefined,
          })}
          page={page}
          serverPageSize={LIMIT}
          hasPreviousPage={page > 1}
          hasNextPage={page * LIMIT < total}
          onPreviousPage={() => setPage((value) => Math.max(1, value - 1))}
          onNextPage={() => setPage((value) => value + 1)}
        />
      </Card>
      <DeleteConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => { if (toDelete) trackNamedWebsiteEvent("journey_delete_cancelled", { journey_id: toDelete.id }); setToDelete(null); }}
        onConfirm={() => {
          const row = toDelete!;
          setToDelete(null);
          void remove(row);
        }}
        title={german ? `„${toDelete?.name ?? ""}“ löschen?` : `Delete "${toDelete?.name ?? ""}"?`}
        description={
          toDelete &&
          toDelete.status !== "Draft" &&
          toDelete.status !== "Stopped"
            ? german ? "Diese Journey wird gestoppt und in deinem Arbeitsbereich ausgeblendet. Plattformadministratoren behalten ihre Details und ihren Verlauf." : "This journey will be stopped and hidden from your workspace. Platform admins will retain its details and history."
            : german ? "Diese Journey wird in deinem Arbeitsbereich ausgeblendet. Plattformadministratoren behalten ihre Details und ihren Verlauf." : "This journey will be hidden from your workspace. Platform admins will retain its details and history."
        }
      />
      <Dialog open={Boolean(toEmergencyStop)} onClose={() => !busy && setToEmergencyStop(null)} maxWidth="xs" fullWidth>
          <DialogTitle>{german ? `„${toEmergencyStop?.name}“ stoppen und ausstehende Nachrichten abbrechen?` : `Stop “${toEmergencyStop?.name}” and cancel queued messages?`}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {german ? "Die Journey wird pausiert und noch ausstehende Nachrichten werden abgebrochen. Eine bereits gesendete Nachricht kann nicht zurückgerufen werden. Die Journey bleibt pausiert, bis sie jemand fortsetzt." : "The journey will be paused and messages that are still queued will be canceled. A message already being sent cannot be recalled. The journey will stay paused until someone resumes it."}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { if (toEmergencyStop) trackNamedWebsiteEvent("journey_emergency_stop_cancelled", { journey_id: toEmergencyStop.id }); setToEmergencyStop(null); }} disabled={Boolean(busy)}>{jt("Cancel")}</Button>
          <Button color="error" variant="contained" disabled={Boolean(busy)} onClick={() => {
            const row = toEmergencyStop!;
            trackNamedWebsiteEvent("journey_emergency_stop_submitted", { journey_id: row.id });
            setToEmergencyStop(null);
            void act(`emergency-stop-${row.id}`, () => journeysApi.action(projectId!, row.id, "pause", { cancelQueued: true }), jt("Journey paused and queued messages canceled"));
          }}>{jt("Emergency stop")}</Button>
        </DialogActions>
      </Dialog>
      <Toast
        message={notice?.message ?? null}
        severity={notice?.severity}
        onClose={() => setNotice(null)}
      />
    </Stack>
  );
}
