"use client";

import { formatUserDateTime } from "@/lib/timezone";
import type { IntegrationSettings } from "@/types/project";
import { Box, LinearProgress, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import { useEffect, useRef } from "react";

type Progress = NonNullable<Extract<IntegrationSettings, { connected: true }>["syncProgress"]>;

const ring = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0.45); }
  70% { box-shadow: 0 0 0 8px rgba(91, 33, 182, 0); }
  100% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0); }
`;

/** "about 8 minutes", "about 12 hours", "about 2 days": rounded like an estimate, never falsely precise. */
export function roughDuration(seconds: number, de: boolean) {
  const unit = (n: number, en: string, deW: string) => `${de ? "ca." : "about"} ${n} ${de ? deW : en}${!de && n !== 1 ? "s" : ""}`;
  if (seconds < 90) return de ? "weniger als 2 Minuten" : "less than 2 minutes";
  if (seconds < 3_600) return unit(Math.round(seconds / 60), "minute", seconds < 120 ? "Minute" : "Minuten");
  if (seconds < 48 * 3_600) { const h = Math.round(seconds / 3_600); return unit(h, "hour", h === 1 ? "Stunde" : "Stunden"); }
  const d = Math.round(seconds / 86_400);
  return unit(d, "day", d === 1 ? "Tag" : "Tage");
}

type Status = "running" | "paused" | "limit" | "waiting" | "error";

/**
 * Sync progress, one layout for every customer (with or without journeys): "x of N users synced" counted on the
 * customer's server, users still to sync, speed and time left. Each user arrives with all their data, so the
 * user count is the whole story; there is no separate history stage to explain.
 */
/** Speed measured from the real synced count on screen: users per minute and when the count last went up. */
export type Measured = { perMinute: number | null; lastMovedAt: number | null };

/** Samples of the synced count over the last 5 minutes -> users per minute (needs 20 s of data). */
export function measure(samples: Array<{ t: number; n: number }>): Measured {
  const last = samples[samples.length - 1];
  if (!last) return { perMinute: null, lastMovedAt: null };
  let lastMovedAt: number | null = null;
  for (let i = samples.length - 1; i > 0; i--) if (samples[i]!.n > samples[i - 1]!.n) { lastMovedAt = samples[i]!.t; break; }
  const first = samples[0]!;
  const span = last.t - first.t;
  return { perMinute: span >= 20_000 && last.n > first.n ? ((last.n - first.n) / span) * 60_000 : null, lastMovedAt };
}

export function progressNumbers(progress: Progress, status: Status, now = Date.now(), inProject?: number | null, measured?: Measured) {
  const done = progress.phase === "complete";
  const total = progress.sourceUserTotal ?? null;
  // Exact: the users already in PixlPush, never below the feed's own count.
  const reported = Math.max(progress.usersProcessed ?? 0, inProject ?? 0);
  const synced = done && total != null ? total : total != null ? Math.min(total, reported) : reported;
  const remaining = total != null ? Math.max(0, total - synced) : null;
  const percent = total ? (done ? 100 : Math.min(99.9, Math.floor((synced / total) * 1000) / 10)) : done ? 100 : null;
  // The user count has not gone up for 3 minutes (sampledAt moves only when it does): the feed is reading
  // older data, or the worker is down. Never show a frozen speed or time left then.
  const fed = progress.sampledAt ?? progress.updatedAt;
  const moves = [fed ? Date.parse(fed) : null, measured?.lastMovedAt ?? null].filter((x): x is number => x != null && Number.isFinite(x));
  const stalled = moves.length > 0 && now - Math.max(...moves) > 180_000;
  // Time left and users per minute stay on screen for the whole run: while the count waits on older data
  // (stalled), the last measured speed is shown rather than nothing.
  const running = status === "running" && !done;
  // The count on screen first (exact), else the feed's own measured speed.
  const speed = (stalled ? null : measured?.perMinute) ?? progress.usersPerMinute ?? measured?.perMinute ?? null;
  const perMinute = running && speed ? Math.max(1, Math.round(speed)) : null;
  // Our measured speed first; the feed's own estimate only until there is one.
  // A time-ordered pass (and every Sync now pass): the server times it by how fast the feed's event time
  // approaches the pass start (feedRate), because its user count barely moves.
  const feedEta = status === "running" && progress.feedRate ? progress.estimatedSecondsRemaining ?? null : null;
  const eta = feedEta != null && (done || remaining === 0 || !perMinute) ? feedEta
    : !running || remaining === 0 ? null
    : perMinute && remaining != null ? Math.ceil((remaining / perMinute) * 60)
    : progress.estimatedSecondsRemaining ?? null;
  const finishAt = eta != null && eta > 0 ? new Date(now + eta * 1_000) : null;
  // While a pass reads only changes (every user is already in), the bar follows how far the feed has read
  // toward the time the pass started, so it keeps moving instead of sitting at 100%.
  const catchingUp = status === "running" && (done || remaining === 0) && progress.feedPercent != null && progress.feedRate != null;
  return { done, total, synced, remaining, percent: catchingUp ? progress.feedPercent! : percent, perMinute, eta, finishAt, stalled, catchingUp };
}

export default function ImportProgress({ progress, projectUsers, connectedAt, syncStartedAt, de, journeys, status }: {
  progress: Progress;
  /** Kept for callers; the count shown is the customer's server's own. */
  projectUsers?: number | null;
  connectedAt?: string | null;
  syncStartedAt?: string | null;
  de: boolean;
  /** No journeys on the customer's server: users come with their profile, devices and purchases only. */
  usersOnly?: boolean;
  /** Imported journeys and whether the old tool's own counts have arrived. */
  journeys?: Array<{ id: string; name: string; synced: boolean; started: number | null; completed: number | null }>;
  status: Status;
}) {
  // Keep 5 minutes of the synced count (polled every few seconds) to measure the real speed.
  const samples = useRef<Array<{ t: number; n: number }>>([]);
  // Only the users really in PixlPush: it rises smoothly. The feed's own counter can jump (an older feed reports
  // users by time), and mixing the two read a one-off jump as hundreds of thousands of users a minute.
  const count = projectUsers ?? null;
  useEffect(() => {
    if (count == null) return;
    const t = Date.now();
    const kept = samples.current.filter((x) => t - x.t <= 300_000);
    if (kept[kept.length - 1]?.n !== count) kept.push({ t, n: count });
    samples.current = kept;
  }, [count]);
  const { done, total, synced, remaining, percent, perMinute, eta, finishAt, stalled, catchingUp } = progressNumbers(progress, status, Date.now(), projectUsers, measure(samples.current));
  const n = (v: number) => v.toLocaleString(de ? "de-DE" : "en-US");
  const running = status === "running" && !done;
  // A Sync now pass after the import: the last counts stay on screen while the server is checked again.
  const checking = done && status === "running";
  const title = checking ? (de ? "Neue und geänderte Nutzer werden geholt…" : "Getting new and changed users…")
    : done ? (de ? "Alle Nutzer abgeglichen" : "All users synced")
    : status === "paused" ? (de ? "Abgleich pausiert" : "Sync paused")
    : status === "limit" ? (de ? "Abgleich am Tariflimit pausiert" : "Sync paused at plan limit")
    : status === "error" ? (de ? "Abgleich angehalten" : "Sync stopped")
    : status === "waiting" ? (de ? "Wartet auf den nächsten Abgleich" : "Waiting for the next sync")
    : de ? "Nutzer werden abgeglichen" : "Syncing users";
  const timeText = (done || remaining === 0) && status === "running" && eta != null && eta > 0
    // Not a restart: a Sync now pass reads only what changed since the previous pass started.
    ? `${de ? "Neueste Änderungen werden geholt" : "Getting the latest changes"}${progress.feedFrom ? ` ${de ? "seit" : "since"} ${formatUserDateTime(progress.feedFrom)}` : ""} · ${roughDuration(eta, de)} ${de ? "verbleibend" : "remaining"}`
    : done ? null
    : status === "paused" ? (de ? "Pausiert. „Jetzt abgleichen“ setzt hier fort." : "Paused. Sync now continues from here.")
    : status === "limit" ? (de ? "Tariflimit erreicht. Upgrade, um fortzufahren." : "Plan limit reached. Upgrade to continue.")
    : status === "error" ? (de ? "Nach einem Fehler angehalten. Erneut versuchen, um fortzufahren." : "Stopped after an error. Retry to continue.")
    : status === "waiting" ? (de ? "Wartet auf den nächsten Abgleich." : "Waiting for the next sync.")
    : remaining === 0 ? (de ? "Alle Nutzer da. Letzte Änderungen werden abgeholt…" : "All users are in. Getting the latest changes…")
    : eta != null && eta > 0 ? `${roughDuration(eta, de)} ${de ? "verbleibend" : "remaining"}${stalled ? (de ? " · ältere Daten werden gelesen" : " · reading older data") : ""}`
    : stalled ? (de ? "Ältere Daten werden gelesen. Die Zahl steigt, sobald neue Nutzer kommen." : "Reading older data from your server. The count goes up when it reaches new users.")
    : de ? "Restzeit wird berechnet…" : "Calculating time remaining…";

  return (
    <Box sx={{ mt: 1.5, p: { xs: 1.5, sm: 2 }, borderRadius: 2, border: "1px solid", borderColor: "rgba(91,33,182,0.18)", background: "linear-gradient(180deg, rgba(91,33,182,0.05), rgba(91,33,182,0.01))" }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
        <Box sx={{ width: 9, height: 9, borderRadius: "50%", flexShrink: 0, bgcolor: done && !checking ? "#059669" : running || checking ? "#6d28d9" : "#64748b", animation: running || checking ? `${ring} 1.6s ease-out infinite` : undefined, "@media (prefers-reduced-motion: reduce)": { animation: "none" } }} />
        <Typography fontWeight={700} fontSize="var(--fs-15)">{title}</Typography>
      </Stack>

      {/* x of N users: N is counted on the customer's server */}
      <Stack direction="row" alignItems="baseline" gap={1} flexWrap="wrap">
        <Typography fontWeight={800} fontSize="var(--fs-24)" color="#5b21b6" sx={{ fontVariantNumeric: "tabular-nums" }}>{n(synced)}</Typography>
        <Typography fontWeight={600} fontSize="var(--fs-16)">
          {total != null ? `${de ? "von" : "of"} ${n(total)} ${de ? "Nutzern abgeglichen" : "users synced"}` : de ? "Nutzer abgeglichen" : "users synced"}
        </Typography>
        {percent != null && (
          <Box sx={{ ml: "auto", px: 1, py: 0.25, borderRadius: 999, bgcolor: done && !catchingUp ? "rgba(5,150,105,0.12)" : "rgba(91,33,182,0.1)", color: done && !catchingUp ? "#047857" : "#5b21b6", fontWeight: 700, fontSize: "var(--fs-13)", fontVariantNumeric: "tabular-nums" }}>
            {percent.toFixed(1)}% {catchingUp ? (de ? "der neuesten Änderungen" : "of latest changes") : de ? "fertig" : "complete"}
          </Box>
        )}
      </Stack>
      <LinearProgress variant={percent != null ? "determinate" : "indeterminate"} value={percent ?? 0} aria-label={de ? "Abgleichfortschritt" : "Sync progress"}
        sx={{ mt: 1, height: 10, borderRadius: 5, bgcolor: "rgba(91,33,182,0.12)", "& .MuiLinearProgress-bar": { borderRadius: 5, bgcolor: done && !catchingUp ? "#059669" : "#5b21b6" } }} />

      {/* One row: time left, when it finishes, how many still to sync, speed. */}
      {timeText && (
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mt: 1.25, p: 1, borderRadius: 1.5, bgcolor: "rgba(91,33,182,0.06)" }}>
          <Typography fontWeight={700} fontSize="var(--fs-15)">{timeText}</Typography>
          {running && eta != null && eta > 0 && <Box sx={{ px: 0.75, borderRadius: 999, border: "1px solid", borderColor: "divider", fontSize: "var(--fs-12)", color: "text.secondary" }}>{de ? "Schätzung" : "Approximate"}</Box>}
          {running && finishAt && <Typography variant="body2" color="text.secondary">{de ? "Fertig ca." : "Done around"} {formatUserDateTime(finishAt)}</Typography>}
          {/* Counts new users only: once every user is in, the catch-up updates existing ones, so it would read ~0. */}
          {perMinute && remaining !== 0 ? <Typography variant="body2" fontWeight={600} color="#5b21b6" sx={{ ml: { sm: "auto" } }}>{n(perMinute)} {de ? "Nutzer/Min." : "users/min"}</Typography> : null}
        </Stack>
      )}

      {/* Customers with journeys: each journey's own started / completed totals from their server. */}
      {journeys && journeys.length > 0 && (
        <Box sx={{ mt: 1.25, p: 1.25, borderRadius: 1.5, bgcolor: "rgba(91,33,182,0.06)" }}>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Typography fontWeight={700}>{de ? "Journeys" : "Journeys"}</Typography>
            <Box sx={{ px: 1, py: 0.25, borderRadius: 999, bgcolor: "rgba(5,150,105,0.12)", color: "#047857", fontWeight: 700, fontSize: "var(--fs-13)" }}>
              {n(journeys.filter((j) => j.synced).length)} {de ? "von" : "of"} {n(journeys.length)} {de ? "abgeglichen" : "synced"}
            </Box>
          </Stack>
          {journeys.map((j) => (
            <Stack key={j.id} direction={{ xs: "column", sm: "row" }} gap={{ xs: 0, sm: 1 }} sx={{ mt: 0.5, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600} noWrap sx={{ minWidth: 0, flex: 1 }}>{j.synced ? "✓" : "…"} {j.name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                {j.synced ? `${n(j.started ?? 0)} ${de ? "gestartet" : "started"} · ${n(j.completed ?? 0)} ${de ? "abgeschlossen" : "completed"}` : de ? "Zahlen folgen" : "Counts on the way"}
              </Typography>
            </Stack>
          ))}
        </Box>
      )}

      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.25 }}>
        {connectedAt ? `${de ? "Webhook verbunden" : "Webhook connected"}: ${formatUserDateTime(connectedAt)}` : ""}
        {syncStartedAt ? ` · ${de ? "Abgleich gestartet" : "Sync started"}: ${formatUserDateTime(syncStartedAt)}` : ""}
      </Typography>
    </Box>
  );
}
