"use client";

import { Alert, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { pushApi } from "@/lib/projects/api";
import SidePanel from "./SidePanel";

/**
 * Sends one test push to this user. Uses the same server calls as the composer's test: the message is saved as a
 * template only for the send and removed right after, so tests never fill the template list.
 */
export default function UserTestPushPanel({ open, onClose, projectId, userId, userLabel, german, onSent }: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  /** The app's own user id (or the internal id when the app sent none). */
  userId: string;
  userLabel: string;
  german: boolean;
  onSent: (message: string) => void;
}) {
  const t = (en: string, de: string) => (german ? de : en);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [deepLink, setDeepLink] = useState("");
  const deepLinks = useQuery({
    queryKey: ["projects", "push-deeplinks", projectId],
    queryFn: () => pushApi.deepLinks.list(projectId),
    enabled: open && Boolean(projectId),
  });
  const send = useMutation({
    mutationFn: async () => {
      const template = await pushApi.templates.create(projectId, {
        name: `${title.trim()} · test`,
        title: title.trim(),
        body: body.trim(),
        deepLink: deepLink || null,
        imageUrl: null,
        data: {},
        category: "push_notification",
      });
      try {
        return await pushApi.templates.test(projectId, template.id, userId);
      } finally {
        await pushApi.templates.delete(projectId, template.id).catch(() => undefined);
      }
    },
    onSuccess: (result) => {
      onSent(result.delivered > 0
        ? t("Test notification delivered.", "Testbenachrichtigung zugestellt.")
        : t("The test notification could not be delivered.", "Die Testbenachrichtigung konnte nicht zugestellt werden."));
      setTitle(""); setBody(""); setDeepLink("");
      onClose();
    },
  });
  const ready = title.trim().length > 0 && body.trim().length > 0;

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      eyebrow={t("Test notification", "Testbenachrichtigung")}
      title={userLabel}
      width={{ xs: "100%", sm: 560, md: 640 }}
      footer={(
        <Stack direction="row" gap={1} justifyContent="flex-end">
          <Button onClick={onClose}>{t("Cancel", "Abbrechen")}</Button>
          <Button variant="contained" disabled={!ready || send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? t("Sending…", "Wird gesendet…") : t("Send test", "Test senden")}
          </Button>
        </Stack>
      )}
    >
      <Typography color="text.secondary" fontSize="var(--fs-13)">
        {t("Sent to this user's devices that allow push notifications.", "Wird an die Geräte dieses Nutzers mit erlaubten Push-Benachrichtigungen gesendet.")}
      </Typography>
      <TextField label={t("User ID", "Nutzer-ID")} value={userId} InputProps={{ readOnly: true }} fullWidth />
      <TextField label={t("Title", "Titel")} value={title} onChange={(e) => setTitle(e.target.value)} inputProps={{ maxLength: 120 }} required fullWidth />
      <TextField label={t("Message", "Nachricht")} value={body} onChange={(e) => setBody(e.target.value)} inputProps={{ maxLength: 500 }} required multiline minRows={3} fullWidth />
      <TextField select label={t("Deep link", "Deep Link")} value={deepLink} onChange={(e) => setDeepLink(e.target.value)} fullWidth SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        <MenuItem value="">{t("No deep link", "Kein Deep Link")}</MenuItem>
        {(deepLinks.data ?? []).map((item) => <MenuItem key={item.id} value={item.url}>{item.url}</MenuItem>)}
      </TextField>
      {send.error && <Alert severity="error">{(send.error as Error).message}</Alert>}
    </SidePanel>
  );
}
