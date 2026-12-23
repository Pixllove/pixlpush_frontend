"use client";

import Link from "next/link";
import { ChevronRightRounded, EmailRounded, ExitToAppRounded, NotificationsActiveRounded, TimerRounded, TimelineRounded } from "@mui/icons-material";
import { Box, Card, Chip, Stack, Typography } from "@mui/material";
import type { UserJourney } from "@/types/project";
import { formatUserDateTime } from "@/lib/timezone";

const t = (german: boolean, en: string, de: string) => (german ? de : en);

const STEP: Record<string, [en: string, de: string]> = {
  push: ["Mobile Push", "Mobile Push"],
  email: ["Email", "E-Mail"],
  delay: ["Wait", "Warten"],
  condition: ["Condition", "Bedingung"],
  exit: ["Exit", "Ausstieg"],
  repeat: ["Repeat", "Wiederholen"],
  abtest: ["A/B test", "A/B-Test"],
};
const ICON: Record<string, typeof TimelineRounded> = { push: NotificationsActiveRounded, email: EmailRounded, delay: TimerRounded, exit: ExitToAppRounded };

/** Where the user is in a journey, in words a customer understands, and the chip colour for it. */
export function journeyState(j: UserJourney, german: boolean): { label: string; color: "success" | "info" | "warning" | "default" | "error" } {
  if (j.status === "staged") return { label: t(german, "Joining from your old tool", "Wird aus dem alten Tool übernommen"), color: "info" };
  if (j.status === "completed") return { label: t(german, "Completed", "Abgeschlossen"), color: "default" };
  if (j.status === "failed") return { label: t(german, "Stopped by an error", "Wegen Fehler gestoppt"), color: "error" };
  if (j.status === "exited")
    return {
      label: j.exitReason === "already_in_old_tool"
        ? t(german, "Left: already went through it in your old tool", "Verlassen: im alten Tool schon durchlaufen")
        : t(german, "Left the journey", "Journey verlassen"),
      color: "default",
    };
  if (j.journeyStatus === "paused") return { label: t(german, "In journey · journey paused", "In der Journey · Journey pausiert"), color: "warning" };
  if (j.step?.type === "delay" && j.nextRunAt && new Date(j.nextRunAt) > new Date())
    return { label: t(german, `Waiting until ${formatUserDateTime(j.nextRunAt)}`, `Wartet bis ${formatUserDateTime(j.nextRunAt)}`), color: "success" };
  return { label: t(german, "In journey", "In der Journey"), color: "success" };
}

export const journeyLink = (j: UserJourney) =>
  `/dashboard/journeys/builder?id=${encodeURIComponent(j.journeyId)}${j.step ? `&step=${encodeURIComponent(j.step.key)}` : ""}`;

/** The user's journeys, each at the step they are on (or finished at); a click opens that step in the builder. */
export default function UserJourneysCard({ journeys, german }: { journeys: UserJourney[]; german: boolean }) {
  return (
    <Card className="group-section-card user-engagement-card">
      <Typography variant="h3">{t(german, "Journeys", "Journeys")}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {t(german, "Which journeys this person is in and the step they are on. Click one to open it at that step.", "In welchen Journeys diese Person ist und an welchem Schritt. Klicke, um sie an diesem Schritt zu öffnen.")}
      </Typography>
      <Stack gap={1} sx={{ mt: 1.5 }}>
        {journeys.map((j) => {
          const state = journeyState(j, german);
          const Icon = (j.step && ICON[j.step.type]) || TimelineRounded;
          const stepName = j.step ? t(german, STEP[j.step.type]?.[0] ?? j.step.type, STEP[j.step.type]?.[1] ?? j.step.type) : null;
          return (
            <Box
              key={j.journeyId}
              component={Link}
              href={journeyLink(j)}
              sx={{
                display: "flex", alignItems: "center", gap: 1.5, p: 1.5, minHeight: 44, borderRadius: 2, border: 1, borderColor: "divider",
                color: "inherit", textDecoration: "none", "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
              }}
            >
              <Box className="journey-block-icon" sx={{ flex: "none" }}><Icon /></Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontWeight={600} noWrap title={j.journeyName}>{j.journeyName}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)" noWrap>
                  {stepName
                    ? `${t(german, "Step", "Schritt")} ${j.step!.position + 1} · ${stepName}${j.step!.title ? `: ${j.step!.title}` : ""}`
                    : t(german, "No current step", "Kein aktueller Schritt")}
                  {` · ${t(german, "entered", "eingestiegen")} ${formatUserDateTime(j.enteredAt)}`}
                  {j.fromOldTool ? ` · ${t(german, "moved from your old tool", "aus dem alten Tool übernommen")}` : ""}
                </Typography>
              </Box>
              <Chip size="small" color={state.color} label={state.label} sx={{ flex: "none", maxWidth: { xs: 140, sm: 320 } }} />
              <ChevronRightRounded color="action" sx={{ flex: "none" }} />
            </Box>
          );
        })}
      </Stack>
    </Card>
  );
}
