"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, AlertTitle, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { dataSyncApi } from "@/lib/projects/api";
import { formatUserDateTime } from "@/lib/timezone";

type Props = {
  projectId: string;
  de: boolean;
  canControl: boolean;
  /** Import done and the old tool has journeys that were not switched yet. */
  offer: boolean;
  journeySwitch?: { id: string; sourceWatermark: string | null } | null;
  switchedRun?: { id: string; cutoverAt: string | null } | null;
  onChanged: () => unknown;
};

const errorText = (error: unknown) => (error as { message?: string })?.message ?? "Something went wrong. Please try again.";

/**
 * "Switch journeys to PixlPush": one press pauses the journeys on the customer's server, reads the last
 * changes up to that moment, and resumes them in PixlPush with each user at their step. "Switch back"
 * pauses them in PixlPush and resumes them on the customer's server.
 */
export default function JourneySwitch({ projectId, de, canControl, offer, journeySwitch, switchedRun, onChanged }: Props) {
  const tx = (en: string, german: string) => (de ? german : en);
  const [confirm, setConfirm] = useState<"switch" | "back" | "redo" | null>(null);
  const [moved, setMoved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const latest = useRef(onChanged);
  latest.current = onChanged;

  // While switching: ask the server to continue every 15 s; it finishes once the last changes are in.
  const switching = Boolean(journeySwitch);
  useEffect(() => {
    if (!switching || !canControl) return;
    let live = true;
    const step = async () => {
      try {
        const result = await dataSyncApi.switchJourneys(projectId);
        if (live && result.state === "moving") setMoved(result.staged ?? 0);
        if (live && result.state === "done") {
          setMoved(null);
          setNotice(result.staged != null
            ? tx(`Journeys run in PixlPush now. ${result.staged.toLocaleString()} users continue at their step.`, `Die Journeys laufen jetzt in PixlPush. ${result.staged.toLocaleString()} Nutzer machen an ihrem Schritt weiter.`)
            : tx("Journeys run in PixlPush now.", "Die Journeys laufen jetzt in PixlPush."));
          await latest.current();
        }
      } catch (cause) {
        if (live) setError(errorText(cause));
      }
    };
    void step();
    const timer = window.setInterval(() => void step(), 5_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [switching, canControl, projectId]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (confirm === "switch") await dataSyncApi.switchJourneys(projectId);
      if (confirm === "redo") await dataSyncApi.redoJourneySwitch(projectId);
      if (confirm === "back" && switchedRun) {
        const result = await dataSyncApi.rollbackMigration(projectId, switchedRun.id);
        setNotice(result.sourceError ?? tx("Journeys run on your server again; they are paused in PixlPush.", "Die Journeys laufen wieder auf deinem Server; in PixlPush sind sie pausiert."));
      }
      setConfirm(null);
      await onChanged();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const heldAt = journeySwitch?.sourceWatermark ? formatUserDateTime(journeySwitch.sourceWatermark, undefined, true) : "";
  return (
    <>
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}
      {journeySwitch ? (
        <Alert severity="info" icon={<CircularProgress size={18} />}>
          <AlertTitle sx={{ mb: 0.25 }}>{tx("Switching journeys to PixlPush…", "Journeys werden zu PixlPush umgestellt…")}</AlertTitle>
          {tx(
            `Paused on your server${heldAt ? ` at ${heldAt}` : ""}. PixlPush is moving the users who are still in these journeys there${moved ? ` (${moved.toLocaleString()} so far)` : ""}; each continues here at their step, then the journeys resume. Keep this page open.`,
            `Auf deinem Server pausiert${heldAt ? ` um ${heldAt}` : ""}. PixlPush übernimmt die Nutzer, die dort noch in diesen Journeys sind${moved ? ` (bisher ${moved.toLocaleString()})` : ""}; jeder macht hier an seinem Schritt weiter, dann laufen die Journeys weiter. Lass diese Seite offen.`,
          )}
        </Alert>
      ) : switchedRun ? (
        <Alert
          severity="success"
          action={canControl ? (
            <>
              <Button color="inherit" sx={{ whiteSpace: "nowrap" }} onClick={() => setConfirm("redo")}>{tx("Move users again", "Nutzer neu übernehmen")}</Button>
              <Button color="inherit" sx={{ whiteSpace: "nowrap" }} onClick={() => setConfirm("back")}>{tx("Switch back to your server", "Zurück zu deinem Server")}</Button>
            </>
          ) : undefined}
        >
          <AlertTitle sx={{ mb: 0.25 }}>{tx("Journeys run in PixlPush", "Die Journeys laufen in PixlPush")}</AlertTitle>
          {tx(
            `Switched${switchedRun.cutoverAt ? ` on ${formatUserDateTime(switchedRun.cutoverAt, undefined, true)}` : ""}. They stay paused on your server, so nobody gets a message twice.`,
            `Umgestellt${switchedRun.cutoverAt ? ` am ${formatUserDateTime(switchedRun.cutoverAt, undefined, true)}` : ""}. Auf deinem Server bleiben sie pausiert, damit niemand eine Nachricht doppelt bekommt.`,
          )}
        </Alert>
      ) : offer ? (
        <Alert
          severity="info"
          sx={{ flexWrap: { xs: "wrap", md: "nowrap" }, "& .MuiAlert-message": { flex: 1, minWidth: 0 }, "& .MuiAlert-action": { alignItems: "center", ml: { xs: 0, md: "auto" }, pl: { xs: 0, md: 2 }, mr: 0, width: { xs: "100%", md: "auto" } } }}
          action={canControl ? <Button variant="contained" sx={{ whiteSpace: "nowrap", px: 3, minWidth: { md: 240 }, width: { xs: "100%", md: "auto" } }} onClick={() => setConfirm("switch")}>{tx("Switch journeys to PixlPush", "Journeys zu PixlPush umstellen")}</Button> : undefined}
        >
          <AlertTitle sx={{ mb: 0.25 }}>{tx("Import complete. Your old tool\u2019s journeys are still running", "Import abgeschlossen. Die Journeys in deinem alten Tool laufen noch")}</AlertTitle>
          {tx(
            "Press \u201cSync now\u201d any time for their latest counts. When you switch, PixlPush pauses the journeys on your server at that exact moment and each user continues in PixlPush at the step they stopped on, without repeating messages they already got.",
            "Mit \u201eJetzt abgleichen\u201c holst du jederzeit ihre neuesten Zahlen. Beim Wechsel pausiert PixlPush die Journeys auf deinem Server genau in diesem Moment, und jeder Nutzer macht in PixlPush an dem Schritt weiter, an dem er angehalten wurde \u2013 ohne bereits erhaltene Nachrichten zu wiederholen.",
          )}
        </Alert>
      ) : null}

      <Dialog open={confirm !== null} onClose={() => !busy && setConfirm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{confirm === "back" ? tx("Switch journeys back to your server?", "Journeys zurück zu deinem Server?") : confirm === "redo" ? tx("Move users again?", "Nutzer neu übernehmen?") : tx("Switch journeys to PixlPush?", "Journeys zu PixlPush umstellen?")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {confirm === "redo"
              ? tx("Pause these journeys in PixlPush first. PixlPush removes the users this switch added (only while none of them got a message from PixlPush) and moves them again from your server's list of who is still in each journey; then the journeys resume.", "Pausiere diese Journeys zuerst in PixlPush. PixlPush entfernt die Nutzer, die dieser Wechsel hinzugefügt hat (nur solange keiner eine Nachricht von PixlPush bekam), und übernimmt sie neu aus der Liste deines Servers, wer noch in jeder Journey ist; dann laufen die Journeys weiter.")
              : confirm === "back"
              ? tx("PixlPush pauses these journeys and cancels their queued messages, then asks your server to resume them where it paused them.", "PixlPush pausiert diese Journeys und bricht ausstehende Nachrichten ab, dann setzt dein Server sie dort fort, wo er sie pausiert hat.")
              : tx("PixlPush first checks that every imported journey can run here. Then it pauses them on your server, reads the last changes up to that moment (a few minutes), adds each user at the step they stopped on (messages they already got count as sent) and resumes the journeys in PixlPush.", "PixlPush prüft zuerst, ob jede importierte Journey hier laufen kann. Dann pausiert es sie auf deinem Server, liest die letzten Änderungen bis zu diesem Moment (einige Minuten), übernimmt jeden Nutzer an seinem Schritt (bereits erhaltene Nachrichten gelten als gesendet) und setzt die Journeys in PixlPush fort.")}
          </Typography>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setConfirm(null)}>{tx("Cancel", "Abbrechen")}</Button>
          <Button variant="contained" color={confirm === "back" ? "error" : "primary"} disabled={busy} onClick={() => void submit()}>
            {busy ? tx("Working…", "Läuft…") : confirm === "back" ? tx("Switch back", "Zurückstellen") : confirm === "redo" ? tx("Move users again", "Neu übernehmen") : tx("Switch now", "Jetzt umstellen")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
