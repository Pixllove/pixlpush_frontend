"use client";

import { formatUserDateTime } from "@/lib/timezone";
import type { IntegrationSettings } from "@/types/project";
import { Alert, Box, Button, CircularProgress, FormControlLabel, LinearProgress, Stack, Switch, Tooltip, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import { webhookSwitchSx } from "./WebhookMapping";

type Connected = Extract<IntegrationSettings, { connected: true }>;

/** One status, like Fivetran / Stripe connectors: what is happening now, in priority order. */
type Phase = "off" | "limit" | "error" | "importing" | "syncing" | "healthy";

const PHASE: Record<Phase, { label: string; color: string; bg: string; live?: boolean }> = {
  off: { label: "Paused", color: "#64748b", bg: "#f1f5f9" },
  limit: { label: "Limit reached", color: "#b45309", bg: "#fef3c7" },
  error: { label: "Needs attention", color: "#b91c1c", bg: "#fee2e2" },
  importing: { label: "Importing history", color: "#1d4ed8", bg: "#dbeafe", live: true },
  syncing: { label: "Syncing", color: "#1d4ed8", bg: "#dbeafe", live: true },
  healthy: { label: "Up to date", color: "#047857", bg: "#d1fae5" },
};

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(29, 78, 216, 0.45); }
  70% { box-shadow: 0 0 0 7px rgba(29, 78, 216, 0); }
  100% { box-shadow: 0 0 0 0 rgba(29, 78, 216, 0); }
