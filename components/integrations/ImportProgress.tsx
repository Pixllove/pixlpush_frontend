"use client";

import { formatUserDateTime } from "@/lib/timezone";
import type { IntegrationSettings } from "@/types/project";
import { Box, LinearProgress, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/system";

type Progress = NonNullable<Extract<IntegrationSettings, { connected: true }>["syncProgress"]>;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;
const sweep = keyframes`
  0% { background-position: -150% 0; }
  100% { background-position: 250% 0; }
`;
const ring = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0.45); }
  70% { box-shadow: 0 0 0 8px rgba(91, 33, 182, 0); }
  100% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0); }
`;

/** The feed's stages, grouped into what the customer cares about. Unknown stages fall into "Definitions". */
const STEPS = [
  { key: "definitions", en: "Templates, segments, campaigns & journeys", de: "Vorlagen, Segmente, Kampagnen & Journeys", phases: ["definitions", "templates", "segments", "campaigns", "journeys"] },
  { key: "users", en: "Users", de: "Nutzer", phases: ["users"] },
  { key: "history", en: "Memberships, journey participants & sent messages", de: "Mitgliedschaften, Journey-Teilnehmer & gesendete Nachrichten", phases: ["history"] },
  { key: "catchup", en: "Changes during the import", de: "Änderungen während des Imports", phases: ["catchup"] },
] as const;

const stepOf = (phase?: string) => {
  if (phase === "complete") return STEPS.length;
  const i = STEPS.findIndex((s) => (s.phases as readonly string[]).includes(phase ?? ""));
  return i < 0 ? 0 : i;
};

/** "about 8 minutes", "about 12 hours", "about 2 days": rounded like an estimate, never falsely precise. */
export function roughDuration(seconds: number, de: boolean) {
  const unit = (n: number, en: string, deW: string) => `${de ? "ca." : "about"} ${n} ${de ? deW : en}${!de && n !== 1 ? "s" : ""}`;
  if (seconds < 90) return de ? "weniger als 2 Minuten" : "less than 2 minutes";
  if (seconds < 3_600) return unit(Math.round(seconds / 60), "minute", seconds < 120 ? "Minute" : "Minuten");
  if (seconds < 48 * 3_600) { const h = Math.round(seconds / 3_600); return unit(h, "hour", h === 1 ? "Stunde" : "Stunden"); }
  const d = Math.round(seconds / 86_400);
  return unit(d, "day", d === 1 ? "Tag" : "Tage");
}

/**
 * First-import progress for protocol-2 feeds: "104,952 of 120,000 users imported", a time estimate from the
 * measured speed, the stage tracker, and when the webhook was connected and the import started.
 * The user total is counted on the customer's server.
 */
export default function ImportProgress({ progress, projectUsers, connectedAt, syncStartedAt, de, usersOnly = false, journeys, status }: {
  progress: Progress;
  /** Users already in this project: purchases and earlier syncs create users before their profile event arrives. */
  projectUsers?: number | null;
  connectedAt?: string | null;
  syncStartedAt?: string | null;
  de: boolean;
  /** The old tool has no journeys: only users are synced, so show just the user count. */
  usersOnly?: boolean;
  /** Imported journeys: whether the old tool's own counts have arrived. */
  journeys?: Array<{ id: string; name: string; synced: boolean; started: number | null; completed: number | null }>;
  /** Current connector state; persisted progress can outlive the active sync. */
  status: "running" | "paused" | "limit" | "waiting" | "error";
}) {
  const done = progress.phase === "complete";
  const total = progress.sourceUserTotal ?? null;
  // The feed's own position: after a reconnect it starts again at 0 while earlier users are still in the project.
  const sent = progress.usersProcessed ?? projectUsers ?? 0;
  const processed = total != null ? Math.min(total, sent) : sent;
  const percent = total ? Math.min(100, (processed / total) * 100) : done ? 100 : null;
  const displayPercent = percent == null ? null : !done && total != null && processed < total ? Math.min(99.9, Number(percent.toFixed(1))) : Number(percent.toFixed(1));
  const step = stepOf(progress.phase);
  const n = (v: number) => v.toLocaleString(de ? "de-DE" : "en-US");
  // Once the feed reaches history (or catch-up), user import and history
  // coverage are different measures. phaseLabel is included because some feeds
  // report a combined label such as "Importing users and history".
  const historyStage = step >= 2 || Boolean(progress.phasesSeen?.includes("history")) || /history|journey|segment/i.test(progress.phaseLabel ?? "");
  const rereading = !usersOnly && !done && (historyStage || (projectUsers ?? 0) > processed);
  // The backend keeps the last useful sample while it processes duplicate or
  // already-covered history records. Do not present that old rate/ETA as live.
  const sampledAt = progress.sampledAt ? Date.parse(progress.sampledAt) : Number.NaN;
  const sampleAge = Date.now() - sampledAt;
  // The feed resamples only when its count moves; keep the last measured speed while the import runs.
  const rateIsFresh = status === "running" && Number.isFinite(sampledAt) && sampleAge >= 0;
  const eta = rateIsFresh ? progress.estimatedSecondsRemaining : null;
  const usersPerMinute = rateIsFresh ? progress.usersPerMinute : null;
  const historyPercent = rereading && progress.phaseTotal ? Math.min(100, ((progress.phaseProcessed ?? 0) / progress.phaseTotal) * 100) : null;
  const historyUsersPerMin = rereading && historyPercent != null && total && eta && eta > 0 ? Math.round((total * (100 - historyPercent)) / 100 / (eta / 60)) : null;
  const usersInApp = Math.min(projectUsers ?? processed, total ?? Infinity);
  const runningFor = status === "running" && syncStartedAt ? (Date.now() - Date.parse(syncStartedAt)) / 1000 : null;
  const historyUsersPerMinute = rateIsFresh ? progress.usersPerMinute : null;
  const currentUsers = projectUsers ?? (rereading ? null : processed);
  const displayedCurrentUsers = currentUsers == null ? null : Math.min(currentUsers, total ?? Infinity);
  const usersRemaining = displayedCurrentUsers != null && total != null ? Math.max(0, total - displayedCurrentUsers) : null;
  const usersEta = usersRemaining != null && usersRemaining > 0 && historyUsersPerMinute != null && historyUsersPerMinute > 0
    ? Math.ceil((usersRemaining / historyUsersPerMinute) * 60)
    : null;
  const usersFinishAt = status === "running" && usersEta != null ? new Date(Date.now() + usersEta * 1_000) : null;
  const finishAt = status === "running" && eta != null && eta > 0 ? new Date(Date.now() + eta * 1_000) : null;
  const usersDone = step > 1 || done;
  // Done: show the users actually kept. The server's total also counts users it deleted or that were skipped.
  const kept = done && !rereading && total != null && projectUsers != null ? projectUsers : null;
  const dropped = kept != null ? Math.max(0, total! - kept) : 0;
  const missing = total != null && displayedCurrentUsers != null ? Math.max(0, total - displayedCurrentUsers) : 0;
  // Users that joined through the app (SDK) or the real-time webhook, not from the history import.
  const extra = kept != null ? Math.max(0, kept - total!) : 0;
  const pendingJourneys = (journeys ?? []).filter((j) => !j.synced).length;
  const progressTitle = done
    ? usersOnly ? (de ? "Nutzer abgeglichen" : "Users synced") : (de ? "Erstimport abgeschlossen" : "First import complete")
    : status === "paused" ? (de ? "Import pausiert" : "Import paused")
    : status === "limit" ? (de ? "Import am Tariflimit pausiert" : "Import paused at plan limit")
    : status === "error" ? (de ? "Import angehalten · Aufmerksamkeit erforderlich" : "Import stopped · attention required")
    : status === "waiting" ? (de ? "Import wartet auf den nächsten Abgleich" : "Import waiting for the next sync")
    : usersOnly ? (de ? "Nutzer werden abgeglichen" : "Syncing users")
    : rereading ? (de ? "Nutzer mit Journeys und Segmenten werden abgeglichen" : "Syncing users with their journeys and segments")
    : de ? "Erstimport läuft" : "First import in progress";

  return (
    <Box sx={{ mt: 1.5, p: { xs: 1.5, sm: 2 }, borderRadius: 2, border: "1px solid", borderColor: "rgba(91,33,182,0.18)", background: "linear-gradient(180deg, rgba(91,33,182,0.05), rgba(91,33,182,0.01))" }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
        <Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: done ? "#059669" : status === "running" ? "#6d28d9" : "#64748b", animation: !done && status === "running" ? `${ring} 1.6s ease-out infinite` : undefined }} />
        <Typography fontWeight={700} fontSize="var(--fs-15)">
          {progressTitle}
        </Typography>
        {!done && !rereading && !usersOnly && progress.phaseLabel && <Typography variant="body2" color="text.secondary" sx={{ ml: 0.5 }}>· {progress.phaseLabel}</Typography>}
      </Stack>

      {/* x of N users: N is counted on the customer's server */}
      <Stack direction="row" alignItems="baseline" gap={1} flexWrap="wrap">
        <Typography fontWeight={800} fontSize="var(--fs-24)" color="#5b21b6" sx={{ fontVariantNumeric: "tabular-nums" }}>{n(kept != null ? Math.min(kept, total!) : rereading ? usersInApp : processed)}</Typography>
        <Typography fontWeight={600} fontSize="var(--fs-16)">
          {rereading
            ? total != null ? `${de ? "von" : "of"} ${n(total)} ${de ? "Nutzern abgeglichen" : "users synced"}` : de ? "Nutzer abgeglichen" : "users synced"
            : kept != null ? `${de ? "von" : "of"} ${n(total!)} ${de ? "Nutzern deines Servers sind in PixlPush" : "users from your server are in PixlPush"}` : total != null ? `${de ? "von" : "of"} ${n(total)} ${de ? "Nutzern importiert" : "users imported"}` : de ? "Nutzer importiert" : "users imported"}
        </Typography>
        {percent != null && (
          <Box sx={{ ml: "auto", px: 1, py: 0.25, borderRadius: 999, bgcolor: "rgba(91,33,182,0.1)", color: "#5b21b6", fontWeight: 700, fontSize: "var(--fs-13)" }}>
            {(rereading && total ? Math.min(100, (usersInApp / total) * 100) : displayPercent!).toFixed(1)}% {de ? "fertig" : "complete"}
          </Box>
        )}
      </Stack>
      {extra > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {de ? `+${n(extra)} weitere kamen über deine App (SDK) oder den Echtzeit-Webhook dazu: ${n(kept!)} insgesamt.` : `+${n(extra)} more joined through your app (SDK) or the real-time webhook: ${n(kept!)} in total.`}
        </Typography>
      )}
      {dropped > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {de ? `${n(dropped)} gelöscht oder übersprungen (z. B. auf deinem Server gelöscht). Nichts fehlt.` : `${n(dropped)} deleted or skipped (for example deleted on your server). Nothing is missing.`}
        </Typography>
      )}
      {rereading && (
        <Stack direction="row" alignItems="baseline" gap={1} sx={{ mt: 1.5 }}>
          <Typography fontWeight={600} fontSize="var(--fs-15)">{de ? "Journey- und Segmentverlauf wird ergänzt" : "Adding their journey and segment history"}</Typography>
          {historyPercent != null && <Typography fontWeight={700} color="#5b21b6" sx={{ ml: "auto" }}>{historyPercent.toFixed(1)}%</Typography>}
        </Stack>
      )}
      {(rereading || percent != null) && (
        <Box sx={{ position: "relative", mt: 1 }}>
          <LinearProgress variant="determinate" value={rereading ? historyPercent ?? (total ? Math.min(100, (usersInApp / total) * 100) : 0) : percent!} aria-label={de ? "Importfortschritt" : "Import progress"}
            sx={{ height: 10, borderRadius: 5, bgcolor: "rgba(91,33,182,0.12)", "& .MuiLinearProgress-bar": {
              borderRadius: 5,
              bgcolor: done ? "#059669" : "#5b21b6",
              // Shimmer runs inside the filled part only, so the bar keeps its real length.
              ...(!done && status === "running" ? {
                backgroundImage: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.35) 50%, transparent 100%)",
                backgroundSize: "40% 100%",
                backgroundRepeat: "no-repeat",
                animation: `${sweep} 1.8s linear infinite`,
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              } : {}),
            } }} />
        </Box>
      )}

      {/* Time remaining from the measured speed */}
      {!done && (
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mt: 1.25, p: 1, borderRadius: 1.5, bgcolor: "rgba(91,33,182,0.06)" }}>
          <Typography fontWeight={700} fontSize="var(--fs-15)" sx={{ animation: status === "running" && eta == null && rateIsFresh ? `${blink} 1.4s ease-in-out infinite` : undefined }}>
            {status === "paused"
              ? de ? "Pausiert. Jetzt abgleichen setzt hier fort." : "Paused. Sync now continues from here."
              : status === "limit"
              ? de ? "Tariflimit erreicht. Upgrade, um den Import fortzusetzen." : "Plan limit reached. Upgrade to continue importing."
              : status === "error"
              ? de ? "Nach einem Fehler angehalten. Erneut versuchen, um fortzufahren." : "Stopped after an error. Retry to continue."
              : status === "waiting"
              ? de ? "Wartet auf den nächsten Abgleich." : "Waiting for the next sync."
              : status === "running" && eta != null && eta > 0
              ? `${roughDuration(eta, de)} ${de ? "verbleibend" : "remaining"}`
              : rereading
              ? de ? "Restzeit wird berechnet…" : "Calculating time remaining…"
              : usersDone && usersOnly
              ? de ? "Nutzer fertig – letzte Änderungen werden übernommen" : "Users done – applying the last changes"
              : usersDone
              ? de ? "Nutzer fertig – Verlauf wird importiert" : "Users done – importing history"
              : eta == null
                ? rateIsFresh
                  ? de ? "Restzeit wird berechnet…" : "Calculating time remaining…"
                  : de ? "Verarbeitet weiter. Diese Zahl steigt, wenn neue Nutzer mit Journey-Daten gefunden werden." : "Still processing history. This count increases when new users with journey data are found."
                : `${roughDuration(eta, de)} ${de ? "verbleibend" : "remaining"}`}
          </Typography>
          {status === "running" && eta != null && eta > 0 && <Box sx={{ px: 0.75, borderRadius: 999, border: "1px solid", borderColor: "divider", fontSize: "var(--fs-12)", color: "text.secondary" }}>{de ? "Schätzung" : "Approximate"}</Box>}
          {status === "running" && finishAt && (
            <Typography variant="body2" color="text.secondary">
              {de ? "Fertig ca." : "Done around"} {formatUserDateTime(finishAt)}
            </Typography>
          )}
          {runningFor != null && (
            <Typography variant="body2" color="text.secondary">
              · {de ? "Läuft seit" : "Running for"} {roughDuration(runningFor, de).replace(/^(about|ca\.) /, "")}
            </Typography>
          )}
          {status === "running" && rereading && historyUsersPerMin ? (
            <Typography variant="body2" fontWeight={600} color="#5b21b6" sx={{ ml: { sm: "auto" } }}>
              ~{n(historyUsersPerMin)} {de ? "Nutzer pro Minute" : "users per minute"}
            </Typography>
          ) : null}
          {status === "running" && !rereading && usersPerMinute ? (
            <Typography variant="body2" fontWeight={600} color="#5b21b6" sx={{ ml: { sm: "auto" } }}>
              {n(Math.round(usersPerMinute))} {de ? "Nutzer pro Minute" : "users per minute"}
            </Typography>
          ) : null}
        </Stack>
      )}

      {/* Journeys: the old tool's own counts (started, completed, per step sent and clicks), one journey at a time. */}
      {!usersOnly && journeys && journeys.length > 0 && (
        <Box sx={{ mt: 1.5, p: 1.25, borderRadius: 1.5, bgcolor: pendingJourneys ? "rgba(91,33,182,0.06)" : "rgba(5,150,105,0.08)" }}>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Typography fontWeight={700}>{de ? "Journey-Zusammenfassungen" : "Journey summaries"}</Typography>
            <Box sx={{ px: 1, py: 0.25, borderRadius: 999, bgcolor: pendingJourneys ? "rgba(91,33,182,0.1)" : "rgba(5,150,105,0.14)", color: pendingJourneys ? "#5b21b6" : "#047857", fontWeight: 700, fontSize: "var(--fs-13)" }}>
              {pendingJourneys
                ? `${n(journeys.length - pendingJourneys)} ${de ? "von" : "of"} ${n(journeys.length)} ${de ? "synchronisiert" : "synced"}`
                : `✓ ${de ? "Abgeschlossen" : "Completed"} · ${n(journeys.length)} ${de ? "von" : "of"} ${n(journeys.length)}`}
            </Box>
          </Stack>
          {journeys.map((j) => (
            <Stack key={j.id} direction={{ xs: "column", sm: "row" }} gap={{ xs: 0, sm: 1 }} sx={{ mt: 0.5, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600} noWrap sx={{ minWidth: 0, flex: 1 }}>{j.synced ? "✓" : "…"} {j.name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                {j.synced
                  ? `${n(j.started ?? 0)} ${de ? "gestartet" : "started"} · ${n(j.completed ?? 0)} ${de ? "abgeschlossen" : "completed"}`
                  : de ? "Wartet auf die Zahlen aus deinem alten Tool" : "Waiting for the counts from your old tool"}
              </Typography>
            </Stack>
          ))}
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
            {de ? "Journey-Namen und Start-/Abschlusszahlen sind abgeschlossen. Der Import einzelner Nutzer mit Journey- oder Segmentverlauf läuft separat und wird oben angezeigt." : "Journey names and started/completed totals are complete. Importing individual users' journey or segment history is a separate process shown above."}
          </Typography>
        </Box>
      )}

      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.25 }}>
        {connectedAt ? `${de ? "Webhook verbunden" : "Webhook connected"}: ${formatUserDateTime(connectedAt)}` : ""}
        {syncStartedAt ? ` · ${de ? "Import gestartet" : "Import started"}: ${formatUserDateTime(syncStartedAt)}` : ""}
        {progress.sourceUserTotalExact === false ? ` · ${de ? "Gesamtzahl geschätzt" : "total is an estimate"}` : ""}
      </Typography>
    </Box>
  );
}
