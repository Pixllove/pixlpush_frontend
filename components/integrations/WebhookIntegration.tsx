"use client";

import { formatUserDateTime, formatUserTime } from "@/lib/timezone";

import { useEffect, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowForwardRounded,
  ArrowBackRounded,
  BoltRounded,
  InfoOutlined,
  LayersRounded,
  StorefrontRounded,
  SyncRounded,
  VisibilityOffRounded,
  VisibilityRounded,
  WebhookRounded,
} from "@mui/icons-material";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  InputAdornment,
  InputBase,
  Skeleton,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import DataSyncMigrations from "@/components/dashboard/DataSyncMigrations";
import WebhookPush from "./WebhookPush";
import SettingsStatus from "@/components/dashboard/SettingsStatus";
import { useCurrentUser } from "@/hooks/auth/use-current-user";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useIntegration } from "@/hooks/projects/use-project-settings";
import { dataSyncApi, integrationsApi } from "@/lib/projects/api";
import { integrationStatus } from "./registry";
import WebhookDeveloperGuide from "./WebhookDeveloperGuide";
import WebhookMapping, { webhookSwitchSx } from "./WebhookMapping";
import { useTranslation } from "@/components/i18n/LanguageProvider";

const errorText = (error: unknown) =>
  (error as { message?: string })?.message ??
  "Something went wrong. Please try again.";
/** Exact error from the customer's backend, like a developer console would show it. */
function TechnicalDetails({ error }: { error: unknown }) {
  const { language } = useTranslation();
  const de = language === "de";
  const { code, details } = (error ?? {}) as { code?: string; details?: Record<string, unknown> };
  if (!details || typeof details !== "object" || !("upstreamError" in details || "upstreamStatus" in details)) return null;
  const rows: [string, unknown][] = [
    [de ? "Fehlercode" : "Error code", code],
    [de ? "Anfrage" : "Request", details.request],
    [de ? "Antwortstatus" : "Response status", details.upstreamStatus ? `${details.upstreamStatus} ${details.upstreamStatusText ?? ""}`.trim() : null],
    [de ? "Antwortfehler" : "Response error", details.upstreamError],
  ];
  const text = rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
  return (
    <Box component="details" sx={{ mt: 1 }}>
      <Box component="summary" sx={{ cursor: "pointer", fontWeight: 600 }}>{de ? "Technische Details" : "Technical details"}</Box>
      <Box component="pre" sx={{ mt: 1, p: 1.5, borderRadius: 1, bgcolor: "action.hover", fontSize: 12, whiteSpace: "pre-wrap", wordBreak: "break-all", fontFamily: "monospace" }}>
        {text}
      </Box>
      <Button size="small" onClick={() => navigator.clipboard?.writeText(text)}>{de ? "Kopieren" : "Copy"}</Button>
    </Box>
  );
}

/**
 * A URL next to a password field looks like a login form, so browser autofill and
 * password-manager extensions rewrite it while React writes it back, which loops.
 */
const noAutofill = {
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-bwignore": true,
  "data-form-type": "other",
} as const;
const bareInputSx = {
  mt: 0.5,
  px: 1.5,
  py: 0.5,
  border: "1px solid",
  borderColor: "divider",
  borderRadius: 1.5,
  "&.Mui-focused": { borderColor: "primary.main" },
} as const;
const mono = {
  fontFamily: "var(--pp-mono)",
  fontSize: "var(--fs-12)",
} as const;
const purchaseMethodCardSx = {
  p: { xs: 1.5, sm: 2 },
  borderColor: "divider",
  bgcolor: "#f8f5ff",
  borderRadius: 2,
} as const;
const purchaseTimingBadgeSx = {
  bgcolor: "#ece3fb",
  color: "primary.main",
  border: "1px solid rgba(91, 33, 182, 0.2)",
  fontWeight: 600,
} as const;
const purchaseFlowSourceChipSx = {
  bgcolor: "#ece3fb",
  color: "#4c1d95",
  border: "1px solid rgba(91, 33, 182, 0.22)",
  fontWeight: 600,
  "& .MuiChip-icon": { color: "#5b21b6" },
} as const;
const purchaseFlowTargetChipSx = {
  bgcolor: "#5b21b6",
  color: "#ffffff",
  fontWeight: 600,
  "& .MuiChip-icon": { color: "#ffffff" },
} as const;

