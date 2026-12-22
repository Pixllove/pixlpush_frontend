"use client";

import { DeleteOutlineRounded, SearchRounded, SendRounded } from "@mui/icons-material";
import { Alert, Box, Button, IconButton, InputAdornment, ListSubheader, MenuItem, Stack, TextField, Tooltip, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { pushApi } from "@/lib/projects/api";
import SidePanel from "./SidePanel";
import DeepLinkManager from "./DeepLinkManager";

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
  const queryClient = useQueryClient();
  // Delete straight from the dropdown, as in the push composer.
  const removeLink = useMutation({
    mutationFn: (id: string) => pushApi.deepLinks.deleteMany(projectId, [id]),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects", "push-deeplinks", projectId] }),
  });
  const [linkSearch, setLinkSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  useEffect(() => { const id = setTimeout(() => setSearchTerm(linkSearch.trim()), 300); return () => clearTimeout(id); }, [linkSearch]);
  const deepLinks = useQuery({
    queryKey: ["projects", "push-deeplinks", projectId],
    queryFn: () => pushApi.deepLinks.list(projectId),
    enabled: open && Boolean(projectId),
  });
  // The server filters the list as the admin types; the full list above still decides what is selected.
  const found = useQuery({
    queryKey: ["projects", "push-deeplinks", projectId, "search", searchTerm],
    queryFn: () => pushApi.deepLinks.list(projectId, searchTerm),
    placeholderData: (previous) => previous,
    enabled: open && Boolean(projectId && searchTerm),
  });
  const send = useMutation({
    mutationFn: async () => {
      const template = await pushApi.templates.create(projectId, {
        name: `${title.trim()} · test`,
        title: title.trim(),
        body: body.trim(),
        deepLink: (deepLinks.data ?? []).some((l) => l.url === deepLink) ? deepLink : null,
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
  const saved = deepLinks.data ?? [];
  const shown = searchTerm ? found.data ?? [] : saved;
  const chosen = saved.find((l) => l.url === deepLink);
  const linkRow = (name: string | null | undefined, url: string) => (
    <Box sx={{ minWidth: 0, overflow: "hidden" }}>
      <Typography fontSize="var(--fs-14)" fontWeight={name ? 600 : 400} noWrap>{name || url}</Typography>
      {name && <Typography fontSize="var(--fs-12)" color="text.secondary" noWrap>{url}</Typography>}
    </Box>
  );

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      eyebrow={t("Test notification", "Testbenachrichtigung")}
      title={userLabel}
      width={{ xs: "100%", md: 980, lg: 1120 }}
      footer={(
        <Stack direction="row" gap={1} justifyContent="flex-end">
          <Button variant="outlined" onClick={onClose}>{t("Cancel", "Abbrechen")}</Button>
          <Button variant="contained" startIcon={<SendRounded />} disabled={!ready || send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? t("Sending…", "Wird gesendet…") : t("Send test notification", "Testbenachrichtigung senden")}
          </Button>
        </Stack>
      )}
    >
      {/* From md up the panel itself does not scroll: each column fits the height and the link list scrolls inside. */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1fr) minmax(0,1.1fr)" }, gridTemplateRows: { md: "minmax(0,1fr)" }, gap: { xs: 3, md: 4 }, flex: { md: 1 }, minHeight: { md: 0 } }}>
        <Stack gap={2} sx={{ minWidth: 0, minHeight: 0, overflowY: { md: "auto" }, pt: { md: 1 } }}>
          <Typography color="text.secondary" fontSize="var(--fs-13)">
            {t("Sent to this user's devices that allow push notifications.", "Wird an die Geräte dieses Nutzers mit erlaubten Push-Benachrichtigungen gesendet.")}
          </Typography>
          <TextField label={t("User ID", "Nutzer-ID")} value={userId} InputProps={{ readOnly: true }} fullWidth />
          <TextField label={t("Title", "Titel")} value={title} onChange={(e) => setTitle(e.target.value)} inputProps={{ maxLength: 120 }} required fullWidth />
          <TextField label={t("Message", "Nachricht")} value={body} onChange={(e) => setBody(e.target.value)} inputProps={{ maxLength: 500 }} required multiline minRows={3} fullWidth />
          <TextField
            select
            label={t("Deep link", "Deep Link")}
            value={chosen ? deepLink : ""}
            onChange={(e) => setDeepLink(e.target.value)}
            fullWidth
            InputLabelProps={{ shrink: true }}
            helperText={t("The screen that opens when the notification is tapped.", "Der Bildschirm, der sich beim Tippen öffnet.")}
            SelectProps={{
              displayEmpty: true,
              onClose: () => setLinkSearch(""),
              MenuProps: { autoFocus: false, PaperProps: { sx: { maxHeight: 420 } } },
              renderValue: () => (chosen ? linkRow(chosen.name, chosen.url) : t("No deep link", "Kein Deep Link")),
            }}
          >
            <ListSubheader sx={{ px: 0, pt: 0.5, pb: 1, lineHeight: "normal", bgcolor: "background.paper" }}>
              <TextField
                size="small"
                autoFocus
                fullWidth
                placeholder={t("Search by name or link", "Nach Name oder Link suchen")}
                value={linkSearch}
                autoComplete="off"
                onChange={(e) => setLinkSearch(e.target.value)}
                // Keep typing in the box: the menu would otherwise jump to items by letter.
                onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }}
              />
            </ListSubheader>
            <MenuItem value="">{t("No deep link", "Kein Deep Link")}</MenuItem>
            {searchTerm && !shown.length && !found.isFetching && <MenuItem disabled>{t("No links match your search", "Keine passenden Links")}</MenuItem>}
            {shown.map((item) => (
              <MenuItem key={item.id} value={item.url} sx={{ pr: 1, gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>{linkRow(item.name, item.url)}</Box>
                <Tooltip title={t("Delete", "Löschen")}>
                  <IconButton
                    size="small"
                    aria-label={`${t("Delete", "Löschen")} ${item.url}`}
                    disabled={removeLink.isPending}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); removeLink.mutate(item.id); }}
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </MenuItem>
            ))}
          </TextField>
          {send.error && <Alert severity="error">{(send.error as Error).message}</Alert>}
        </Stack>
        <Box sx={{ minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", overflowY: { md: "auto" }, borderLeft: { md: "1px solid" }, borderTop: { xs: "1px solid", md: 0 }, borderColor: { xs: "divider", md: "divider" }, pl: { md: 4 }, pt: { xs: 3, md: 0 } }}>
          <DeepLinkManager projectId={projectId} german={german} onPick={setDeepLink} />
        </Box>
      </Box>
    </SidePanel>
  );
}
