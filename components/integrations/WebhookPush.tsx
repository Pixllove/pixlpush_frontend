"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AddRounded,
  CheckRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  KeyRounded,
  SearchRounded,
  VisibilityOffRounded,
  VisibilityRounded,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  Snackbar,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { dataSyncApi, type SyncKey } from "@/lib/projects/api";
import { formatUserDateTime } from "@/lib/timezone";
import { analyticsErrorCategory, trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";

const pushText = (isGerman: boolean, key: string, values: Record<string, string | number> = {}) => {
  const en: Record<string, string> = {
    copied: "Copied", copy: "Copy {{label}}", copiedLabel: "{{label}} copied", copiedClipboard: "{{label}} copied to clipboard", copyFailed: "Could not copy {{label}}",
    hideKey: "Hide key", revealKey: "Reveal key", hidePushKey: "Hide push key", revealPushKey: "Reveal push key", oldKeyTooltip: "This older key cannot be recovered. Reveal and copy are available for keys created after secure storage was added.", oldKey: "This older key cannot be recovered.", oldKeyHelp: "This older key has no recoverable secret. New keys support Reveal, Hide, and Copy.",
    created: "Created {{date}}", lastUsed: "Last used {{date}}", notUsed: "Not used yet", expires: "Expires {{date}}", revoke: "Revoke", revoked: "Revoked {{date}}", neverUsed: "Never used", deletePermanently: "Delete permanently", deleteLabel: "Delete {{name}}",
    something: "Something went wrong. Try again.", revealFailed: "Could not reveal this key. Try again.", createFailed: "Could not create this key. Try again.",
    pushUrl: "Push URL (POST)", pushUrlLabel: "Push URL", pushKey: "Push key", createdNotice: "{{name}} was created. Copy it now, or reveal and copy it from the active key list later.",
    keysHelp: "Push keys · send as", keysHelp2: "Create a separate key for each server or environment. Reveals are restricted and recorded in Audit Logs.", createPushKey: "Create push key", loading: "Loading keys…", noKeys: "No push keys yet", noKeysHelp: "Create a named key for the server that sends your live events.", activeKeys: "Active keys · {{count}}", search: "Search keys", searchAria: "Search push keys", noMatch: "No active keys match “{{search}}”.", rotate: "Keep these server-only keys in a secret manager. To rotate, create a replacement, update your server, then revoke the old key.", revokedKeys: "Revoked keys ({{count}})",
    createTitle: "Create push key", createHelp: "Give this key a name that identifies its server or environment. Authorized project managers can reveal or copy it from the active key list later.", keyName: "Key name", keyPlaceholder: "e.g. production billing", permission: "Permission: records:write", cancel: "Cancel", creating: "Creating…", createKey: "Create key", nameRequired: "Enter a name so you can identify where this key is used.", nameTooLong: "Key names must be 80 characters or fewer.",
    revokeQuestion: "Revoke {{name}}?", revokeHelp: "Requests using this key will stop working. If you’re rotating, make sure the replacement is configured first.", revoking: "Revoking…", revokeKey: "Revoke key", deleteQuestion: "Delete {{name}} permanently?", deleteHelp: "This removes the revoked key from the list permanently. It cannot be restored. Deleting it does not affect active keys.", deleting: "Deleting…",
  };
  const german: Record<string, string> = {
    copied: "Kopiert", copy: "{{label}} kopieren", copiedLabel: "{{label}} kopiert", copiedClipboard: "{{label}} in die Zwischenablage kopiert", copyFailed: "{{label}} konnte nicht kopiert werden",
    hideKey: "Schlüssel ausblenden", revealKey: "Schlüssel anzeigen", hidePushKey: "Push-Schlüssel ausblenden", revealPushKey: "Push-Schlüssel anzeigen", oldKeyTooltip: "Dieser ältere Schlüssel kann nicht wiederhergestellt werden. Anzeigen und Kopieren sind für Schlüssel verfügbar, die nach Einführung der sicheren Speicherung erstellt wurden.", oldKey: "Dieser ältere Schlüssel kann nicht wiederhergestellt werden.", oldKeyHelp: "Dieser ältere Schlüssel enthält kein wiederherstellbares Geheimnis. Neue Schlüssel unterstützen Anzeigen, Ausblenden und Kopieren.",
    created: "Erstellt am {{date}}", lastUsed: "Zuletzt verwendet {{date}}", notUsed: "Noch nicht verwendet", expires: "Läuft ab am {{date}}", revoke: "Widerrufen", revoked: "Widerrufen am {{date}}", neverUsed: "Nie verwendet", deletePermanently: "Dauerhaft löschen", deleteLabel: "{{name}} löschen",
    something: "Etwas ist schiefgelaufen. Bitte versuche es erneut.", revealFailed: "Dieser Schlüssel konnte nicht angezeigt werden. Bitte versuche es erneut.", createFailed: "Dieser Schlüssel konnte nicht erstellt werden. Bitte versuche es erneut.",
    pushUrl: "Push-URL (POST)", pushUrlLabel: "Push-URL", pushKey: "Push-Schlüssel", createdNotice: "{{name}} wurde erstellt. Kopiere ihn jetzt oder zeige ihn später in der Liste aktiver Schlüssel an und kopiere ihn.",
    keysHelp: "Push-Schlüssel · senden als", keysHelp2: "Erstelle für jeden Server oder jede Umgebung einen eigenen Schlüssel. Anzeigen werden eingeschränkt und im Audit-Log protokolliert.", createPushKey: "Push-Schlüssel erstellen", loading: "Schlüssel werden geladen…", noKeys: "Noch keine Push-Schlüssel", noKeysHelp: "Erstelle einen benannten Schlüssel für den Server, der deine Live-Ereignisse sendet.", activeKeys: "Aktive Schlüssel · {{count}}", search: "Schlüssel suchen", searchAria: "Push-Schlüssel suchen", noMatch: "Keine aktiven Schlüssel passen zu „{{search}}“.", rotate: "Bewahre diese serverseitigen Schlüssel in einem Secret-Manager auf. Erstelle zum Rotieren einen Ersatz, aktualisiere deinen Server und widerrufe anschließend den alten Schlüssel.", revokedKeys: "Widerrufene Schlüssel ({{count}})",
    createTitle: "Push-Schlüssel erstellen", createHelp: "Gib dem Schlüssel einen Namen, der seinen Server oder seine Umgebung beschreibt. Berechtigte Projektmanager können ihn später in der Liste aktiver Schlüssel anzeigen oder kopieren.", keyName: "Schlüsselname", keyPlaceholder: "z. B. Abrechnung Produktion", permission: "Berechtigung: records:write", cancel: "Abbrechen", creating: "Wird erstellt…", createKey: "Schlüssel erstellen", nameRequired: "Gib einen Namen ein, damit du erkennst, wofür dieser Schlüssel verwendet wird.", nameTooLong: "Schlüsselnamen dürfen höchstens 80 Zeichen enthalten.",
    revokeQuestion: "{{name}} widerrufen?", revokeHelp: "Anfragen mit diesem Schlüssel funktionieren danach nicht mehr. Stelle beim Rotieren sicher, dass der Ersatz zuerst eingerichtet ist.", revoking: "Wird widerrufen…", revokeKey: "Schlüssel widerrufen", deleteQuestion: "{{name}} dauerhaft löschen?", deleteHelp: "Der widerrufene Schlüssel wird dauerhaft aus der Liste entfernt und kann nicht wiederhergestellt werden. Aktive Schlüssel bleiben davon unberührt.", deleting: "Wird gelöscht…",
  };
  return (isGerman ? german : en)[key].replace(/\{\{(\w+)\}\}/g, (_match: string, name: string) => String(values[name] ?? `{{${name}}}`));
};

const mono = { fontFamily: "var(--pp-mono)", fontSize: "var(--fs-12)", overflowWrap: "anywhere" } as const;
const date = (value: string) => formatUserDateTime(value);

function CopyButton({ label, value, onFeedback }: { label: string; value: string; onFeedback: (copied: boolean, label: string) => void }) {
  const { language } = useTranslation();
  const de = language === "de";
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onFeedback(true, label);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onFeedback(false, label);
    }
  };

  return (
    <Tooltip title={copied ? pushText(de, "copied") : pushText(de, "copy", { label: label.toLowerCase() })}>
      <IconButton size="small" aria-label={copied ? pushText(de, "copiedLabel", { label }) : pushText(de, "copy", { label: label.toLowerCase() })} onClick={() => void copy()}>
        {copied ? <CheckRounded fontSize="small" color="success" /> : <ContentCopyRounded fontSize="small" />}
      </IconButton>
    </Tooltip>
  );
}

