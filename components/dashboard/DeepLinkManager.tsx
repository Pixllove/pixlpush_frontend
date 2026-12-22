"use client";

import { DeleteOutlineRounded, EditOutlined, LinkRounded, UploadFileRounded } from "@mui/icons-material";
import { Alert, Box, Button, Checkbox, Collapse, IconButton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { pushApi, type PushDeepLink } from "@/lib/projects/api";
import { parseDeepLinks } from "@/lib/deep-link-import";

const box = { p: 2, border: "1px solid", borderColor: "divider", borderRadius: 2 } as const;

/**
 * The project's deep links (the app screen a notification opens): import many at once, add one, rename,
 * correct and delete them. Every push and test notification picks from this list.
 */
export default function DeepLinkManager({ projectId, german, onPick }: {
  projectId: string;
  german: boolean;
  /** Use a link for the notification being written. */
  onPick: (url: string) => void;
}) {
  const t = (en: string, de: string) => (german ? de : en);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["projects", "push-deeplinks", projectId] });
  const links = useQuery({ queryKey: ["projects", "push-deeplinks", projectId], queryFn: () => pushApi.deepLinks.list(projectId) });
  const all = links.data ?? [];

  const [importOpen, setImportOpen] = useState(false);
  const [pasted, setPasted] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; url: string } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [notice, setNoticeState] = useState<{ text: string } | null>(null);
  // A new object each time, so the same message twice still restarts the timer.
  const setNotice = (text: string | null) => setNoticeState(text ? { text } : null);
  const [shown, setShown] = useState(false);
  // A success message stays for 30 seconds, then fades out (closing it early still works).
  useEffect(() => {
    if (!notice) return;
    setShown(true);
    const id = setTimeout(() => setShown(false), 30_000);
    return () => clearTimeout(id);
  }, [notice]);

  const importRows = useMutation({
    mutationFn: async (text: string) => {
      const rows = parseDeepLinks(text);
      if (!rows.length) throw new Error(t("Nothing to import. Put one link on each line, or a name and a link.", "Nichts zu importieren. Ein Link pro Zeile oder Name und Link."));
      return pushApi.deepLinks.import(projectId, rows.slice(0, 500));
    },
    onSuccess: (r) => {
      void refresh();
      setPasted("");
      setImportOpen(false);
      setNotice([
        t(`${r.added} added`, `${r.added} hinzugefügt`),
        r.alreadySaved ? t(`${r.alreadySaved} already in your list`, `${r.alreadySaved} schon vorhanden`) : "",
        r.named ? t(`${r.named} got a name`, `${r.named} benannt`) : "",
        r.notLinks ? t(`${r.notLinks} lines skipped (not a link)`, `${r.notLinks} Zeilen übersprungen (kein Link)`) : "",
      ].filter(Boolean).join(" · "));
    },
  });
  const readFile = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 200_000) { setNotice(t("This file is too large. Use a text file under 200 KB.", "Die Datei ist zu groß (max. 200 KB).")); return; }
    importRows.mutate(await file.text());
  };
  const add = useMutation({
    mutationFn: () => pushApi.deepLinks.create(projectId, newUrl.trim(), newName.trim() || null),
    onSuccess: (link) => { void refresh(); setNewName(""); setNewUrl(""); setNotice(t("Link added.", "Link hinzugefügt.")); onPick(link.url); },
  });
  const save = useMutation({
    mutationFn: (e: { id: string; name: string; url: string }) => pushApi.deepLinks.update(projectId, e.id, { name: e.name.trim() || null, url: e.url.trim() }),
    onSuccess: () => { void refresh(); setEditing(null); setNotice(t("Link updated.", "Link aktualisiert.")); },
  });
  const remove = useMutation({
    mutationFn: (ids: string[]) => pushApi.deepLinks.deleteMany(projectId, ids),
    onSuccess: (r) => { void refresh(); setSelected([]); setConfirm(null); setNotice(t(`${r.deleted} deleted`, `${r.deleted} gelöscht`)); },
  });
  const error = (importRows.error ?? add.error ?? save.error ?? remove.error) as Error | null;
  const allSelected = all.length > 0 && selected.length === all.length;

  return (
    <Stack gap={2} sx={{ flex: 1, minHeight: 0 }}>
      <Stack direction="row" gap={1.5} alignItems="center">
        <Box sx={(theme) => ({ width: 40, height: 40, borderRadius: 2, bgcolor: alpha(theme.palette.primary.main, 0.1), color: "primary.main", display: "grid", placeItems: "center", flex: "none" })}>
          <LinkRounded />
        </Box>
        <Box>
          <Typography fontWeight={600}>{t("Deep links", "Deeplinks")}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-13)">
            {t("The app screen a notification opens when tapped. Give links a name so they are easy to pick.", "Der App-Bildschirm, den eine Benachrichtigung öffnet. Mit Namen sind Links leichter zu finden.")}
          </Typography>
        </Box>
      </Stack>

      {/* Bulk import */}
      <Stack gap={1.5} sx={{ ...box, bgcolor: "action.hover" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} flexWrap="wrap">
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={600} fontSize="var(--fs-14)">{t("Import many links at once", "Viele Links auf einmal importieren")}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">{t("Paste a list or drop a .txt or .csv file.", "Liste einfügen oder .txt/.csv-Datei ablegen.")}</Typography>
          </Box>
          {!importOpen && (
            <Button variant="contained" size="small" startIcon={<UploadFileRounded />} onClick={() => setImportOpen(true)}>
              {t("Import deep links", "Deeplinks importieren")}
            </Button>
          )}
        </Stack>
        <Collapse in={importOpen} unmountOnExit>
          <Stack gap={1.5}>
            <TextField
              multiline
              minRows={4}
              placeholder={"Name,URL\nHome,myapp://home\nOpen chat,myapp://chat\nmyapp://profile"}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              helperText={t("One per line: a link, or a name, a comma and the link.", "Eine Zeile pro Link: nur der Link, oder Name, Komma, Link.")}
              inputProps={{ spellCheck: false, style: { fontFamily: "ui-monospace, monospace", fontSize: 13 } }}
              fullWidth
            />
            <Box
              role="button"
              tabIndex={0}
              onClick={() => fileInput.current?.click()}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInput.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); void readFile(e.dataTransfer.files[0]); }}
              sx={{ p: 1.5, textAlign: "center", cursor: "pointer", borderRadius: 1.5, border: "2px dashed", borderColor: dragging ? "primary.main" : "divider", bgcolor: dragging ? "action.selected" : "background.paper" }}
            >
              <Typography fontSize="var(--fs-13)" fontWeight={500}>
                {importRows.isPending ? t("Importing…", "Wird importiert…") : t("Or drop a file here, or click to choose one", "Oder Datei hier ablegen bzw. klicken")}
              </Typography>
              <input ref={fileInput} type="file" accept=".txt,.csv,text/plain,text/csv" hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }} />
            </Box>
            <Stack direction="row" gap={1}>
              <Button variant="contained" disabled={!pasted.trim() || importRows.isPending} onClick={() => importRows.mutate(pasted)}>{t("Add links", "Links hinzufügen")}</Button>
              <Button onClick={() => { setImportOpen(false); setPasted(""); }}>{t("Cancel", "Abbrechen")}</Button>
            </Stack>
          </Stack>
        </Collapse>
      </Stack>

      {/* One link */}
      <Stack gap={1} sx={box}>
        <Typography fontWeight={600} fontSize="var(--fs-14)">{t("Add one link", "Einen Link hinzufügen")}</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
          <TextField size="small" label={t("Name (optional)", "Name (optional)")} placeholder={t("Home", "Startseite")} value={newName} onChange={(e) => setNewName(e.target.value)} autoComplete="off" sx={{ flex: 1 }} />
          <TextField size="small" label={t("Link", "Link")} placeholder="myapp://screen" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} autoComplete="off" inputProps={{ spellCheck: false }} sx={{ flex: 1.6 }}
            onKeyDown={(e) => { if (e.key === "Enter" && newUrl.trim()) add.mutate(); }} />
          <Button variant="outlined" disabled={!newUrl.trim() || add.isPending} onClick={() => add.mutate()}>{t("Add", "Hinzufügen")}</Button>
        </Stack>
      </Stack>

      <Collapse in={shown && Boolean(notice)} onExited={() => setNotice(null)} unmountOnExit>
        <Alert severity="success" onClose={() => setShown(false)}>{notice?.text}</Alert>
      </Collapse>
      {error && <Alert severity="error">{error.message}</Alert>}

      {/* Saved links */}
      <Stack gap={1} sx={{ flex: 1, minHeight: 0 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
          <Stack direction="row" alignItems="center">
            <Checkbox size="small" checked={allSelected} indeterminate={selected.length > 0 && !allSelected} disabled={!all.length}
              onChange={() => setSelected(allSelected ? [] : all.map((l) => l.id))} inputProps={{ "aria-label": t("Select all links", "Alle Links auswählen") }} />
            <Typography fontWeight={600} fontSize="var(--fs-14)">
              {selected.length ? t(`${selected.length} selected`, `${selected.length} ausgewählt`) : t(`Your links (${all.length})`, `Deine Links (${all.length})`)}
            </Typography>
          </Stack>
          {selected.length > 0 && (
            <Button size="small" color="error" variant="outlined" startIcon={<DeleteOutlineRounded />} onClick={() => setConfirm(selected)}>{t("Delete selected", "Auswahl löschen")}</Button>
          )}
        </Stack>
        {confirm && (
          <Alert severity="warning" action={(
            <Stack direction="row" gap={1}>
              <Button size="small" onClick={() => setConfirm(null)}>{t("Keep", "Behalten")}</Button>
              <Button size="small" color="error" variant="contained" disabled={remove.isPending} onClick={() => remove.mutate(confirm)}>{t("Delete", "Löschen")}</Button>
            </Stack>
          )}>
            {confirm.length === 1 ? t("Delete this link? Notifications already saved keep their link.", "Diesen Link löschen? Gespeicherte Benachrichtigungen behalten ihren Link.")
              : t(`Delete ${confirm.length} links? Notifications already saved keep their link.`, `${confirm.length} Links löschen? Gespeicherte Benachrichtigungen behalten ihren Link.`)}
          </Alert>
        )}
        {all.length === 0 ? (
          <Typography color="text.secondary" fontSize="var(--fs-13)" sx={{ ...box, textAlign: "center" }}>{t("No deep links yet. Import a list or add one above.", "Noch keine Deeplinks. Importiere eine Liste oder füge oben einen hinzu.")}</Typography>
        ) : (
          <Stack sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, overflowY: "auto", maxHeight: { xs: 360, md: "none" }, flex: { md: 1 }, minHeight: { md: 160 } }}>
            {all.map((link: PushDeepLink) => (
              <Box key={link.id} sx={{ px: 1, py: 0.75, borderBottom: "1px solid", borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
                {editing?.id === link.id ? (
                  <Stack gap={1} sx={{ py: 0.5, px: 0.5 }}>
                    <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                      <TextField size="small" label={t("Name", "Name")} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoComplete="off" sx={{ flex: 1 }} autoFocus />
                      <TextField size="small" label={t("Link", "Link")} value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} autoComplete="off" inputProps={{ spellCheck: false }} sx={{ flex: 1.6 }} />
                    </Stack>
                    <Stack direction="row" gap={1} justifyContent="flex-end">
                      <Button size="small" onClick={() => setEditing(null)}>{t("Cancel", "Abbrechen")}</Button>
                      <Button size="small" variant="contained" disabled={!editing.url.trim() || save.isPending} onClick={() => save.mutate(editing)}>{t("Save", "Speichern")}</Button>
                    </Stack>
                  </Stack>
                ) : (
                  <Stack direction="row" alignItems="center" gap={0.5}>
                    <Checkbox size="small" checked={selected.includes(link.id)} inputProps={{ "aria-label": link.name || link.url }}
                      onChange={() => setSelected((s) => (s.includes(link.id) ? s.filter((id) => id !== link.id) : [...s, link.id]))} />
                    <Box sx={{ flex: 1, minWidth: 0, cursor: "pointer" }} onClick={() => onPick(link.url)} title={t("Use for this notification", "Für diese Benachrichtigung verwenden")}>
                      <Typography fontSize="var(--fs-14)" fontWeight={link.name ? 600 : 400} sx={{ wordBreak: "break-all" }}>{link.name || link.url}</Typography>
                      {link.name && <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ wordBreak: "break-all" }}>{link.url}</Typography>}
                    </Box>
                    <Tooltip title={t("Edit", "Bearbeiten")}>
                      <IconButton size="small" aria-label={`${t("Edit", "Bearbeiten")} ${link.url}`} onClick={() => setEditing({ id: link.id, name: link.name ?? "", url: link.url })}><EditOutlined fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title={t("Delete", "Löschen")}>
                      <IconButton size="small" aria-label={`${t("Delete", "Löschen")} ${link.url}`} onClick={() => setConfirm([link.id])}><DeleteOutlineRounded fontSize="small" /></IconButton>
                    </Tooltip>
                  </Stack>
                )}
              </Box>
            ))}
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}
