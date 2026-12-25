"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CallSplitRounded,
  CloseRounded,
  EmailRounded,
  ExpandLessRounded,
  ExpandMoreRounded,
  GroupRounded,
  NotificationsActiveRounded,
  ReplayRounded,
  SettingsRounded,
  TimerRounded,
  TimelineRounded,
} from "@mui/icons-material";
import { Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/projects/api";
import type { UserJourney, UserJourneyStep } from "@/types/project";
import { formatUserDateTime } from "@/lib/timezone";

const t = (german: boolean, en: string, de: string) => (german ? de : en);
type Tone = "success" | "info" | "warning" | "default" | "error" | "primary";

// The journey builder's own titles and icons, so a step reads the same here as on the canvas.
const STEP: Record<string, { en: string; de: string; icon: typeof TimelineRounded }> = {
  push: { en: "Mobile Push", de: "Mobile Push", icon: NotificationsActiveRounded },
  web_notification: { en: "Web Push", de: "Web Push", icon: NotificationsActiveRounded },
  email: { en: "Email", de: "E-Mail", icon: EmailRounded },
  delay: { en: "Wait", de: "Warten", icon: TimerRounded },
  condition: { en: "Condition", de: "Bedingung", icon: CallSplitRounded },
  event: { en: "Event", de: "Ereignis", icon: CallSplitRounded },
  repeat: { en: "Repeat same journey", de: "Journey wiederholen", icon: ReplayRounded },
  abtest: { en: "A/B test", de: "A/B-Test", icon: CallSplitRounded },
  exit: { en: "Exit", de: "Ausstieg", icon: CloseRounded },
};
const stepInfo = (s: { type: string; block?: string | null }) => STEP[s.block === "web_notification" || s.block === "event" ? s.block : s.type] ?? { en: s.type, de: s.type, icon: SettingsRounded };

const ERRORS: Record<string, [string, string]> = {
  no_active_push_subscription: ["no phone could receive push at that time", "kein Handy konnte zu dem Zeitpunkt Push empfangen"],
  fcm_unregistered: ["the phone no longer accepts this app's notifications (usually the app was uninstalled or reset)", "das Handy nimmt keine Benachrichtigungen dieser App mehr an (meist wurde die App gelöscht oder zurückgesetzt)"],
  fcm_third_party_auth_error: ["push provider rejected the credentials", "Push-Anbieter hat die Zugangsdaten abgelehnt"],
  already_in_old_tool: ["already went through this journey in your old tool", "hat diese Journey im alten Tool schon durchlaufen"],
  left_audience: ["their segment changed", "ihr Segment hat sich geändert"],
  removed_by_hand: ["removed by hand", "manuell entfernt"],
  user_deleted: ["the account was deleted", "das Konto wurde gelöscht"],
  migration_drain: ["canceled when the journey was switched", "beim Umstellen der Journey abgebrochen"],
  migration_rollback: ["canceled when the journey was switched back", "beim Zurückstellen abgebrochen"],
};
const reason = (error: string | null, german: boolean) => (error ? (ERRORS[error] ? t(german, ...ERRORS[error]) : error) : "");
/** An activity's error or reason in plain words: the API sends the code with spaces ("fcm unregistered"). Unknown text stays as it is. */
export const plainReason = (value: string, german: boolean) => {
  const known = ERRORS[value.replace(/ /g, "_")];
  if (!known) return value;
  const text = t(german, ...known);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

type PushSub = { active?: boolean; permission: string | null; invalidatedAt?: string | null };
/** Why push can't reach someone: now, or at the time a push step was skipped. The newest lost device decides. */
export function pushBlock(subs: PushSub[] | undefined, at?: string | null): { why: "off" | "removed" | "none" | "unknown"; since?: string } {
  if (!subs?.length) return { why: "none" };
  const lost = subs
    .flatMap((sub) => (!sub.active && sub.invalidatedAt && (!at || sub.invalidatedAt <= at) ? [{ since: sub.invalidatedAt, permission: sub.permission }] : []))
    .sort((x, y) => y.since.localeCompare(x.since))[0];
  if (!lost) return { why: "unknown" };
  return { why: /denied|blocked|off/i.test(lost.permission ?? "") ? "off" : "removed", since: lost.since };
}
const PUSH_BLOCK: Record<"off" | "removed" | "none" | "unknown", { chip: [string, string]; step: [string, string] }> = {
  off: { chip: ["Notifications turned off", "Benachrichtigungen aus"], step: ["notifications are turned off on the phone", "Benachrichtigungen sind am Handy aus"] },
  removed: { chip: ["App removed or reset", "App entfernt oder zurückgesetzt"], step: ["the app was removed or reset on the phone", "die App wurde am Handy entfernt oder zurückgesetzt"] },
  none: { chip: ["No phone registered yet", "Noch kein Handy registriert"], step: ["no phone is registered for push yet", "noch kein Handy für Push registriert"] },
  unknown: { chip: ["Can't receive push", "Kein Push möglich"], step: ERRORS.no_active_push_subscription },
};

/** Where the user is in a journey, in words a customer understands, and the chip colour for it. */
export function journeyState(j: UserJourney, german: boolean): { label: string; color: Tone } {
  if (j.status === "staged") return { label: t(german, "Joining from your old tool", "Wird aus dem alten Tool übernommen"), color: "info" };
  if (j.status === "completed") return { label: t(german, "Completed", "Abgeschlossen"), color: "default" };
  if (j.status === "failed") return { label: t(german, "Stopped by an error", "Wegen Fehler gestoppt"), color: "error" };
  if (j.status === "exited")
    return { label: j.exitReason ? `${t(german, "Left", "Verlassen")}: ${reason(j.exitReason, german)}` : t(german, "Left the journey", "Journey verlassen"), color: "default" };
  if (j.journeyStatus === "paused") return { label: t(german, "In journey · journey paused", "In der Journey · Journey pausiert"), color: "warning" };
  if (j.step?.type === "delay" && j.nextRunAt && new Date(j.nextRunAt) > new Date())
    return { label: t(german, `Waiting until ${formatUserDateTime(j.nextRunAt)}`, `Wartet bis ${formatUserDateTime(j.nextRunAt)}`), color: "success" };
  return { label: t(german, "In journey", "In der Journey"), color: "success" };
}

export const journeyLink = (j: { journeyId: string }, stepKey?: string | null) =>
  `/dashboard/journeys/builder?id=${encodeURIComponent(j.journeyId)}${stepKey ? `&step=${encodeURIComponent(stepKey)}` : ""}`;

/** One step's chip: where the user is, or what happened to them there (sent, failed, skipped…). */
function stepChip(s: UserJourneyStep, j: UserJourney, german: boolean): { label: string; color: Tone; variant?: "outlined" } {
  if (s.state === "here") {
    if (j.status === "completed") return { label: t(german, "Finished here", "Hier abgeschlossen"), color: "default" };
    if (j.status === "exited") return { label: t(german, "Left here", "Hier ausgestiegen"), color: "default" };
    if (j.status === "failed") return { label: t(german, "Stopped here", "Hier gestoppt"), color: "error" };
    if (j.status === "staged") return { label: t(german, "Continues here", "Macht hier weiter"), color: "info" };
    return { label: t(german, "Here now", "Gerade hier"), color: "primary" };
  }
  const o = s.outcome;
  if (o) {
    const by = o.by === "old_tool" ? ` · ${t(german, "old tool", "altes Tool")}` : "";
    if (o.status === "sent") return { label: `${o.opened ? t(german, "Sent · opened", "Gesendet · geöffnet") : t(german, "Sent", "Gesendet")}${by}`, color: "success" };
    if (o.status === "failed") return { label: `${t(german, "Failed", "Fehlgeschlagen")}${by}`, color: "error" };
    if (o.status === "skipped") return { label: t(german, "Skipped", "Übersprungen"), color: "warning" };
    if (o.status === "canceled") return { label: t(german, "Canceled", "Abgebrochen"), color: "default" };
    return { label: t(german, "Sending…", "Wird gesendet…"), color: "info" };
  }
  if (s.state === "done") return { label: t(german, "Done", "Erledigt"), color: "success", variant: "outlined" };
  if (s.state === "next") return { label: t(german, "Ahead", "Noch offen"), color: "default", variant: "outlined" };
  return { label: t(german, "Not on their path", "Nicht auf ihrem Weg"), color: "default", variant: "outlined" };
}

function JourneyPath({ j, german, pushSubs }: { j: UserJourney; german: boolean; pushSubs?: PushSub[] }) {
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, mt: 1, p: 0 }}>
      <PathRow
        icon={GroupRounded}
        title={t(german, "Entrance Trigger", "Einstiegs-Trigger")}
        detail={`${t(german, "Entered", "Eingestiegen")} ${formatUserDateTime(j.enteredAt)}${j.entryNumber > 1 ? ` · ${t(german, "entry", "Einstieg")} ${j.entryNumber}` : ""}${j.fromOldTool ? ` · ${t(german, "moved from your old tool", "aus dem alten Tool übernommen")}` : ""}`}
        chip={{ label: t(german, "Entered", "Eingestiegen"), color: "success", variant: "outlined" }}
        dim={false}
        here={false}
        last={!j.path.length}
      />
      {j.path.map((s, i) => {
        const info = stepInfo(s);
        const chip = stepChip(s, j, german);
        const branch = s.branch ? `${s.branch === "yes" ? t(german, "Yes path", "Ja-Pfad") : t(german, "No path", "Nein-Pfad")} · ` : "";
        const detail = s.type === "delay" && s.detail
          ? t(german, `Pause for ${s.detail} before the next step.`, `Vor dem nächsten Schritt ${s.detail} pausieren.`)
          : s.type === "push" && s.detail
            ? (([title, ...body]) => `${t(german, "Title", "Titel")}: ${title}${body.length ? `\n${t(german, "Body", "Text")}: ${body.join("\n")}` : ""}`)(s.detail.split("\n"))
            : s.detail ?? "";
        const why = s.outcome && s.outcome.status !== "sent"
          ? s.outcome.error === "no_active_push_subscription" ? t(german, ...PUSH_BLOCK[pushBlock(pushSubs, s.outcome.at).why].step) : reason(s.outcome.error, german)
          : "";
        const when = s.outcome?.at ? formatUserDateTime(s.outcome.at) : "";
        const waiting = s.state === "here" && j.status === "active" && s.type === "delay" && j.nextRunAt ? t(german, `Moves on ${formatUserDateTime(j.nextRunAt)}`, `Geht weiter am ${formatUserDateTime(j.nextRunAt)}`) : "";
        return (
          <PathRow
            key={s.key}
            href={journeyLink(j, s.key)}
            icon={info.icon}
            title={`${branch}${s.title ?? t(german, info.en, info.de)}`}
            detail={[detail, [when, why, waiting].filter(Boolean).join(" · ")].filter(Boolean).join("\n")}
            chip={chip}
            dim={s.state === "next" || s.state === "skipped"}
            here={s.state === "here"}
            last={i === j.path.length - 1}
          />
        );
      })}
    </Box>
  );
}