function StepItem({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children?: ReactNode;
}) {
  return (
    <Stack direction="row" gap={1.5}>
      <Box
        sx={{
          width: 26,
          height: 26,
          flexShrink: 0,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          bgcolor: "primary.main",
          color: "primary.contrastText",
          fontSize: "var(--fs-12)",
          fontWeight: 600,
        }}
      >
        {n}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" fontWeight={600}>
          {title}
        </Typography>
        {children}
      </Box>
    </Stack>
  );
}

export default function WebhookIntegration() {
  const { language } = useTranslation();
  const de = language === "de";
  const w = (key: string, values: Record<string, string | number> = {}) => {
    const english: Record<string, string> = {
      back: "All integrations", connected: "Connected", notConnected: "Not connected", connect: "Connect", connecting: "Connecting…",
      upgrade: "Upgrade plan", planLimit: "Plan limit reached", planLimitText: "Your plan's reachable-user limit is full. New users are imported and wait until you upgrade.",
      permission: "Only owners, admins and developers can change this connection.", intro: "Keeps your users’ subscription and account status up to date in PixlPush, automatically, from your own server.",
      steps: "Connect in 3 steps", step1: "Copy the AI prompt or send the instructions", step1Text: "Give the prompt to your AI coding assistant, or email the setup guide to your developer. Either way you get back a URL and a token.",
      step2: "Connect purchase events", step2Text: "Choose one method or use both. Historical sync imports past purchases and keeps new data up to date; real-time events arrive instantly.",
      historical: "Historical & ongoing sync", everyTwo: "Every 2 minutes", historicalText: "Import past purchases and keep new data up to date.", history: "History", pixlpush: "PixlPush", server: "Your server", realtime: "Real-time webhook", instant: "Instant", realtimeText: "Send each purchase as it happens.",
      serverUrl: "Server URL", token: "Token", webhookToken: "Webhook token", hideWebhookToken: "Hide webhook token", revealWebhookToken: "Reveal webhook token", savedToken: "Saved token is kept — leave empty to reuse it", storedEncryptedReveal: "Stored encrypted. Use the eye to reveal the token.", storedEncrypted: "Stored encrypted after connecting.",
      historicalStarts: "Historical import starts after connecting. Automatic sync repeats every 2 minutes while enabled.",
      importPaused: "Import paused · last batch", importingLast: "Importing · last batch", lastSynced: "Last synced", waitingFirst: "Waiting for first sync", nextPaused: "Next sync: paused until you upgrade", nextContinues: "Next sync: continues automatically", nextContinuous: "Next sync: runs continuously until your history is imported, then every 2 minutes", paused: "Paused", syncing: "Syncing…", syncNow: "Sync now", importing: "Importing…", applying: "Applying {{count}}…", importApplying: "Importing · {{count}} to apply", automatic: "Automatic sync", disconnecting: "Disconnecting…", disconnect: "Disconnect",
      loadingRealtime: "Loading your real-time webhook settings…", afterHistory: "Your webhook URL and push keys will be available after the first history sync.", connectHistory: "Connect your history feed below to set up the webhook URL and manage push keys.",
      step3: "Map data", step3Text: "Choose what to sync from your server. Older events in your feed are stored too, so users are placed right away; journey participants stay staged until you switch over.", availableSync: "Available once the first sync finishes.", availableConnect: "Available after you connect your server.",
    };
    const german: Record<string, string> = {
      back: "Alle Integrationen", connected: "Verbunden", notConnected: "Nicht verbunden", connect: "Verbinden", connecting: "Wird verbunden…",
      upgrade: "Tarif upgraden", planLimit: "Tariflimit erreicht", planLimitText: "Das Limit der erreichbaren Nutzer für deinen Tarif ist ausgeschöpft. Neue Nutzer werden importiert und warten, bis du deinen Tarif upgradest.",
      permission: "Nur Eigentümer, Administratoren und Entwickler können diese Verbindung ändern.", intro: "Hält den Abo- und Kontostatus deiner Nutzer automatisch über deinen eigenen Server in PixlPush aktuell.",
      steps: "In 3 Schritten verbinden", step1: "KI-Prompt kopieren oder Anleitung senden", step1Text: "Gib den Prompt deinem KI-Coding-Assistenten oder sende die Einrichtungsanleitung per E-Mail an deinen Entwickler. In beiden Fällen erhältst du eine URL und ein Token.",
      step2: "Kaufereignisse verbinden", step2Text: "Wähle eine Methode oder nutze beide. Der historische Abgleich importiert vergangene Käufe und hält neue Daten aktuell; Echtzeitereignisse treffen sofort ein.",
      historical: "Historischer und laufender Abgleich", everyTwo: "Alle 2 Minuten", historicalText: "Vergangene Käufe importieren und neue Daten aktuell halten.", history: "Verlauf", pixlpush: "PixlPush", server: "Dein Server", realtime: "Echtzeit-Webhook", instant: "Sofort", realtimeText: "Jeden Kauf sofort übermitteln.",
      serverUrl: "Server-URL", token: "Token", webhookToken: "Webhook-Token", hideWebhookToken: "Webhook-Token ausblenden", revealWebhookToken: "Webhook-Token anzeigen", savedToken: "Gespeichertes Token ist vorhanden – leer lassen, um es wiederzuverwenden", storedEncryptedReveal: "Verschlüsselt gespeichert. Über das Auge kannst du das Token anzeigen.", storedEncrypted: "Nach dem Verbinden verschlüsselt gespeichert.",
      historicalStarts: "Der historische Import startet nach dem Verbinden. Der automatische Abgleich läuft bei Aktivierung alle 2 Minuten.",
      importPaused: "Import pausiert · letzter Stapel", importingLast: "Import läuft · letzter Stapel", lastSynced: "Zuletzt abgeglichen", waitingFirst: "Warten auf den ersten Abgleich", nextPaused: "Nächster Abgleich: pausiert, bis du upgradest", nextContinues: "Nächster Abgleich: wird automatisch fortgesetzt", nextContinuous: "Nächster Abgleich: läuft kontinuierlich, bis der Verlauf importiert ist, danach alle 2 Minuten", paused: "Pausiert", syncing: "Abgleich läuft…", syncNow: "Jetzt abgleichen", importing: "Import läuft…", applying: "{{count}} werden angewendet…", importApplying: "Import läuft · {{count}} werden angewendet", automatic: "Automatischer Abgleich", disconnecting: "Verbindung wird getrennt…", disconnect: "Trennen",
      loadingRealtime: "Einstellungen für den Echtzeit-Webhook werden geladen…", afterHistory: "Deine Webhook-URL und Push-Schlüssel sind nach dem ersten historischen Abgleich verfügbar.", connectHistory: "Verbinde unten deinen historischen Datenfeed, um die Webhook-URL einzurichten und Push-Schlüssel zu verwalten.",
      step3: "Daten zuordnen", step3Text: "Wähle aus, was von deinem Server synchronisiert werden soll. Ältere Ereignisse in deinem Feed werden ebenfalls gespeichert, damit Nutzer sofort zugeordnet werden; Journey-Teilnehmer bleiben zurückgestellt, bis du umstellst.", availableSync: "Verfügbar nach Abschluss des ersten Abgleichs.", availableConnect: "Verfügbar, nachdem du deinen Server verbunden hast.",
    };
    return (de ? german : english)[key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? `{{${name}}}`));
  };
  const { active } = useActiveProject();
  const { account } = useCurrentUser();
  const projectId = active?.id;
  // TEMPORARY: every project member can use the webhook (matches the backend for now).
  const canEdit = Boolean(active);
  const canControl = Boolean(active);
  const { query, connect, setSyncEnabled, syncNow, disconnect } =
    useIntegration(projectId, "webhook");
  const settings = query.data;
  const connected = settings?.connected ? settings : undefined;
  // After Disconnect the server keeps the URL and encrypted token, so reconnecting is one click.
  const kept = settings && !settings.connected ? settings : undefined;
  const savedUrl = kept?.serverUrl ?? "";
  const tokenKept = Boolean(kept?.tokenSaved);
  const lastSyncAt = connected?.lastCheckedAt ?? connected?.lastSyncedAt;
  const nextSyncAt = connected?.syncEnabled ? connected.nextSyncAt : undefined;
  // Cron-like: "Syncing…" while the worker runs (server-reported lock), or for up to 90 s after a
  // sync is due (the worker cron picks it up within a minute). Otherwise "Sync now" + next time.
  // "Sync now" just makes it due now, so it follows exactly the same path.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  const overdueMs = connected?.syncEnabled && connected.nextSyncAt ? now - new Date(connected.nextSyncAt).getTime() : -1;
  const applying = connected?.applying ?? 0;
  // Plan limit: toast while the plan is full and more users start waiting (not on every poll). Profiles
  // rejected under an earlier, smaller plan are re-queued on their own, so they never mean "full".
  const planLimited = connected?.planLimited ?? 0;
  const limitReached = Boolean(connected?.limitReached);
  const waiting = (connected?.waiting ?? 0) + planLimited;
  const [planToastAt, setPlanToastAt] = useState(0);
  const [planToastOpen, setPlanToastOpen] = useState(false);
  useEffect(() => {
    if (!limitReached) {
      setPlanToastAt(0);
      setPlanToastOpen(false);
    } else if (waiting > planToastAt) {
      setPlanToastAt(waiting);
      setPlanToastOpen(true);
    }
  }, [limitReached, waiting, planToastAt]);
  const syncPaused = Boolean(connected?.syncPaused);
  // The import stopped on an error (shown below the button) and nothing is running: not "Importing".
  const importPaused = Boolean(connected?.importing && connected.syncEnabled && connected.lastError && !connected.fetching && applying === 0);
  const busySync = !syncPaused && (importPaused ? syncNow.isPending : syncNow.isPending || Boolean(connected?.fetching) || applying > 0 || Boolean(connected?.importing && connected.syncEnabled) || (overdueMs >= 0 && overdueMs < 90_000));
  const status = integrationStatus(settings);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [savedToken, setSavedToken] = useState("");
  // Disconnected but kept: load the saved token into the field, masked until the eye is clicked.
  const [keptToken, setKeptToken] = useState("");
  useEffect(() => {
    if (!tokenKept || !projectId || !canEdit) return;
    let live = true;
    integrationsApi
      .revealWebhookToken(projectId)
      .then((result) => live && (setKeptToken(result.token), setToken(result.token)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tokenKept, projectId, canEdit]);
  const [showSavedToken, setShowSavedToken] = useState(false);
  const [revealingSavedToken, setRevealingSavedToken] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<unknown>(null);

  useEffect(() => {
    setSavedToken("");
    setShowSavedToken(false);
  }, [projectId, connected?.connectedAt]);

  // Created by the first sync after connecting; the extras need it.
  const sources = useQuery({
    queryKey: ["projects", projectId, "data-sync", "sources"],
    queryFn: () => dataSyncApi.sources(projectId!),
    enabled: Boolean(projectId && connected),
  });
  const source =
    connected &&
    sources.data?.find(
      (item) => item.name === "Webhook" && item.environment === "production",
    );

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(errorText(cause));
      setErrorDetails(cause);
    }
  };
  const submit = () =>
    run(async () => {
      await connect.mutateAsync({ url: url.trim() || savedUrl, token: token.trim() });
      setUrl("");
      setToken("");
      setShowToken(false);
    });

  const revealSavedToken = async () => {
    if (savedToken) {
      setShowSavedToken((visible) => !visible);
      return;
    }
    if (!projectId) return;
    setError("");
    setRevealingSavedToken(true);
    try {
      const result = await integrationsApi.revealWebhookToken(projectId);
      setSavedToken(result.token);
      setShowSavedToken(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setRevealingSavedToken(false);
    }
  };

  return (
    <Stack gap={2.5}>
      <Button
        component={NextLink}
        href="/dashboard/integrations"
        startIcon={<ArrowBackRounded />}
        sx={{ alignSelf: "flex-start" }}
      >
        {w("back")}
      </Button>
      {query.isError && (
        <Alert severity="error">{errorText(query.error)}</Alert>
      )}
      <Snackbar
        open={planToastOpen}
        autoHideDuration={10_000}
        onClose={(_, reason) => reason !== "clickaway" && setPlanToastOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="warning"
          variant="filled"
          onClose={() => setPlanToastOpen(false)}
          action={
            <Button component={NextLink} href="/dashboard/billing" color="inherit" size="small">
              {w("upgrade")}
            </Button>
          }
          sx={{ width: "100%", alignItems: "center" }}
        >
          <AlertTitle sx={{ mb: 0.25 }}>{w("planLimit")}</AlertTitle>
          {w("planLimitText")}
        </Alert>
      </Snackbar>
      {error && (
        <Alert severity="error" onClose={() => { setError(""); setErrorDetails(null); }}>
          {error}
          <TechnicalDetails error={errorDetails} />
        </Alert>
      )}
      {!canEdit && active && (
        <Alert severity="info">
          {w("permission")}
        </Alert>
      )}

      <Card className="saas-card">
        <Stack direction="row" gap={1.5} alignItems="flex-start">
          <Box className="integration-icon">
            <WebhookRounded />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
              <Typography variant="h3">Webhook</Typography>
              {status ? (
                <SettingsStatus tone={status.tone}>
                  {status.label}
                </SettingsStatus>
              ) : (
                <Chip size="small" variant="outlined" label={w("notConnected")} />
              )}
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {w("intro")}
            </Typography>
          </Box>
        </Stack>
      </Card>

      {query.isLoading && <Skeleton height={120} />}

      {settings && (
        <Card className="saas-card">
          <Stack gap={3}>
            <Typography variant="h4">{w("steps")}</Typography>
            <StepItem n={1} title={w("step1")}>
              <Typography variant="caption" color="text.secondary">
                {w("step1Text")}
              </Typography>
              <WebhookDeveloperGuide projectId={projectId} />
            </StepItem>

            <StepItem n={2} title={w("step2")}>
              <Typography variant="caption" color="text.secondary">
                {w("step2Text")}
              </Typography>
              <Stack gap={1.5} sx={{ mt: 1.5 }}>
                <Card variant="outlined" sx={purchaseMethodCardSx}>
                  <Stack gap={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}>
                      <Stack direction="row" gap={1.25} alignItems="center">
                        <Box sx={{ width: 40, height: 40, borderRadius: 1.5, display: "grid", placeItems: "center", bgcolor: "#ece3fb", color: "primary.main" }}>
                          <SyncRounded />
                        </Box>
                        <Box>
                          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                            <Typography variant="body2" fontWeight={600}>{w("historical")}</Typography>
                            <Chip size="small" label={w("everyTwo")} sx={purchaseTimingBadgeSx} />
                          </Stack>
                          <Typography variant="caption" color="text.secondary">{w("historicalText")}</Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" alignItems="center" gap={0.75} sx={{ pl: { xs: 6.25, sm: 0 } }}>
                        <Chip size="small" icon={<SyncRounded />} label={w("history")} sx={purchaseFlowSourceChipSx} />
                        <ArrowForwardRounded fontSize="small" color="action" />
                        <Chip size="small" icon={<LayersRounded />} label={w("pixlpush")} sx={purchaseFlowTargetChipSx} />
                      </Stack>
                    </Stack>
                    {connected ? (
                      <Stack gap={1.5} sx={{ mt: 1 }}>
                        <Box component="label" sx={{ display: "block" }}>
                          <Typography variant="caption" color="text.secondary">
                            {w("serverUrl")}
                          </Typography>
                          <InputBase
                            fullWidth
                            value={connected.serverUrl ?? `https://${connected.accountLabel}`}
                            inputProps={{
                              ...noAutofill,
                              "aria-label": "Server URL",
                              readOnly: true,
                              spellCheck: false,
                            }}
                            sx={bareInputSx}
                          />
                        </Box>
                        <Box component="label" sx={{ display: "block" }}>
                          <Typography variant="caption" color="text.secondary">
                            {w("token")}
                          </Typography>
                          <InputBase
                            fullWidth
                            type="text"
                            value={showSavedToken ? savedToken : "•".repeat(32)}
                            inputProps={{
                              ...noAutofill,
                              "aria-label": w("webhookToken"),
                              readOnly: true,
                              spellCheck: false,
                            }}
                            sx={bareInputSx}
                            endAdornment={
                              <InputAdornment position="end">
                                <IconButton
                                  edge="end"
                                  size="small"
                                  disabled={!canEdit || revealingSavedToken}
                                  aria-label={showSavedToken ? w("hideWebhookToken") : w("revealWebhookToken")}
                                  onClick={() => void revealSavedToken()}
                                >
                                  {revealingSavedToken ? (
                                    <CircularProgress size={16} />
                                  ) : showSavedToken ? (
                                    <VisibilityOffRounded fontSize="small" />
                                  ) : (
                                    <VisibilityRounded fontSize="small" />
                                  )}
                                </IconButton>
                              </InputAdornment>
                            }
                          />
                          <Typography variant="caption" color="text.secondary">
                            {w("storedEncryptedReveal")}
                          </Typography>
                        </Box>
                      </Stack>
                    ) : (
                      <Stack
                        gap={1.5}
                        sx={{ mt: 1 }}
                        component="form"
                        autoComplete="off"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submit();
                        }}
                      >
                        {/*
                          Bare inputs on purpose: TextField's FormControl tracks "filled" state, and
                          autofill/password-manager extensions rewriting these fields made it loop
                          ("Maximum update depth exceeded"). InputBase outside a FormControl has no
                          such state. Uncontrolled too: React never writes the value back.
                        */}
                        <Box component="label" sx={{ display: "block" }}>
                          <Typography variant="caption" color="text.secondary">
                            {w("serverUrl")}
                          </Typography>
                          <InputBase
                            fullWidth
                            placeholder="https://api.example.com/pixlpush/events"
                            key={savedUrl}
                            defaultValue={savedUrl}
                            disabled={!canEdit}
                            autoComplete="off"
                            inputProps={{ ...noAutofill, "aria-label": "Server URL", spellCheck: false }}
                            onChange={(event) => setUrl(event.target.value)}
                            sx={bareInputSx}
                          />
                        </Box>
                        <Box component="label" sx={{ display: "block" }}>
                          <Typography variant="caption" color="text.secondary">
                            {w("token")}
                          </Typography>
                          <InputBase
                            fullWidth
                            // Masked text, not type="password": a URL plus a password field looks like
                            // a login form to password managers.
                            type="text"
                            key={keptToken}
                            defaultValue={keptToken}
                            placeholder={tokenKept ? w("savedToken") : undefined}
                            disabled={!canEdit}
                            autoComplete="off"
                            inputProps={{
                              ...noAutofill,
                              "aria-label": w("token"),
                              spellCheck: false,
                              style: showToken ? undefined : ({ WebkitTextSecurity: "disc" } as React.CSSProperties),
                            }}
                            onChange={(event) => setToken(event.target.value)}
                            sx={bareInputSx}
                            endAdornment={
                              <InputAdornment position="end">
                                <IconButton
                                  edge="end"
                                  size="small"
                                  aria-label={showToken ? (de ? "Token ausblenden" : "Hide token") : (de ? "Token anzeigen" : "Show token")}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    setShowToken((on) => !on);
                                  }}
                                >
                                  {showToken ? (
                                    <VisibilityOffRounded fontSize="small" />
                                  ) : (
                                    <VisibilityRounded fontSize="small" />
                                  )}
                                </IconButton>
                              </InputAdornment>
                            }
                          />
                          <Typography variant="caption" color="text.secondary">
                            {w("storedEncrypted")}
                          </Typography>
                        </Box>
                        <Stack direction="row" gap={1}>
                          <Button
                            type="submit"
                            variant="contained"
                            disabled={
                              !canEdit ||
                              connect.isPending ||
                              !(url.trim() || savedUrl) ||
                              (token.trim().length < 8 && !(tokenKept && !token.trim()))
                            }
                            startIcon={
                              connect.isPending ? (
                                <CircularProgress size={16} color="inherit" />
                              ) : undefined
                            }
                          >
                            {connect.isPending ? w("connecting") : w("connect")}
                          </Button>
                        </Stack>
                      </Stack>
                    )}
                    <Stack direction="row" gap={1} alignItems="flex-start" sx={{ pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
                      <InfoOutlined fontSize="small" color="primary" />
                      <Typography variant="caption" color="text.secondary">
                        {w("historicalStarts")}
                      </Typography>
                    </Stack>
                    {connected && limitReached && (
                      <Alert
                        severity="warning"
                        variant="outlined"
                        action={
                          <Button component={NextLink} href="/dashboard/billing" variant="contained" color="warning" size="small" sx={{ whiteSpace: "nowrap" }}>
                            {w("upgrade")}
                          </Button>
                        }
                        sx={{ alignItems: "center", borderRadius: 1.5 }}
                      >
                        <AlertTitle sx={{ mb: 0.25 }}>{syncPaused ? (de ? "Abgleich pausiert: Tariflimit erreicht" : "Sync paused: plan limit reached") : w("planLimit")}</AlertTitle>
                        {waiting > 0 ? `${waiting.toLocaleString()} users are waiting for a bigger plan. ` : ""}
                        {syncPaused
                          ? (de ? "Es können keine weiteren Nutzer warten. Upgrade deinen Tarif, um fortzufahren." : "No more users can wait, so sync is paused. Upgrade to continue.")
                          : (de ? "Der Abgleich läuft weiter: Neue Nutzer werden importiert, können aber nicht angeschrieben werden. Nach dem Upgrade werden die ältesten automatisch erreichbar." : "Sync keeps running: new users are imported but can't be messaged. When you upgrade, the oldest become reachable automatically.")}
                      </Alert>
                    )}
                    {connected && (
                      <Box sx={{ p: 1.5, bgcolor: "#ece3fb", border: "1px solid rgba(91, 33, 182, 0.12)", borderRadius: 1.5 }}>
                        <Stack
                          direction={{ xs: "column", xl: "row" }}
                          gap={1.5}
                          justifyContent="space-between"
                          alignItems={{ xl: "center" }}
                        >
                          <Stack direction="row" gap={1} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
                            <Stack
                              direction={{ xs: "column", sm: "row" }}
                              gap={{ xs: 0.25, sm: 1.5 }}
                              flexWrap="wrap"
                              sx={{ minWidth: 0 }}
                            >
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: { sm: "nowrap" } }}>
                                {importPaused ? w("importPaused") : connected.importing ? w("importingLast") : w("lastSynced")}: {lastSyncAt
                                  ? formatUserDateTime(lastSyncAt)
                                  : w("waitingFirst")}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: { sm: "nowrap" } }}>
                                {syncPaused
                                  ? w("nextPaused")
                                  : importPaused
                                  ? w("nextContinues")
                                  : connected.importing && connected.syncEnabled
                                  ? w("nextContinuous")
                                  : `${de ? "Nächster Abgleich" : "Next sync"}: ${nextSyncAt ? formatUserTime(nextSyncAt) : w("paused")}`}
                              </Typography>
                            </Stack>
                          </Stack>
                          <Stack
                            direction={{ xs: "column", sm: "row" }}
                            gap={1.5}
                            alignItems={{ sm: "center" }}
                            sx={{ flexShrink: 0 }}
                          >
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={!canEdit || !connected.syncEnabled || busySync}
                              onClick={() => (syncPaused ? setPlanToastOpen(true) : run(() => syncNow.mutateAsync()))}
                              startIcon={busySync ? <CircularProgress size={16} color="inherit" /> : undefined}
                              sx={{ minWidth: 104, minHeight: 36, whiteSpace: "nowrap" }}
                            >
                              {importPaused
                                ? busySync ? w("syncing") : w("syncNow")
                                : syncPaused
                                ? w("syncNow")
                                : connected.importing && connected.syncEnabled
                                ? applying > 0 ? w("importApplying", { count: applying.toLocaleString() }) : w("importing")
                                : applying > 0 ? w("applying", { count: applying.toLocaleString() }) : busySync ? w("syncing") : w("syncNow")}
                            </Button>
                            <FormControlLabel
                              sx={{
                                ml: 0,
                                mr: 0,
                                gap: 1,
                                whiteSpace: "nowrap",
                                "& .MuiFormControlLabel-label": { lineHeight: 1.2 },
                              }}
                              label={w("automatic")}
                              control={
                                <Switch
                                  size="small"
                                  sx={webhookSwitchSx}
                                  checked={connected.syncEnabled}
                                  disabled={!canEdit || setSyncEnabled.isPending}
                                  onChange={(_, on) => run(() => setSyncEnabled.mutateAsync(on))}
                                />
                              }
                            />
                            <Button
                              size="small"
                              color="error"
                              disabled={!canEdit || disconnect.isPending}
                              onClick={() => run(() => disconnect.mutateAsync())}
                              sx={{ minHeight: 36, whiteSpace: "nowrap" }}
                            >
                              {disconnect.isPending ? w("disconnecting") : w("disconnect")}
                            </Button>
                          </Stack>
                        </Stack>
                        {connected.lastError && (
                          <Alert severity="warning" sx={{ mt: 1 }}>
                            {connected.lastError}
                          </Alert>
                        )}
                      </Box>
                    )}
                  </Stack>
                </Card>

                <Card variant="outlined" sx={purchaseMethodCardSx}>
                  <Stack gap={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}>
                      <Stack direction="row" gap={1.25} alignItems="center">
                        <Box sx={{ width: 40, height: 40, borderRadius: 1.5, display: "grid", placeItems: "center", bgcolor: "#ece3fb", color: "primary.main" }}>
                          <BoltRounded />
                        </Box>
                        <Box>
                          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                            <Typography variant="body2" fontWeight={600}>{w("realtime")}</Typography>
                            <Chip size="small" label={w("instant")} sx={purchaseTimingBadgeSx} />
                          </Stack>
                          <Typography variant="caption" color="text.secondary">{w("realtimeText")}</Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" alignItems="center" gap={0.75} sx={{ pl: { xs: 6.25, sm: 0 } }}>
                        <Chip size="small" icon={<StorefrontRounded />} label={w("server")} sx={purchaseFlowSourceChipSx} />
                        <ArrowForwardRounded fontSize="small" color="action" />
                        <Chip size="small" icon={<LayersRounded />} label={w("pixlpush")} sx={purchaseFlowTargetChipSx} />
                      </Stack>
                    </Stack>
                    {connected?.pushUrl && source && projectId ? (
                      <WebhookPush projectId={projectId} sourceId={source.id} pushUrl={connected.pushUrl} canEdit={canControl} />
                    ) : connected && sources.isLoading ? (
                      <Alert severity="info">{w("loadingRealtime")}</Alert>
                    ) : connected ? (
                      <Alert severity="info">{w("afterHistory")}</Alert>
                    ) : (
                      <Alert severity="info" icon={<InfoOutlined />}>
                        {w("connectHistory")}
                      </Alert>
                    )}
                  </Stack>
                </Card>


              </Stack>
            </StepItem>

            <StepItem n={3} title={w("step3")}>
              <Typography
                variant="caption"
                color="text.secondary"
                component="p"
                sx={{ mb: 1.5 }}
              >
                {w("step3Text")}
              </Typography>
              {source && projectId ? (
                <WebhookMapping
                  key={`${projectId}:${source.id}`}
                  projectId={projectId}
                  sourceId={source.id}
                  canEdit={canControl}
                  journeys={
                    <DataSyncMigrations
                      projectId={projectId}
                      accountId={account?.id}
                      canEdit={canEdit}
                      canControl={canControl}
                    />
                  }
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {connected
                    ? w("availableSync")
                    : w("availableConnect")}
                </Typography>
              )}
            </StepItem>
          </Stack>
        </Card>
      )}
    </Stack>
  );
}