`;

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
/** "just now", "3 minutes ago", "in 45 seconds". */
export function relativeTime(iso: string, now: number) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 10) return "just now";
  if (abs < 60) return relative.format(seconds, "second");
  if (abs < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  return relative.format(Math.round(seconds / 86_400), "day");
}

export function syncPhase(c: Connected, busy: boolean): Phase {
  if (!c.syncEnabled) return "off";
  if (c.syncPaused) return "limit";
  if (c.lastError && !c.fetching) return "error";
  if (c.importing) return "importing";
  if (busy || c.fetching || (c.applying ?? 0) > 0) return "syncing";
  return "healthy";
}

function Metric({ label, value, hint, children }: { label: string; value: string; hint?: string; children?: React.ReactNode }) {
  return (
    <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: "background.paper", border: "1px solid", borderColor: "divider", minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" noWrap component="div">{label}</Typography>
      <Typography fontWeight={600} fontSize="var(--fs-16)" noWrap>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary" noWrap component="div">{hint}</Typography>}
      {children}
    </Box>
  );
}

export default function WebhookSyncStatus({
  connected: c,
  now,
  busy,
  canEdit,
  syncNowPending,
  togglePending,
  disconnectPending,
  onSyncNow,
  onToggle,
  onDisconnect,
}: {
  connected: Connected;
  now: number;
  busy: boolean;
  canEdit: boolean;
  syncNowPending: boolean;
  togglePending: boolean;
  disconnectPending: boolean;
  onSyncNow: () => void;
  onToggle: (on: boolean) => void;
  onDisconnect: () => void;
}) {
  const phase = syncPhase(c, busy);
  const style = PHASE[phase];
  const applying = c.applying ?? 0;
  const lastAt = c.lastSyncedAt ?? c.lastCheckedAt ?? null;
  const live = phase === "importing" || phase === "syncing";
  const limit = c.reachableLimit ?? null;
  const reachable = c.reachableUsers ?? 0;
  const next =
    phase === "off" ? "Automatic sync is off"
    : phase === "limit" ? "New users are added after you upgrade"
    : phase === "importing" ? "Continuous until history is imported"
    : c.nextSyncAt && new Date(c.nextSyncAt).getTime() > now ? `Next sync ${relativeTime(c.nextSyncAt, now)}`
    : live ? "Running now" : "Next sync within a minute";
  const detail =
    phase === "importing" ? (applying > 0 ? `${applying.toLocaleString()} events being applied` : "Reading the next batch from your server")
    : phase === "syncing" ? (applying > 0 ? `Applying ${applying.toLocaleString()} events` : "Checking your server for changes")
    : phase === "error" ? "The last run failed. It retries automatically."
    : phase === "limit" ? "Existing users keep updating. New users wait until you choose a paid plan."
    : phase === "off" ? "Turn automatic sync on to keep users up to date."
    : "All changes from your server are in PixlPush.";

  return (
    <Box
      role="region"
      aria-label="Webhook sync status"
      sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: "#f7f3fe", border: "1px solid rgba(91, 33, 182, 0.12)", borderRadius: 2, minWidth: 0 }}
    >
      {/* Status line: badge + what is happening + when */}
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "center" }} gap={1.5}>
        <Stack direction="row" gap={1.25} alignItems="flex-start" sx={{ minWidth: 0 }}>
          <Box
            component="span"
            aria-live="polite"
            sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, px: 1.1, py: 0.4, borderRadius: 999, bgcolor: style.bg, color: style.color, fontSize: "var(--fs-12)", fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}
          >
            <Box
              component="span"
              sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: style.color, ...(style.live ? { animation: `${pulse} 1.6s ease-out infinite`, "@media (prefers-reduced-motion: reduce)": { animation: "none" } } : {}) }}
            />
            {style.label}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontSize="var(--fs-13)" fontWeight={500}>{detail}</Typography>
            <Typography variant="caption" color="text.secondary" component="div">
              {lastAt ? (
                <Tooltip title={formatUserDateTime(lastAt)}>
                  <span>Last synced {relativeTime(new Date(Math.min(new Date(lastAt).getTime(), now)).toISOString(), now)}</span>
                </Tooltip>
              ) : (
                "Waiting for the first sync"
              )}
              {" · "}
              {next}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap" sx={{ "& .MuiButton-root": { flex: { xs: "1 1 auto", sm: "0 0 auto" }, minHeight: 36, whiteSpace: "nowrap" } }}>
          <Button
            size="small"
            variant="contained"
            disabled={!canEdit || !c.syncEnabled || live || syncNowPending}
            onClick={onSyncNow}
            startIcon={syncNowPending || live ? <CircularProgress size={14} color="inherit" /> : undefined}
          >
            {phase === "error" ? "Retry now" : live ? "Syncing…" : "Sync now"}
          </Button>
          {/* Re-import all is turned off for now (the API refuses it too). To restore, add back the
              onReimport / reimportPending props and:
          <Button size="small" variant="outlined" disabled={!canEdit || !c.syncEnabled || live || phase === "limit" || reimportPending} onClick={onReimport}>
            {reimportPending ? "Queuing…" : "Re-import all"}
          </Button> */}
        </Stack>
      </Stack>

      {live && <LinearProgress sx={{ mt: 1.5, height: 4, borderRadius: 2 }} aria-label="Sync in progress" />}

      {/* Numbers since connecting */}
      <Box sx={{ mt: 1.5, display: "grid", gap: 1, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" } }}>
        <Metric label="Users" value={(c.users ?? 0).toLocaleString()} hint="in this project" />
        <Metric label="Events waiting" value={applying.toLocaleString()} hint={applying ? "being applied now" : "nothing waiting"} />
        <Metric label="Reachable users" value={limit === null ? reachable.toLocaleString() : `${reachable.toLocaleString()} / ${limit.toLocaleString()}`} hint={limit === null ? "no plan limit" : undefined}>
          {limit !== null && (
            <LinearProgress
              variant="determinate"
              value={Math.min(100, limit ? (reachable / limit) * 100 : 0)}
              color={reachable >= limit ? "warning" : "primary"}
              sx={{ mt: 0.75, height: 4, borderRadius: 2 }}
              aria-label="Reachable users used"
            />
          )}
        </Metric>
      </Box>

      {phase === "error" && c.lastError && (
        <Alert severity="error" sx={{ mt: 1.5, "& .MuiAlert-message": { minWidth: 0, overflowWrap: "anywhere" } }}>
          {c.lastError}
        </Alert>
      )}

      {/* Settings */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
        <FormControlLabel
          sx={{ ml: 0, mr: 0, gap: 1, "& .MuiFormControlLabel-label": { fontSize: "var(--fs-13)" } }}
          label="Automatic sync every 2 minutes"
          control={<Switch size="small" sx={webhookSwitchSx} checked={c.syncEnabled} disabled={!canEdit || togglePending} onChange={(_, on) => onToggle(on)} />}
        />
        <Button size="small" color="error" disabled={!canEdit || disconnectPending} onClick={onDisconnect} sx={{ minHeight: 36 }}>
          {disconnectPending ? "Disconnecting…" : "Disconnect"}
        </Button>
      </Stack>
    </Box>
  );
}