function PathRow({ href, icon: Icon, title, detail, chip, dim, here, last }: {
  href?: string; icon: typeof TimelineRounded; title: string; detail: string; chip: { label: string; color: Tone; variant?: "outlined" }; dim: boolean; here: boolean; last: boolean;
}) {
  const body = (
    <Stack direction="row" gap={1.5} sx={{ position: "relative", pb: last ? 0 : 1.5, opacity: dim ? 0.6 : 1 }}>
      {/* the line down to the next step */}
      {!last && <Box aria-hidden sx={{ position: "absolute", left: 17, top: 38, bottom: 0, width: 2, bgcolor: "divider" }} />}
      <Box className="journey-block-icon" sx={{ flex: "none", ...(here ? { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 } : {}) }}><Icon /></Box>
      <Box sx={{ flex: 1, minWidth: 0, p: here ? 1 : 0, mt: here ? -1 : 0, borderRadius: 2, bgcolor: here ? "action.selected" : "transparent" }}>
        <Stack direction="row" gap={1} alignItems="flex-start" justifyContent="space-between" flexWrap="wrap">
          <Typography fontWeight={600} sx={{ minWidth: 0 }}>{title}</Typography>
          <Chip size="small" color={chip.color} variant={chip.variant ?? "filled"} label={chip.label} sx={{ maxWidth: "100%" }} />
        </Stack>
        {detail && (
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
            {detail}
          </Typography>
        )}
      </Box>
    </Stack>
  );
  return (
    <Box component="li">
      {href ? (
        <Box component={Link} href={href} sx={{ display: "block", color: "inherit", textDecoration: "none", borderRadius: 2, "&:hover .MuiTypography-root:first-of-type": { color: "primary.main" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }}>
          {body}
        </Box>
      ) : body}
    </Box>
  );
}

/**
 * The user's journeys: each one's steps as in the builder, the step they are on now highlighted, and per
 * message step whether it was sent (here or by the old tool), failed or not sent. A step opens the builder there.
 */
export default function UserJourneysCard({ projectId, userId, canEdit, journeys, german, pushSubs }: { projectId: string; userId: string; canEdit: boolean; journeys: UserJourney[]; german: boolean; pushSubs?: PushSub[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [removing, setRemoving] = useState<UserJourney | null>(null);
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (j: UserJourney) => usersApi.exitJourney(projectId, userId, j.journeyId),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: ["projects", "users", projectId, userId] });
    },
  });
  return (
    <Card className="group-section-card user-engagement-card">
      <Typography variant="h3">{t(german, "Journeys", "Journeys")}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {t(german, "Each journey this person is in, step by step: where they are right now and what was sent, failed or not sent. Click a step to open it in the journey.", "Jede Journey dieser Person, Schritt für Schritt: wo sie gerade ist und was gesendet wurde, fehlschlug oder nicht gesendet wurde. Klicke auf einen Schritt, um ihn in der Journey zu öffnen.")}
      </Typography>
      <Stack gap={1.5} sx={{ mt: 1.5 }}>
        {journeys.map((j) => {
          const state = journeyState(j, german);
          const expanded = open[j.journeyId] ?? (j.status === "active" || j.status === "staged");
          const failed = j.path.filter((s) => s.outcome?.status === "failed").length;
          const sent = j.path.filter((s) => s.outcome?.status === "sent").length;
          return (
            <Box key={j.journeyId} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5 }}>
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                <Box component={Link} href={journeyLink(j, j.step?.key)} sx={{ flex: 1, minWidth: 180, color: "inherit", textDecoration: "none", "&:hover": { color: "primary.main" } }}>
                  <Typography fontWeight={700} noWrap title={j.journeyName}>{j.journeyName}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {t(german, `${sent} sent`, `${sent} gesendet`)}
                    {failed ? ` · ${t(german, `${failed} failed`, `${failed} fehlgeschlagen`)}` : ""}
                    {j.step ? ` · ${t(german, "step", "Schritt")} ${j.step.position + 1} ${t(german, "of", "von")} ${j.path.length}` : ""}
                  </Typography>
                </Box>
                <Chip size="small" color={state.color} label={state.label} sx={{ maxWidth: "100%" }} />
                {!pushSubs?.some((sub) => sub.active) && (j.status === "active" || j.status === "staged") && j.path.some((st) => st.type === "push") && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label={t(german, ...PUSH_BLOCK[pushBlock(pushSubs).why].chip)}
                    title={t(german, "None of this person's devices can receive push right now, so push steps are skipped. They still move through the journey, and push works again once they open the app with notifications allowed.", "Kein Gerät dieser Person kann gerade Push empfangen, daher werden Push-Schritte übersprungen. Die Person läuft weiter durch die Journey, und Push geht wieder, sobald sie die App mit erlaubten Benachrichtigungen öffnet.")}
                    sx={{ maxWidth: "100%" }}
                  />
                )}
                {canEdit && (j.status === "active" || j.status === "staged") && (
                  <Button size="small" color="error" sx={{ minHeight: 44 }} onClick={() => { remove.reset(); setRemoving(j); }}>
                    {t(german, "Remove from journey", "Aus Journey entfernen")}
                  </Button>
                )}
                <Button
                  size="small"
                  onClick={() => setOpen((o) => ({ ...o, [j.journeyId]: !expanded }))}
                  endIcon={expanded ? <ExpandLessRounded /> : <ExpandMoreRounded />}
                  aria-expanded={expanded}
                  sx={{ minHeight: 44 }}
                >
                  {expanded ? t(german, "Hide steps", "Schritte ausblenden") : t(german, "Show steps", "Schritte zeigen")}
                </Button>
              </Stack>
              {expanded && <JourneyPath pushSubs={pushSubs} j={j} german={german} />}
            </Box>
          );
        })}
      </Stack>
      <Dialog open={removing !== null} onClose={() => !remove.isPending && setRemoving(null)} fullWidth maxWidth="sm">
        <DialogTitle>{t(german, "Remove from this journey?", "Aus dieser Journey entfernen?")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {removing && t(
              german,
              `This person leaves “${removing.journeyName}” now and gets none of its remaining messages. Messages already waiting to be sent are canceled. They will not enter it again unless the journey allows re-entry.`,
              `Diese Person verlässt „${removing.journeyName}“ jetzt und bekommt keine weiteren Nachrichten daraus. Bereits geplante Nachrichten werden abgebrochen. Sie steigt nicht erneut ein, außer die Journey erlaubt Wiedereinstieg.`,
            )}
          </Typography>
          {remove.error && <Alert severity="error" sx={{ mt: 2 }}>{remove.error instanceof Error ? remove.error.message : t(german, "Something went wrong. Please try again.", "Etwas ist schiefgelaufen. Bitte erneut versuchen.")}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={remove.isPending} onClick={() => setRemoving(null)}>{t(german, "Cancel", "Abbrechen")}</Button>
          <Button variant="contained" color="error" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
            {remove.isPending ? t(german, "Removing…", "Wird entfernt…") : t(german, "Remove", "Entfernen")}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
