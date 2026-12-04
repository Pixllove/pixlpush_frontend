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
const ring = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0.45); }
  70% { box-shadow: 0 0 0 8px rgba(91, 33, 182, 0); }
  100% { box-shadow: 0 0 0 0 rgba(91, 33, 182, 0); }
`;
const shimmer = keyframes`
  0% { background-position: -200px 0; }
  100% { background-position: 200px 0; }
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
export default function ImportProgress({ progress, projectUsers, connectedAt, syncStartedAt, de }: {
  progress: Progress;
  /** Users already in this project: purchases and earlier syncs create users before their profile event arrives. */
  projectUsers?: number | null;
  connectedAt?: string | null;
  syncStartedAt?: string | null;
  de: boolean;
}) {
  const done = progress.phase === "complete";
  const total = progress.sourceUserTotal ?? null;
  // The feed counts profiles it has sent; users created earlier by purchase events are imported too.
  const sent = Math.max(progress.usersProcessed ?? 0, projectUsers ?? 0);
  const processed = total != null ? Math.min(total, sent) : sent;
  const percent = total ? Math.min(100, (processed / total) * 100) : done ? 100 : null;
  const step = stepOf(progress.phase);
  const eta = progress.estimatedSecondsRemaining;
  const finishAt = eta != null && eta > 0 ? new Date(Date.now() + eta * 1_000) : null;
  const usersDone = step > 1 || done;
  const n = (v: number) => v.toLocaleString(de ? "de-DE" : "en-US");

  return (
    <Box sx={{ mt: 1.5, p: { xs: 1.5, sm: 2 }, borderRadius: 2, border: "1px solid", borderColor: "rgba(91,33,182,0.18)", background: "linear-gradient(180deg, rgba(91,33,182,0.05), rgba(91,33,182,0.01))" }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
        <Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: done ? "#059669" : "#6d28d9", animation: done ? undefined : `${ring} 1.6s ease-out infinite` }} />
        <Typography fontWeight={700} fontSize="var(--fs-15)">
          {done ? (de ? "Erstimport abgeschlossen" : "First import complete") : de ? "Erstimport läuft" : "First import in progress"}
        </Typography>
        {!done && progress.phaseLabel && <Typography variant="body2" color="text.secondary" sx={{ ml: 0.5 }}>· {progress.phaseLabel}</Typography>}
      </Stack>

      {/* x of N users: N is counted on the customer's server */}
      <Stack direction="row" alignItems="baseline" gap={1} flexWrap="wrap">
        <Typography fontWeight={800} fontSize="var(--fs-24)" color="#5b21b6" sx={{ fontVariantNumeric: "tabular-nums" }}>{n(processed)}</Typography>
        <Typography fontWeight={600} fontSize="var(--fs-16)">
          {total != null ? `${de ? "von" : "of"} ${n(total)} ${de ? "Nutzern importiert" : "users imported"}` : de ? "Nutzer importiert" : "users imported"}
        </Typography>
        {percent != null && (
          <Box sx={{ ml: "auto", px: 1, py: 0.25, borderRadius: 999, bgcolor: "rgba(91,33,182,0.1)", color: "#5b21b6", fontWeight: 700, fontSize: "var(--fs-13)" }}>
            {percent.toFixed(1)}% {de ? "fertig" : "complete"}
          </Box>
        )}
      </Stack>
      {percent != null && (
        <Box sx={{ position: "relative", mt: 1 }}>
          <LinearProgress variant="determinate" value={percent} aria-label={de ? "Importfortschritt" : "Import progress"}
            sx={{ height: 10, borderRadius: 5, bgcolor: "rgba(91,33,182,0.12)", "& .MuiLinearProgress-bar": { borderRadius: 5, bgcolor: done ? "#059669" : "#5b21b6" } }} />
          {!done && <Box aria-hidden sx={{ position: "absolute", inset: 0, borderRadius: 5, pointerEvents: "none", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)", backgroundSize: "200px 100%", backgroundRepeat: "no-repeat", animation: `${shimmer} 1.8s linear infinite` }} />}
        </Box>
      )}

      {/* Time remaining from the measured speed */}
      {!done && (
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mt: 1.25, p: 1, borderRadius: 1.5, bgcolor: "rgba(91,33,182,0.06)" }}>
          <Typography fontWeight={700} fontSize="var(--fs-15)" sx={{ animation: eta == null ? `${blink} 1.4s ease-in-out infinite` : undefined }}>
            {usersDone
              ? de ? "Nutzer fertig – Verlauf wird importiert" : "Users done – importing history"
              : eta == null
                ? de ? "Restzeit wird berechnet…" : "Calculating time remaining…"
                : `${roughDuration(eta, de)} ${de ? "verbleibend" : "remaining"}`}
          </Typography>
          {!usersDone && eta != null && <Box sx={{ px: 0.75, borderRadius: 999, border: "1px solid", borderColor: "divider", fontSize: "var(--fs-12)", color: "text.secondary" }}>{de ? "Schätzung" : "Approximate"}</Box>}
          {!usersDone && finishAt && (
            <Typography variant="body2" color="text.secondary">
              {de ? "Fertig ca." : "Done around"} {formatUserDateTime(finishAt)}
            </Typography>
          )}
          {progress.usersPerMinute ? (
            <Typography variant="body2" color="text.secondary" sx={{ ml: { sm: "auto" } }}>
              {n(Math.round(progress.usersPerMinute))} {de ? "Nutzer/Min." : "users/min"}
            </Typography>
          ) : null}
        </Stack>
      )}

      {/* Stages: definitions first (no user data), then users, then user-linked history */}
      <Stack component="ol" sx={{ listStyle: "none", p: 0, m: 0, mt: 1.5 }} gap={0.75}>
        {STEPS.map((s, i) => {
          // A stage the feed never reported (e.g. this server has no templates) was skipped, not imported.
          const skipped = i < step && progress.phasesSeen != null && !s.phases.some((p) => progress.phasesSeen!.includes(p));
          const state = skipped ? "skipped" : done || i < step ? "done" : i === step ? "current" : "waiting";
          return (
            <Stack component="li" key={s.key} direction="row" alignItems="center" gap={1}>
              <Box sx={{
                width: 18, height: 18, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700,
                bgcolor: state === "skipped" ? "action.disabledBackground" : state === "done" ? "#059669" : state === "current" ? "#5b21b6" : "transparent",
                color: state === "waiting" || state === "skipped" ? "text.disabled" : "#fff",
                border: state === "waiting" ? "1.5px solid" : "none", borderColor: "divider",
                animation: state === "current" ? `${ring} 1.6s ease-out infinite` : undefined,
              }}>{state === "done" ? "✓" : state === "skipped" ? "–" : i + 1}</Box>
              <Typography variant="body2" fontWeight={state === "current" ? 700 : 500} color={state === "waiting" || state === "skipped" ? "text.disabled" : "text.primary"}>
                {de ? s.de : s.en}
                {state === "skipped" ? ` · ${de ? "nicht auf deinem Server, übersprungen" : "none on your server, skipped"}` : ""}
                {s.key === "users" && total != null && state === "current" ? ` · ${n(processed)} / ${n(total)}` : ""}
              </Typography>
            </Stack>
          );
        })}
      </Stack>

      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.25 }}>
        {connectedAt ? `${de ? "Webhook verbunden" : "Webhook connected"}: ${formatUserDateTime(connectedAt)}` : ""}
        {syncStartedAt ? ` · ${de ? "Import gestartet" : "Import started"}: ${formatUserDateTime(syncStartedAt)}` : ""}
        {progress.sourceUserTotalExact === false ? ` · ${de ? "Gesamtzahl geschätzt" : "total is an estimate"}` : ""}
      </Typography>
    </Box>
  );
}
