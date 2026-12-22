"use client";

import { formatUserDateTime } from "@/lib/timezone";
import type { IntegrationSettings } from "@/types/project";
import { Alert, Box, Button, CircularProgress, FormControlLabel, LinearProgress, Stack, Switch, Tooltip, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { webhookSwitchSx } from "./WebhookMapping";
import ImportProgress from "./ImportProgress";

type Connected = Extract<IntegrationSettings, { connected: true }>;

/** One status, like Fivetran / Stripe connectors: what is happening now, in priority order. */
type Phase = "off" | "limit" | "error" | "importing" | "syncing" | "healthy";

const PHASE: Record<Phase, { label: string; color: string; bg: string; live?: boolean }> = {
  off: { label: "Paused", color: "#64748b", bg: "#f1f5f9" },
  limit: { label: "Limit reached", color: "#b45309", bg: "#fef3c7" },
  error: { label: "Needs attention", color: "#b91c1c", bg: "#fee2e2" },
  importing: { label: "Syncing", color: "#1d4ed8", bg: "#dbeafe", live: true },
  syncing: { label: "Syncing", color: "#1d4ed8", bg: "#dbeafe", live: true },
  healthy: { label: "Up to date", color: "#047857", bg: "#d1fae5" },
};

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(29, 78, 216, 0.45); }
  70% { box-shadow: 0 0 0 7px rgba(29, 78, 216, 0); }
  100% { box-shadow: 0 0 0 0 rgba(29, 78, 216, 0); }