function CopyField({ label, value, onFeedback }: { label: string; value: string; onFeedback: (copied: boolean, label: string) => void }) {
  return (
    <Stack direction="row" alignItems="center" gap={1} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1.5, px: 1.5, py: 0.5, minWidth: 0 }}>
      <Typography component="code" sx={{ ...mono, flex: 1, minWidth: 0 }} aria-label={label}>
        {value}
      </Typography>
      <CopyButton label={label} value={value} onFeedback={onFeedback} />
    </Stack>
  );
}

function KeyRow({ keyItem, value, revealed, copied, loading, onReveal, onCopy, onRevoke, disabled }: {
  keyItem: SyncKey;
  value?: string;
  revealed: boolean;
  copied: boolean;
  loading: boolean;
  onReveal: (key: SyncKey) => void;
  onCopy: (key: SyncKey) => void;
  onRevoke: (key: SyncKey) => void;
  disabled: boolean;
}) {
  const { language } = useTranslation();
  const de = language === "de";
  const canReveal = keyItem.revealable !== false;
  return (
    <Stack
      direction={{ xs: "column", md: "row" }}
      alignItems={{ md: "center" }}
      gap={{ xs: 1, md: 2 }}
      sx={{ px: 2, py: 1.5, borderTop: "1px solid", borderColor: "divider", "&:hover": { bgcolor: "action.hover" } }}
    >
      <Box sx={{ minWidth: 0, flex: "1 1 180px" }}>
        <Typography fontWeight={600} fontSize="var(--fs-13)" noWrap>{keyItem.name}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">{pushText(de, "created", { date: date(keyItem.createdAt) })}</Typography>
      </Box>
      <Stack gap={0.5} sx={{ minWidth: 0, flex: "1 1 280px" }}>
        <Stack direction="row" alignItems="center" gap={0.5} flexWrap={revealed ? "wrap" : "nowrap"} sx={{ minWidth: 0 }}>
          <Box sx={{ ...mono, minWidth: 0, flex: revealed ? "1 1 100%" : "0 1 auto", maxWidth: "100%", px: 1.5, py: 0.65, border: "1px solid", borderColor: "divider", borderRadius: revealed ? 1.5 : 999, bgcolor: "background.paper", overflow: revealed ? "visible" : "hidden", textOverflow: revealed ? "clip" : "ellipsis", whiteSpace: revealed ? "normal" : "nowrap", overflowWrap: revealed ? "anywhere" : "normal", userSelect: revealed ? "all" : "none" }} aria-label={revealed && value ? "Push key" : "Hidden push key"}>
            {revealed && value ? value : `${keyItem.keyPrefix}${"•".repeat(16)}`}
          </Box>
          <Tooltip title={!canReveal ? pushText(de, "oldKeyTooltip") : revealed ? pushText(de, "hideKey") : pushText(de, "revealKey")}>
            <span>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                aria-label={revealed ? pushText(de, "hidePushKey") : pushText(de, "revealPushKey")}
                disabled={disabled || loading || !canReveal}
                onClick={() => onReveal(keyItem)}
                startIcon={loading ? <CircularProgress size={14} /> : revealed ? <VisibilityOffRounded /> : <VisibilityRounded />}
                sx={{ borderRadius: 999, borderColor: "divider", flexShrink: 0, minWidth: 92 }}
              >
                {revealed ? (de ? "Ausblenden" : "Hide") : (de ? "Anzeigen" : "Reveal")}
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={!canReveal ? pushText(de, "oldKey") : copied ? pushText(de, "copied") : (de ? "Schlüssel kopieren" : "Copy key")}>
            <span>
              <IconButton size="small" aria-label={copied ? "Push key copied" : "Copy push key"} disabled={disabled || loading || !canReveal} onClick={() => onCopy(keyItem)}>
                {copied ? <CheckRounded fontSize="small" color="success" /> : <ContentCopyRounded fontSize="small" />}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
        {!canReveal && <Typography variant="caption" color="text.secondary">{pushText(de, "oldKeyHelp")}</Typography>}
      </Stack>
      <Stack direction="row" gap={0.75} flexWrap="wrap" alignItems="center" sx={{ flex: "1 1 190px" }}>
        <Chip size="small" label={keyItem.lastUsedAt ? pushText(de, "lastUsed", { date: date(keyItem.lastUsedAt) }) : pushText(de, "notUsed")} />
        {keyItem.scopes.map((scope) => <Chip key={scope} size="small" variant="outlined" label={scope} />)}
        {keyItem.expiresAt && <Chip size="small" variant="outlined" label={pushText(de, "expires", { date: date(keyItem.expiresAt) })} />}
      </Stack>
      <Button size="small" color="error" disabled={disabled} onClick={() => onRevoke(keyItem)} sx={{ alignSelf: { xs: "flex-end", md: "center" }, flexShrink: 0 }}>
        {pushText(de, "revoke")}
      </Button>
    </Stack>
  );
}

