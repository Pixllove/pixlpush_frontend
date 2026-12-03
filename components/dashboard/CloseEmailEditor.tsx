"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, IconButton, Typography } from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { useEmailText } from "./emailI18n";

/** The open editor and its unsaved work, kept for the tab (written by the email workspace). */
export const EDITOR_SESSION_KEY = "pixlpush:email-editor";
/** Set once the open editor holds unsaved changes; cleared by the workspace when the editor closes. */
export const EDITOR_DIRTY_KEY = "pixlpush:email-editor-dirty";
// True from page load until the reload question is answered (or the first editor opens with nothing unsaved),
// so an editor that remounts while its design loads asks again instead of dropping the question.
let askAfterReload = true;

/** `snapshot` is the editor's content as a string: once it differs from what the editor opened with, a reload asks first. */
export default function CloseEmailEditor({ onDiscard, onSaveDraft, snapshot }: { onDiscard: () => void; onSaveDraft: () => void; snapshot?: string }) {
  const { et } = useEmailText();
  const [open, setOpen] = useState(false);
  const [reloadOpen, setReloadOpen] = useState(false);
  const opened = useRef(snapshot);
  const dirty = useRef(false);
  const touched = useRef(false);
  useEffect(() => {
    // Until the user has done something, a change is the email still loading, not an edit.
    if (!touched.current) opened.current = snapshot;
    try {
      if (snapshot !== opened.current) sessionStorage.setItem(EDITOR_DIRTY_KEY, "1");
      dirty.current = sessionStorage.getItem(EDITOR_DIRTY_KEY) === "1";
    } catch { dirty.current = snapshot !== opened.current; }
  }, [snapshot]);
  // A page cannot show its own dialog before the browser's reload button reloads it. So the unsaved work
  // survives the reload and the question is asked right after it, in the reopened editor.
  useEffect(() => {
    try { askAfterReload = askAfterReload && sessionStorage.getItem(EDITOR_DIRTY_KEY) === "1"; } catch { askAfterReload = false; }
    if (askAfterReload) setReloadOpen(true);
  }, []);
  // An untouched editor reloads freely. With changes, the reload shortcut asks before reloading.
  useEffect(() => {
    const onTouch = () => { touched.current = true; };
    const onKey = (event: KeyboardEvent) => {
      touched.current = true;
      const reload = event.key === "F5" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "r");
      if (!reload || !dirty.current) return;
      event.preventDefault();
      setReloadOpen(true);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onTouch, true);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("pointerdown", onTouch, true); };
  }, []);
  // Continue: drop the unsaved work, then reload so the editor reopens on what was last saved.
  const keepEditing = () => { askAfterReload = false; setReloadOpen(false); };
  const reload = () => {
    askAfterReload = false;
    try {
      const session = JSON.parse(sessionStorage.getItem(EDITOR_SESSION_KEY) || "null");
      if (session) sessionStorage.setItem(EDITOR_SESSION_KEY, JSON.stringify({ ...session, draft: undefined }));
      sessionStorage.removeItem(EDITOR_DIRTY_KEY);
    } catch { /* nothing stored */ }
    window.location.reload();
  };
  // The browser's Back button would silently leave the editor and drop the work in it. It asks instead:
  // a marked history entry sits in front of the page, and stepping back off it opens this dialog.
  useEffect(() => {
    // Marked, so a remount of the editor (its review screen, a reload) does not stack up extra entries.
    const guard = () => {
      if (!window.history.state?.emailEditorGuard) window.history.pushState({ ...window.history.state, emailEditorGuard: true }, "", window.location.href);
    };
    const onBack = () => { setOpen(true); guard(); };
    guard();
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  return <>
    <IconButton onClick={() => setOpen(true)} aria-label={et("Close editor")}><CloseRounded /></IconButton>
    <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="close-email-title" sx={{ zIndex: 1400 }} PaperProps={{ sx: { width: 448, maxWidth: 'calc(100% - 32px)', m: 2, borderRadius: '8px', p: 1 } }}>
      <DialogContent sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography sx={{ fontSize: "var(--fs-12)", letterSpacing: '.16em', fontWeight: 500, color: '#94a3b8' }}>{et("CLOSE EDITOR")}</Typography>
          <IconButton onClick={() => setOpen(false)} aria-label={et("Keep editing")} size="small"><CloseRounded /></IconButton>
        </Box>
        <Typography id="close-email-title" sx={{ fontSize: "var(--fs-24)", fontWeight: 600, color: '#172033', mt: 1 }}>{et("Save this email as a draft?")}</Typography>
        <Typography sx={{ fontSize: "var(--fs-13)", lineHeight: 1.8, color: '#64748b', mt: 1.5 }}>{et("Save it in drafts to keep editing later, or discard to close without saving this version.")}</Typography>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2, gap: 1 }}>
        <Button variant="outlined" onClick={onDiscard} sx={{ borderRadius: '7px', color: '#334155', borderColor: '#dfe5ee' }}>{et("Discard")}</Button>
        <Button variant="contained" onClick={onSaveDraft} sx={{ borderRadius: '7px', bgcolor: '#5b18bc', '&:hover': { bgcolor: '#43108e' } }}>{et("Save as draft")}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={reloadOpen} onClose={keepEditing} aria-labelledby="reload-email-title" sx={{ zIndex: 1400 }} PaperProps={{ sx: { width: 448, maxWidth: 'calc(100% - 32px)', m: 2, borderRadius: '8px', p: 1 } }}>
      <DialogContent sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography sx={{ fontSize: "var(--fs-12)", letterSpacing: '.16em', fontWeight: 500, color: '#94a3b8' }}>{et("RELOAD PAGE")}</Typography>
          <IconButton onClick={keepEditing} aria-label={et("Keep editing")} size="small"><CloseRounded /></IconButton>
        </Box>
        <Typography id="reload-email-title" sx={{ fontSize: "var(--fs-24)", fontWeight: 600, color: '#172033', mt: 1 }}>{et("Are you sure you want to reload?")}</Typography>
        <Typography sx={{ fontSize: "var(--fs-13)", lineHeight: 1.8, color: '#64748b', mt: 1.5 }}>{et("Reloading discards the changes you have not saved. Cancel to keep them and continue editing.")}</Typography>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2, gap: 1 }}>
        <Button variant="outlined" onClick={keepEditing} sx={{ borderRadius: '7px', color: '#334155', borderColor: '#dfe5ee' }}>{et("Cancel")}</Button>
        <Button variant="contained" onClick={reload} sx={{ borderRadius: '7px', bgcolor: '#5b18bc', '&:hover': { bgcolor: '#43108e' } }}>{et("Continue")}</Button>
      </DialogActions>
    </Dialog>
  </>;
}