`;

/** "just now", "3 minutes ago", "in 45 seconds". */
export function relativeTime(iso: string, now: number, locale = "en") {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 10) return locale === "de" ? "gerade eben" : "just now";
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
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

const SHOW_METRICS = false;
const SHOW_SYNC_BAR = false;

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
  const { language } = useTranslation();
  const de = language === "de";
  const phase = syncPhase(c, busy);
  const style = PHASE[phase];
  const phaseLabel = de
    ? { off: "Pausiert", limit: "Limit erreicht", error: "Aufmerksamkeit erforderlich", importing: "Abgleich läuft", syncing: "Abgleich läuft", healthy: "Aktuell" }[phase]
    : style.label;
  const applying = c.applying ?? 0;
  const lastAt = c.lastSyncedAt ?? c.lastCheckedAt ?? null;
  const live = phase === "importing" || phase === "syncing";
  const limit = c.reachableLimit ?? null;
  const reachable = c.reachableUsers ?? 0;
  const progress = c.syncProgress;
  const next =
    phase === "off" ? (de ? "Automatischer Abgleich ist deaktiviert" : "Automatic sync is off")
    : phase === "limit" ? (de ? "Wird nach dem Tarifupgrade fortgesetzt" : "New users are added after you upgrade")
    : phase === "importing" ? (de ? "Läuft, bis alle Nutzer abgeglichen sind" : "Runs until every user is synced")
    : c.historyImported && c.hasJourneys === false ? (de ? "Import abgeschlossen · neue Daten kommen über den Echtzeit-Webhook und das SDK" : "Import complete · new data arrives through the real-time webhook and the SDK")
    : c.historyImported ? (de ? "Import abgeschlossen · „Jetzt abgleichen“ holt die neuesten Änderungen aus deinem alten Tool." : "Import complete · press Sync now to fetch the latest changes from your old tool.")
    : c.nextSyncAt && new Date(c.nextSyncAt).getTime() > now ? `${de ? "Nächster Abgleich" : "Next sync"} ${relativeTime(c.nextSyncAt, now, de ? "de" : "en")}`
    : live ? (de ? "Läuft gerade" : "Running now") : (de ? "Nächster Abgleich innerhalb einer Minute" : "Next sync within a minute");
  const detail =
    phase === "importing" ? (de ? "Deine Nutzer werden mit allen Daten geholt" : "Getting your users with all their data")
    : phase === "syncing" ? (de ? "Neueste Änderungen werden von deinem Server geholt" : "Getting the latest changes from your server")
    : phase === "error" ? (de ? "Der letzte Lauf ist fehlgeschlagen. Er wird automatisch erneut versucht." : "The last run failed. It retries automatically.")
    : phase === "limit" ? (de ? "Bestehende Nutzer bleiben aktuell. Neue Nutzer warten auf dein Tarifupgrade." : "Existing users keep updating. New users wait until you choose a paid plan.")
    : phase === "off" ? (de ? "Gestoppt. „Jetzt abgleichen“ setzt dort fort, wo es aufgehört hat." : "Stopped. Sync now continues from where it stopped.")
    : (de ? "Alle Änderungen von deinem Server sind in PixlPush angekommen." : "All changes from your server are in PixlPush.");
  const progressStatus = live ? "running" : phase === "off" ? "paused" : phase === "limit" ? "limit" : phase === "error" ? "error" : "waiting";

  return (
    <Box
      role="region"
      aria-label={de ? "Webhook-Abgleichstatus" : "Webhook sync status"}
      sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: "#f7f3fe", border: "1px solid rgba(91, 33, 182, 0.12)", borderRadius: 2, minWidth: 0 }}
    >
      {/* Status line: badge + what is happening + when */}
      <Stack direction={{ xs: "column", lg: "row" }} justifyContent="space-between" alignItems={{ lg: "center" }} gap={1.5}>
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
            {phaseLabel}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontSize="var(--fs-13)" fontWeight={500}>{detail}</Typography>
            <Typography variant="caption" color="text.secondary" component="div">
              {lastAt ? (
                <Tooltip title={formatUserDateTime(lastAt)}>
                  <span>{de ? "Zuletzt abgeglichen" : "Last synced"} {relativeTime(new Date(Math.min(new Date(lastAt).getTime(), now)).toISOString(), now, de ? "de" : "en")}</span>
                </Tooltip>
              ) : (
                de ? "Warten auf den ersten Abgleich" : "Waiting for the first sync"
              )}
              {" · "}
              {next}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" gap={1} alignItems="center" sx={{ flexShrink: 0, width: { xs: "100%", sm: "auto" }, "& .MuiButton-root": { flex: { xs: "1 1 0", sm: "0 0 auto" }, minHeight: 36, whiteSpace: "nowrap" } }}>
          {/* Off: "Sync now" turns sync back on; it continues from the saved position, never from the start. */}
          <Button
            size="small"
            variant="contained"
            disabled={!canEdit || (c.syncEnabled && live) || syncNowPending || togglePending}
            onClick={c.syncEnabled ? onSyncNow : () => onToggle(true)}
            startIcon={syncNowPending || (c.syncEnabled && live) ? <CircularProgress size={14} color="inherit" /> : undefined}
            // While syncing the button is disabled but stays purple with white text and spinner, not greyed out.
            sx={syncNowPending || (c.syncEnabled && live) ? { "&.Mui-disabled": { bgcolor: "primary.main", color: "#fff", opacity: 0.9 } } : undefined}
          >
            {phase === "error" ? (de ? "Jetzt erneut versuchen" : "Retry now") : c.syncEnabled && live ? (de ? "Abgleich läuft…" : "Syncing…") : (de ? "Jetzt abgleichen" : "Sync now")}
          </Button>
          {/* Stop = the same pause as the switch below: the cursor is kept, Sync now resumes there. Shown for any
              running pass: the first import and every Sync now catch-up. */}
          {c.syncEnabled && live && (
            <Button size="small" variant="outlined" color="error" disabled={!canEdit || togglePending} onClick={() => onToggle(false)}>
              {togglePending ? (de ? "Wird gestoppt…" : "Stopping…") : (de ? "Abgleich stoppen" : "Stop sync")}
            </Button>
          )}
          {/* Re-import all is turned off for now (the API refuses it too). To restore, add back the
              onReimport / reimportPending props and:
          <Button size="small" variant="outlined" disabled={!canEdit || !c.syncEnabled || live || phase === "limit" || reimportPending} onClick={onReimport}>
            {reimportPending ? "Queuing…" : "Re-import all"}
          </Button> */}
        </Stack>
      </Stack>

      {/* Thin "syncing" bar: hidden for now, the import card shows progress. */}
      {SHOW_SYNC_BAR && live && <LinearProgress sx={{ mt: 1.5, height: 4, borderRadius: 2 }} aria-label={de ? "Abgleich läuft" : "Sync in progress"} />}

      {progress?.protocolVersion && (
        <ImportProgress journeys={c.importedJourneys} usersOnly={c.hasJourneys === false} progress={progress} projectUsers={c.importedUsers} connectedAt={c.connectedAt} syncStartedAt={c.syncStartedAt} de={de} status={progressStatus} />
      )}

      {/* Numbers since connecting: hidden for now, flip SHOW_METRICS to bring them back. */}
      {SHOW_METRICS && <Box sx={{ mt: 1.5, display: "grid", gap: 1, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" } }}>
        <Metric label={de ? "Nutzer" : "Users"} value={(c.users ?? 0).toLocaleString()} hint={de ? "in diesem Projekt" : "in this project"} />
        <Metric label={de ? "Ausstehende Ereignisse" : "Events waiting"} value={applying.toLocaleString()} hint={applying ? (de ? "werden gerade angewendet" : "being applied now") : (de ? "nichts ausstehend" : "nothing waiting")} />
        <Metric label={de ? "Erreichbare Nutzer" : "Reachable users"} value={limit === null ? reachable.toLocaleString() : `${reachable.toLocaleString()} / ${limit.toLocaleString()}`} hint={limit === null ? (de ? "kein Tariflimit" : "no plan limit") : undefined}>
          {limit !== null && (
            <LinearProgress
              variant="determinate"
              value={Math.min(100, limit ? (reachable / limit) * 100 : 0)}
              color={reachable >= limit ? "warning" : "primary"}
              sx={{ mt: 0.75, height: 4, borderRadius: 2 }}
              aria-label={de ? "Verbrauchte erreichbare Nutzer" : "Reachable users used"}
            />
          )}
        </Metric>
      </Box>}

      {phase === "error" && c.lastError && (
        <Alert severity="error" sx={{ mt: 1.5, "& .MuiAlert-message": { minWidth: 0, overflowWrap: "anywhere" } }}>
          {c.lastError}
        </Alert>
      )}

      {/* Settings */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
        <FormControlLabel
          sx={{ ml: 0, mr: 0, gap: 1, "& .MuiFormControlLabel-label": { fontSize: "var(--fs-13)" } }}
          label={de ? "Import aktiviert" : "Import enabled"}
          control={<Switch size="small" sx={webhookSwitchSx} checked={c.syncEnabled} disabled={!canEdit || togglePending} onChange={(_, on) => onToggle(on)} />}
        />
        <Button size="small" color="error" disabled={!canEdit || disconnectPending} onClick={onDisconnect} sx={{ minHeight: 36 }}>
          {disconnectPending ? (de ? "Verbindung wird getrennt…" : "Disconnecting…") : (de ? "Trennen" : "Disconnect")}
        </Button>
      </Stack>
    </Box>
  );
}