/**
 * Optional real-time delivery: the customer's server pushes live events (purchases, subscription
 * changes) to PixlPush the moment they happen. The 2-minute pull keeps running for history and to
 * catch anything a push missed; an event that arrives both ways is applied once.
 */
export default function WebhookPush({ projectId, sourceId, pushUrl, canEdit }: { projectId: string; sourceId: string; pushUrl: string; canEdit: boolean }) {
  const { language } = useTranslation();
  const de = language === "de";
  const queryClient = useQueryClient();
  const keysKey = ["projects", projectId, "data-sync", sourceId, "push-keys"];
  const keys = useQuery({ queryKey: keysKey, queryFn: () => dataSyncApi.keys(projectId, sourceId) });
  const [newKey, setNewKey] = useState<{ name: string; value: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [search, setSearch] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<SyncKey | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SyncKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [copyToast, setCopyToast] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const [keyValues, setKeyValues] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [loadingId, setLoadingId] = useState<string>();
  const [copiedId, setCopiedId] = useState<string>();

  const handleCopyFeedback = (copied: boolean, label: string) => {
    setCopyFailed(!copied);
    setCopyToast(copied ? pushText(de, "copiedClipboard", { label }) : pushText(de, "copyFailed", { label: label.toLowerCase() }));
    trackNamedWebsiteEvent("data_sync_secret_copied", {
      item: label.toLowerCase().includes("url") ? "push_url" : "push_key",
      result: copied ? "succeeded" : "failed",
    });
  };

  const allKeys = keys.data ?? [];
  const active = allKeys.filter((key) => !key.revokedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const revoked = allKeys.filter((key) => Boolean(key.revokedAt)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const filteredActive = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return active;
    return active.filter((key) => `${key.name} ${key.keyPrefix} ${key.scopes.join(" ")}`.toLocaleLowerCase().includes(needle));
  }, [active, search]);

  const run = async (action: () => Promise<unknown>, onFailure?: (error: unknown) => void) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: keysKey });
      return true;
    } catch (e) {
      setError((e as { message?: string }).message ?? pushText(de, "something"));
      onFailure?.(e);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const fetchKey = async (key: SyncKey) => {
    if (keyValues[key.id]) return keyValues[key.id]!;
    setLoadingId(key.id);
    try {
      const { key: value } = await dataSyncApi.revealKey(projectId, sourceId, key.id);
      setKeyValues((current) => ({ ...current, [key.id]: value }));
      return value;
    } finally {
      setLoadingId(undefined);
    }
  };

  const toggleReveal = async (key: SyncKey) => {
    setError("");
    if (revealed[key.id]) {
      setRevealed((current) => ({ ...current, [key.id]: false }));
      setKeyValues(({ [key.id]: _hidden, ...rest }) => rest);
      trackNamedWebsiteEvent("push_key_hidden", { result: "succeeded" });
      return;
    }
    trackNamedWebsiteEvent("push_key_reveal_started");
    try {
      await fetchKey(key);
      setRevealed((current) => ({ ...current, [key.id]: true }));
      trackNamedWebsiteEvent("push_key_reveal_succeeded");
    } catch (e) {
      setError((e as { message?: string }).message ?? pushText(de, "revealFailed"));
      trackNamedWebsiteEvent("push_key_reveal_failed", { error_category: analyticsErrorCategory(e) });
    }
  };

  const copyKey = async (key: SyncKey) => {
    trackNamedWebsiteEvent("push_key_copy_started");
    try {
      await navigator.clipboard.writeText(await fetchKey(key));
      setCopiedId(key.id);
      handleCopyFeedback(true, `${key.name} key`);
      trackNamedWebsiteEvent("push_key_copy_succeeded");
      window.setTimeout(() => setCopiedId((current) => (current === key.id ? undefined : current)), 1800);
    } catch (e) {
      if (e instanceof Error && e.message) setError(e.message);
      handleCopyFeedback(false, `${key.name} key`);
      trackNamedWebsiteEvent("push_key_copy_failed", { error_category: analyticsErrorCategory(e) });
    }
  };

  const createKey = async () => {
    const name = keyName.trim();
    if (!name) {
      setFormError(pushText(de, "nameRequired"));
      return;
    }
    if (name.length > 80) {
      setFormError(pushText(de, "nameTooLong"));
      return;
    }
    setFormError("");
    trackNamedWebsiteEvent("push_key_creation_started");
    setBusy(true);
    try {
      const created = await dataSyncApi.createKey(projectId, sourceId, name);
      await queryClient.invalidateQueries({ queryKey: keysKey });
      setKeyValues((current) => ({ ...current, [created.id]: created.key }));
      setNewKey({ name: created.name || name, value: created.key });
      setCreateOpen(false);
      setKeyName("");
      trackNamedWebsiteEvent("push_key_creation_succeeded");
    } catch (e) {
      setError((e as { message?: string }).message ?? pushText(de, "createFailed"));
      trackNamedWebsiteEvent("push_key_creation_failed", { error_category: analyticsErrorCategory(e) });
    } finally {
      setBusy(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    const target = revokeTarget;
    trackNamedWebsiteEvent("push_key_revocation_started");
    if (await run(() => dataSyncApi.revokeKey(projectId, sourceId, target.id), (error) => trackNamedWebsiteEvent("push_key_revocation_failed", { error_category: analyticsErrorCategory(error) }))) {
      setRevokeTarget(null);
      setKeyValues(({ [target.id]: _revoked, ...rest }) => rest);
      setRevealed(({ [target.id]: _hidden, ...rest }) => rest);
      trackNamedWebsiteEvent("push_key_revocation_succeeded");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    trackNamedWebsiteEvent("push_key_deletion_started");
    if (await run(() => dataSyncApi.deleteKey(projectId, sourceId, target.id), (error) => trackNamedWebsiteEvent("push_key_deletion_failed", { error_category: analyticsErrorCategory(error) }))) {
      setDeleteTarget(null);
      trackNamedWebsiteEvent("push_key_deletion_succeeded");
    }
  };

  return (
    <Stack gap={1.5}>
      <Stack gap={0.5}>
        <Typography variant="caption" color="text.secondary">{pushText(de, "pushUrl")}</Typography>
        <CopyField label={pushText(de, "pushUrlLabel")} value={pushUrl} onFeedback={handleCopyFeedback} />
      </Stack>

      {newKey && (
        <Alert severity="success" onClose={() => setNewKey(null)}>
          <Stack gap={1}>
            <Typography variant="body2" fontWeight={600}>{pushText(de, "createdNotice", { name: newKey.name })}</Typography>
            <CopyField label={pushText(de, "pushKey")} value={newKey.value} onFeedback={handleCopyFeedback} />
          </Stack>
        </Alert>
      )}
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}

      <Stack gap={0.75}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={1}>
          <Box>
            <Typography variant="caption" color="text.secondary">
              {pushText(de, "keysHelp")} <code>Authorization: Bearer &lt;push key&gt;</code>
            </Typography>
            <Typography variant="caption" display="block" color="text.secondary">
              {pushText(de, "keysHelp2")}
            </Typography>
          </Box>
          <Button size="small" variant="outlined" startIcon={<AddRounded />} disabled={!canEdit || busy} onClick={() => { setFormError(""); setCreateOpen(true); }}>
            {pushText(de, "createPushKey")}
          </Button>
        </Stack>

        {keys.isLoading && <Typography variant="caption" color="text.secondary">{pushText(de, "loading")}</Typography>}
        {keys.isError && <Alert severity="error">{keys.error.message}</Alert>}
        {keys.isSuccess && allKeys.length === 0 && (
          <Card variant="outlined" sx={{ p: 2, textAlign: "center" }}>
            <KeyRounded color="action" />
            <Typography fontWeight={600}>{pushText(de, "noKeys")}</Typography>
            <Typography variant="caption" color="text.secondary">{pushText(de, "noKeysHelp")}</Typography>
          </Card>
        )}

        {active.length > 0 && <>
          <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" gap={1}>
            <Typography variant="caption" color="text.secondary">{pushText(de, "activeKeys", { count: active.length })}</Typography>
            <TextField
              size="small"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={pushText(de, "search")}
              aria-label={pushText(de, "searchAria")}
              sx={{ width: { xs: "100%", sm: 240 } }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }}
            />
          </Stack>
          <Card variant="outlined" sx={{ overflow: "hidden" }}>
            {filteredActive.length ? filteredActive.map((key) => <KeyRow key={key.id} keyItem={key} value={keyValues[key.id]} revealed={Boolean(revealed[key.id])} copied={copiedId === key.id} loading={loadingId === key.id} onReveal={(keyItem) => void toggleReveal(keyItem)} onCopy={(keyItem) => void copyKey(keyItem)} onRevoke={setRevokeTarget} disabled={!canEdit || busy} />) : (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 2, py: 1.5 }}>{pushText(de, "noMatch", { search })}</Typography>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 2, py: 1, bgcolor: "action.hover" }}>
              {pushText(de, "rotate")}
            </Typography>
          </Card>
        </>}

        {revoked.length > 0 && (
          <Accordion disableGutters sx={{ "&::before": { display: "none" }, border: "1px solid", borderColor: "divider", borderRadius: "12px !important" }}>
            <AccordionSummary expandIcon={<span aria-hidden="true">▾</span>}>
              <Typography fontWeight={600} fontSize="var(--fs-13)">{pushText(de, "revokedKeys", { count: revoked.length })}</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ p: 0 }}>
              {revoked.map((key) => (
                <Stack key={key.id} direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" gap={1} sx={{ px: 2, py: 1.25, borderTop: "1px solid", borderColor: "divider" }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={600} fontSize="var(--fs-13)" noWrap>{key.name}</Typography>
                    <Typography sx={mono} color="text.secondary">{key.keyPrefix}…</Typography>
                  </Box>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                    <Typography variant="caption" color="text.secondary">
                      {pushText(de, "revoked", { date: key.revokedAt ? date(key.revokedAt) : "" })}{key.lastUsedAt ? ` · ${pushText(de, "lastUsed", { date: date(key.lastUsedAt) })}` : ` · ${pushText(de, "neverUsed")}`}
                    </Typography>
                    <Tooltip title={pushText(de, "deletePermanently")}>
                      <span>
                        <IconButton size="small" color="error" aria-label={pushText(de, "deleteLabel", { name: key.name })} disabled={!canEdit || busy} onClick={() => setDeleteTarget(key)}>
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </Stack>
              ))}
            </AccordionDetails>
          </Accordion>
        )}
      </Stack>

      <Snackbar open={Boolean(copyToast)} autoHideDuration={2200} onClose={() => setCopyToast("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={copyFailed ? "error" : "success"} variant="filled" onClose={() => setCopyToast("")} sx={{ width: "100%" }}>{copyToast}</Alert>
      </Snackbar>

      <Dialog open={createOpen} onClose={() => { if (!busy) { setCreateOpen(false); trackNamedWebsiteEvent("push_key_creation_cancelled"); } }} fullWidth maxWidth="xs">
        <DialogTitle>{pushText(de, "createTitle")}</DialogTitle>
        <DialogContent>
          <Stack gap={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{pushText(de, "createHelp")}</Typography>
            <TextField
              autoFocus
              required
              fullWidth
              label={pushText(de, "keyName")}
              placeholder={pushText(de, "keyPlaceholder")}
              value={keyName}
              onChange={(event) => { setKeyName(event.target.value); setFormError(""); }}
              inputProps={{ maxLength: 80 }}
              error={Boolean(formError)}
              helperText={formError || `${keyName.length}/80`}
              onKeyDown={(event) => { if (event.key === "Enter" && !busy) void createKey(); }}
            />
            <Typography variant="caption" color="text.secondary">{pushText(de, "permission")}</Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setCreateOpen(false); trackNamedWebsiteEvent("push_key_creation_cancelled"); }} disabled={busy}>{pushText(de, "cancel")}</Button>
          <Button variant="contained" onClick={() => void createKey()} disabled={!canEdit || busy}>
            {busy ? pushText(de, "creating") : pushText(de, "createKey")}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(revokeTarget)} onClose={() => { if (!busy) { setRevokeTarget(null); trackNamedWebsiteEvent("push_key_revocation_cancelled"); } }} fullWidth maxWidth="xs">
        <DialogTitle>{pushText(de, "revokeQuestion", { name: revokeTarget?.name ?? "" })}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">{pushText(de, "revokeHelp")}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setRevokeTarget(null); trackNamedWebsiteEvent("push_key_revocation_cancelled"); }} disabled={busy}>{pushText(de, "cancel")}</Button>
          <Button color="error" variant="contained" onClick={() => void confirmRevoke()} disabled={busy}>{busy ? pushText(de, "revoking") : pushText(de, "revokeKey")}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => { if (!busy) { setDeleteTarget(null); trackNamedWebsiteEvent("push_key_deletion_cancelled"); } }} fullWidth maxWidth="xs">
        <DialogTitle>{pushText(de, "deleteQuestion", { name: deleteTarget?.name ?? "" })}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {pushText(de, "deleteHelp")}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setDeleteTarget(null); trackNamedWebsiteEvent("push_key_deletion_cancelled"); }} disabled={busy}>{pushText(de, "cancel")}</Button>
          <Button color="error" variant="contained" onClick={() => void confirmDelete()} disabled={busy}>
            {busy ? pushText(de, "deleting") : pushText(de, "deletePermanently")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
