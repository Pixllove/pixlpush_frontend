"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AddRounded, EmailRounded, GroupsRounded, RouteRounded } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  MenuItem,
  Select,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { audienceGroupsApi, lifecycleSegmentsApi, usersApi } from "@/lib/projects/api";
import type { UserProfile } from "@/types/project";

const t = (german: boolean, en: string, de: string) => (german ? de : en);

/** Segment, audience groups and email opt-in, changed by hand from the user page. */
export default function UserMembershipCard({ projectId, user, german }: { projectId: string; user: UserProfile; german: boolean }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState("");
  const [emailConfirm, setEmailConfirm] = useState<"subscribed" | "unsubscribed" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const segments = useQuery({ queryKey: ["projects", "lifecycle-segments", projectId], queryFn: () => lifecycleSegmentsApi.list(projectId) });
  const groups = useQuery({ queryKey: ["projects", "audience-groups", projectId], queryFn: () => audienceGroupsApi.list(projectId) });

  const mutation = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onMutate: () => setError(null),
    onSuccess: () => {
      // Profile + activity history, and group member counts.
      void queryClient.invalidateQueries({ queryKey: ["projects", "users", projectId, user.id] });
      void queryClient.invalidateQueries({ queryKey: ["projects", "audience-groups", projectId] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : t(german, "Something went wrong. Please try again.", "Etwas ist schiefgelaufen. Bitte erneut versuchen.")),
  });
  const busy = mutation.isPending;

  const segmentValue = user.lifecycleSegmentPinned ? user.lifecycleSegment?.id ?? "none" : "auto";
  const changeSegment = (value: string) =>
    mutation.mutate(() => usersApi.setSegment(projectId, user.id, value === "auto" ? { automatic: true } : { segmentId: value === "none" ? null : value }));

  const joined = new Set((user.audienceGroups ?? []).map((g) => g.id));
  // Groups with conditions pick their members themselves, so only groups without conditions can be chosen.
  const groupChoices = (groups.data ?? []).filter((g) => !joined.has(g.id));
  const addToGroup = () =>
    mutation.mutate(() => usersApi.addToGroup(projectId, user.id, { groupId: picked }), { onSuccess: () => setPicked("") });

  const status = user.emailStatus;
  const confirmEmail = () => {
    if (!emailConfirm) return;
    mutation.mutate(() => usersApi.setEmailStatus(projectId, user.id, emailConfirm), { onSettled: () => setEmailConfirm(null) });
  };

  return (
    <Card className="group-section-card user-engagement-card">
      <Typography variant="h3">{t(german, "Segment, groups & email", "Segment, Gruppen & E-Mail")}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {t(german, "Choose where this person belongs and whether they receive emails.", "Lege fest, wo diese Person dazugehört und ob sie E-Mails erhält.")}
      </Typography>
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Row icon={RouteRounded} title={t(german, "Lifecycle segment", "Lifecycle-Segment")}>
        <Select size="small" value={segmentValue} disabled={busy || segments.isLoading} onChange={(e) => changeSegment(String(e.target.value))} sx={{ minWidth: 260 }}>
          <MenuItem value="auto">
            {t(german, "Automatic", "Automatisch")}
            {!user.lifecycleSegmentPinned && user.lifecycleSegment ? ` (${user.lifecycleSegment.name})` : ""}
          </MenuItem>
          {(segments.data ?? []).map((s) => (
            <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
          ))}
          <MenuItem value="none">{t(german, "No segment", "Kein Segment")}</MenuItem>
        </Select>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
          {user.lifecycleSegmentPinned
            ? t(german, "Set by hand. This person stays here until you pick “Automatic” again.", "Manuell gesetzt. Die Person bleibt hier, bis du wieder „Automatisch“ wählst.")
            : t(german, "PixlPush moves this person between segments based on what they do.", "PixlPush ordnet diese Person anhand ihrer Aktivität automatisch zu.")}
        </Typography>
      </Row>

      <Row icon={GroupsRounded} title={t(german, "Audience groups", "Zielgruppen")}>
        <Stack direction="row" gap={0.8} flexWrap="wrap" alignItems="center">
          {(user.audienceGroups ?? []).map((g) =>
            g.manual ? (
              <Chip key={g.id} label={g.name} size="small" disabled={busy} onDelete={() => mutation.mutate(() => usersApi.removeFromGroup(projectId, user.id, g.id))} />
            ) : (
              <Tooltip key={g.id} title={t(german, "Added automatically by this group's conditions. Edit the group to change who is in it.", "Automatisch über die Bedingungen der Gruppe hinzugefügt. Bearbeite die Gruppe, um das zu ändern.")}>
                <Chip label={`${g.name} · ${t(german, "automatic", "automatisch")}`} size="small" variant="outlined" />
              </Tooltip>
            ),
          )}
          {!user.audienceGroups?.length && (
            <Typography fontSize="var(--fs-12)" color="text.secondary">{t(german, "Not in any group yet.", "Noch in keiner Gruppe.")}</Typography>
          )}
        </Stack>
        <Stack direction="row" gap={1} alignItems="center" sx={{ mt: 1.2 }} flexWrap="wrap">
          <Select
            size="small"
            displayEmpty
            value={picked}
            disabled={busy || groups.isLoading}
            onChange={(e) => setPicked(String(e.target.value))}
            sx={{ minWidth: 260 }}
          >
            <MenuItem value="" disabled>{t(german, "Select a group", "Gruppe auswählen")}</MenuItem>
            {groupChoices.map((g) => (
              <MenuItem key={g.id} value={g.id} disabled={g.rules !== null}>
                {g.name}
                {g.rules !== null && ` · ${t(german, "automatic, fills by its rules", "automatisch, über Regeln")}`}
              </MenuItem>
            ))}
            {!groupChoices.length && <MenuItem value="" disabled>{t(german, "No more groups to add", "Keine weiteren Gruppen")}</MenuItem>}
          </Select>
          <Button variant="contained" size="small" startIcon={<AddRounded />} disabled={!picked || busy} onClick={addToGroup}>
            {t(german, "Add person to this group", "Person zu dieser Gruppe hinzufügen")}
          </Button>
        </Stack>
      </Row>

      <Row icon={EmailRounded} title={t(german, "Email", "E-Mail")}>
        {!user.email ? (
          <Typography fontSize="var(--fs-12)" color="text.secondary">{t(german, "This person has no email address.", "Diese Person hat keine E-Mail-Adresse.")}</Typography>
        ) : status === "subscribed" ? (
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Chip size="small" color="success" label={t(german, "Receives emails", "Erhält E-Mails")} />
            <Button size="small" color="error" variant="outlined" disabled={busy} onClick={() => setEmailConfirm("unsubscribed")}>
              {t(german, "Unsubscribe from emails", "Von E-Mails abmelden")}
            </Button>
          </Stack>
        ) : status === "unsubscribed" ? (
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Chip size="small" label={t(german, "Unsubscribed", "Abgemeldet")} />
            <Button size="small" variant="outlined" disabled={busy} onClick={() => setEmailConfirm("subscribed")}>
              {t(german, "Subscribe again", "Wieder anmelden")}
            </Button>
          </Stack>
        ) : (
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Chip size="small" color="warning" label={status === "bounced" ? t(german, "Address bounced", "Adresse unzustellbar") : t(german, "Marked as spam", "Als Spam markiert")} />
            <Typography fontSize="var(--fs-12)" color="text.secondary">
              {t(german, "Emails stay blocked to protect your sending reputation.", "E-Mails bleiben gesperrt, um deine Absender-Reputation zu schützen.")}
            </Typography>
          </Stack>
        )}
      </Row>

      <Dialog open={emailConfirm !== null} onClose={() => setEmailConfirm(null)} maxWidth="xs">
        <DialogTitle>
          {emailConfirm === "unsubscribed" ? t(german, "Unsubscribe from emails?", "Von E-Mails abmelden?") : t(german, "Subscribe to emails again?", "Wieder für E-Mails anmelden?")}
        </DialogTitle>
        <DialogContent>
          <DialogContentText fontSize="var(--fs-13)">
            {emailConfirm === "unsubscribed"
              ? t(german, `${user.email} will stop receiving emails from this project. You can turn emails back on later.`, `${user.email} erhält keine E-Mails mehr aus diesem Projekt. Du kannst das später rückgängig machen.`)
              : t(german, "Only do this if the person asked to receive your emails again.", "Mach das nur, wenn die Person ausdrücklich wieder E-Mails erhalten möchte.")}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEmailConfirm(null)}>{t(german, "Cancel", "Abbrechen")}</Button>
          <Button variant="contained" color={emailConfirm === "unsubscribed" ? "error" : "primary"} disabled={busy} onClick={confirmEmail}>
            {emailConfirm === "unsubscribed" ? t(german, "Unsubscribe", "Abmelden") : t(german, "Subscribe", "Anmelden")}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

function Row({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <>
      <Divider sx={{ my: 1.5 }} />
      <Box>
        <Stack direction="row" gap={0.7} alignItems="center" sx={{ mb: 1 }}>
          <Icon sx={{ fontSize: 15, color: "#6678ee" }} />
          <Typography fontWeight={600} fontSize="var(--fs-13)">{title}</Typography>
        </Stack>
        {children}
      </Box>
    </>
  );
}
