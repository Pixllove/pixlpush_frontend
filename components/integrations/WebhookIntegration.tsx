"use client";

import { formatUserDateTime } from "@/lib/timezone";

import { useEffect, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  IconButton,
  InputAdornment,
  InputBase,
  Skeleton,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DataSyncMigrations from "@/components/dashboard/DataSyncMigrations";
import WebhookPush from "./WebhookPush";
import WebhookSyncStatus from "./WebhookSyncStatus";
import SettingsStatus from "@/components/dashboard/SettingsStatus";
import { useCurrentUser } from "@/hooks/auth/use-current-user";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useIntegration } from "@/hooks/projects/use-project-settings";
import { dataSyncApi, integrationsApi } from "@/lib/projects/api";
import { integrationStatus } from "./registry";
import WebhookDeveloperGuide from "./WebhookDeveloperGuide";
import WebhookMapping, { receivedEventsQuery, webhookSampleQuery, webhookSwitchSx } from "./WebhookMapping";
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
      steps: "Connect in 4 steps", step1: "Copy the AI prompt or send the instructions", step1Text: "Give the prompt to your AI coding assistant, or email the setup guide to your developer. Either way you get back a URL and a token.",
      step2: "Real-time webhook", step2Text: "Always on. Your server sends each new purchase or account change the moment it happens. New users and app events come from the SDK.", stepData: "Connect your data", stepDataText: "History import, once: your existing users with their purchases, segments and journey steps.", part1: "2.1 · Old data: history import (runs once)", part2: "2.2 · New purchases: real-time webhook (always on)", switchTitle: "Import complete. Your old tool\u2019s journeys are still running", switchText: "Press \u201cSync now\u201d any time for their latest counts. When you switch, PixlPush pauses the journeys on your server at that exact moment and each user continues in PixlPush at the step they stopped on, without repeating messages they already got.", switchButton: "Switch journeys to PixlPush",
      historical: "History import", everyTwo: "One time", historicalText: "Import existing users with their purchases, segments and journey steps, once.", history: "History", pixlpush: "PixlPush", server: "Your server", realtime: "Real-time webhook", instant: "Instant", realtimeText: "Send each purchase as it happens.",
      serverUrl: "Server URL", token: "Token", webhookToken: "Webhook token", hideWebhookToken: "Hide webhook token", revealWebhookToken: "Reveal webhook token", savedToken: "Saved token is kept — leave empty to reuse it", storedEncryptedReveal: "Stored encrypted. Use the eye to reveal the token.", storedEncrypted: "Stored encrypted after connecting.",
      historicalStarts: "The import starts after connecting. After it, PixlPush stops reading the history feed; press \u201cSync now\u201d to fetch the latest changes (for example fresh journey counts). Live changes keep arriving through the real-time webhook and the SDK. Disconnecting pauses it; connecting again continues where it stopped.",
      importPaused: "Import paused · last batch", importingLast: "Importing · last batch", lastSynced: "Last synced", waitingFirst: "Waiting for first sync", nextPaused: "Next sync: paused until you upgrade", nextContinues: "Next sync: continues automatically", nextContinuous: "Runs until your history is imported, then stops", paused: "Paused", syncing: "Syncing…", syncNow: "Sync now", importing: "Importing…", applying: "Applying {{count}}…", importApplying: "Importing · {{count}} to apply", automatic: "Automatic sync", disconnecting: "Disconnecting…", disconnect: "Disconnect",
      loadingRealtime: "Loading your real-time webhook settings…", afterHistory: "Only owners, admins and developers can set up the real-time webhook.", connectHistory: "Setting up your real-time webhook…",
      step3: "Map data", step3Text: "Choose what to sync from your server. Older events in your feed are stored too, so users are placed right away; journey participants stay staged until you switch over.", availableSync: "Available once the first sync finishes.", availableConnect: "Available after you connect your server.",
    };
    const german: Record<string, string> = {
      back: "Alle Integrationen", connected: "Verbunden", notConnected: "Nicht verbunden", connect: "Verbinden", connecting: "Wird verbunden…",
      upgrade: "Tarif upgraden", planLimit: "Tariflimit erreicht", planLimitText: "Das Limit der erreichbaren Nutzer für deinen Tarif ist ausgeschöpft. Neue Nutzer werden importiert und warten, bis du deinen Tarif upgradest.",
      permission: "Nur Eigentümer, Administratoren und Entwickler können diese Verbindung ändern.", intro: "Hält den Abo- und Kontostatus deiner Nutzer automatisch über deinen eigenen Server in PixlPush aktuell.",
      steps: "In 4 Schritten verbinden", step1: "KI-Prompt kopieren oder Anleitung senden", step1Text: "Gib den Prompt deinem KI-Coding-Assistenten oder sende die Einrichtungsanleitung per E-Mail an deinen Entwickler. In beiden Fällen erhältst du eine URL und ein Token.",
      step2: "Echtzeit-Webhook", step2Text: "Immer aktiv. Dein Server sendet jeden neuen Kauf und jede Kontoänderung sofort. Neue Nutzer und App-Ereignisse kommen über das SDK.", stepData: "Daten verbinden", stepDataText: "Verlaufsimport, einmalig: deine bestehenden Nutzer mit Käufen, Segmenten und Journey-Schritten.", part1: "2.1 · Alte Daten: Verlaufsimport (einmalig)", part2: "2.2 · Neue Käufe: Echtzeit-Webhook (immer aktiv)", switchTitle: "Import abgeschlossen. Die Journeys in deinem alten Tool laufen noch", switchText: "Mit „Jetzt abgleichen“ holst du jederzeit ihre neuesten Zahlen. Beim Wechsel pausiert PixlPush die Journeys auf deinem Server genau in diesem Moment, und jeder Nutzer macht in PixlPush an dem Schritt weiter, an dem er angehalten wurde – ohne bereits erhaltene Nachrichten zu wiederholen.", switchButton: "Journeys zu PixlPush umstellen",
      historical: "Verlaufsimport", everyTwo: "Einmalig", historicalText: "Bestehende Nutzer mit Käufen, Segmenten und Journey-Schritten einmalig importieren.", history: "Verlauf", pixlpush: "PixlPush", server: "Dein Server", realtime: "Echtzeit-Webhook", instant: "Sofort", realtimeText: "Jeden Kauf sofort übermitteln.",
      serverUrl: "Server-URL", token: "Token", webhookToken: "Webhook-Token", hideWebhookToken: "Webhook-Token ausblenden", revealWebhookToken: "Webhook-Token anzeigen", savedToken: "Gespeichertes Token ist vorhanden – leer lassen, um es wiederzuverwenden", storedEncryptedReveal: "Verschlüsselt gespeichert. Über das Auge kannst du das Token anzeigen.", storedEncrypted: "Nach dem Verbinden verschlüsselt gespeichert.",
      historicalStarts: "Der Import startet nach dem Verbinden. Danach liest PixlPush den Verlauf nicht mehr automatisch; mit „Jetzt abgleichen“ holst du die neuesten Änderungen (z. B. aktuelle Journey-Zahlen). Live-Änderungen kommen weiter über den Echtzeit-Webhook und das SDK. Trennen pausiert den Import; erneutes Verbinden macht dort weiter, wo er aufgehört hat.",
      importPaused: "Import pausiert · letzter Stapel", importingLast: "Import läuft · letzter Stapel", lastSynced: "Zuletzt abgeglichen", waitingFirst: "Warten auf den ersten Abgleich", nextPaused: "Nächster Abgleich: pausiert, bis du upgradest", nextContinues: "Nächster Abgleich: wird automatisch fortgesetzt", nextContinuous: "Läuft, bis der Verlauf importiert ist, und endet dann", paused: "Pausiert", syncing: "Abgleich läuft…", syncNow: "Jetzt abgleichen", importing: "Import läuft…", applying: "{{count}} werden angewendet…", importApplying: "Import läuft · {{count}} werden angewendet", automatic: "Automatischer Abgleich", disconnecting: "Verbindung wird getrennt…", disconnect: "Trennen",
      loadingRealtime: "Einstellungen für den Echtzeit-Webhook werden geladen…", afterHistory: "Nur Inhaber, Admins und Entwickler können den Echtzeit-Webhook einrichten.", connectHistory: "Dein Echtzeit-Webhook wird eingerichtet…",
      step3: "Daten zuordnen", step3Text: "Wähle aus, was von deinem Server synchronisiert werden soll. Ältere Ereignisse in deinem Feed werden ebenfalls gespeichert, damit Nutzer sofort zugeordnet werden; Journey-Teilnehmer bleiben zurückgestellt, bis du umstellst.", availableSync: "Verfügbar nach Abschluss des ersten Abgleichs.", availableConnect: "Verfügbar, nachdem du deinen Server verbunden hast.",
    };
    return (de ? german : english)[key].replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? `{{${name}}}`));
  };
  const { active } = useActiveProject();
  const { account } = useCurrentUser();
  const projectId = active?.id;
  // Start the slow segment data (customer feed sample, event catalog) now, not after the page's own requests.
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!projectId) return;
    void queryClient.prefetchQuery(webhookSampleQuery(projectId));
    void queryClient.prefetchQuery(receivedEventsQuery(projectId));
  }, [projectId, queryClient]);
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
  // Plan limit: the webhook stops importing. One toast per pause (keyed by pausedAt), never on every poll.
  const limitReached = Boolean(connected?.limitReached);
  const syncPaused = Boolean(connected?.syncPaused);
  const pausedAt = syncPaused ? connected?.pausedAt ?? "" : "";
  const reachableUsers = connected?.reachableUsers ?? 0;
  const reachableLimit = connected?.reachableLimit ?? null;
  const [planToastFor, setPlanToastFor] = useState("");
  const [planToastOpen, setPlanToastOpen] = useState(false);
  useEffect(() => {
    if (!pausedAt) {
      setPlanToastOpen(false);
    } else if (pausedAt !== planToastFor) {
      setPlanToastFor(pausedAt);
      setPlanToastOpen(true);
    }
  }, [pausedAt, planToastFor]);
  const limitText = reachableLimit === null
    ? ""
    : de
      ? `${reachableUsers.toLocaleString()} von ${reachableLimit.toLocaleString()} erreichbaren Nutzern`
      : `${reachableUsers.toLocaleString()} of ${reachableLimit.toLocaleString()} reachable users`;
  // The import stopped on an error (shown below the button) and nothing is running: not "Importing".
  const importPaused = Boolean(connected?.importing && connected.syncEnabled && connected.lastError && !connected.fetching && applying === 0);
  const busySync = !syncPaused && (importPaused ? syncNow.isPending : syncNow.isPending || Boolean(connected?.fetching) ||
    // Sync now after the first import: requested and waiting for the worker. Busy until it finishes, not just 90 s.
    Boolean(connected?.syncing && connected.historyImported) || applying > 0 || Boolean(connected?.importing && connected.syncEnabled) || (overdueMs >= 0 && overdueMs < 90_000));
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
    // Fetched alongside the integration status (not after it), so the mapping can start sooner.
    enabled: Boolean(projectId),
  });
  const webhookSourceId = sources.data?.find((item) => item.name === "Webhook" && item.environment === "production")?.id;
  useEffect(() => {
    if (!projectId || !webhookSourceId) return;
    void queryClient.prefetchQuery({ queryKey: ["projects", projectId, "data-sync", webhookSourceId, "mappings"], queryFn: () => dataSyncApi.mappings(projectId, webhookSourceId) });
    void queryClient.prefetchQuery({ queryKey: ["projects", projectId, "data-sync", "segments"], queryFn: () => dataSyncApi.segments(projectId) });
  }, [projectId, webhookSourceId, queryClient]);
  const source =
    connected &&
    sources.data?.find(
      (item) => item.name === "Webhook" && item.environment === "production",
    );
  // The real-time webhook stands on its own: its source is created on demand, no history feed needed.
  const realtime = useQuery({
    queryKey: ["projects", projectId, "data-sync", "realtime"],
    queryFn: () => dataSyncApi.realtime(projectId!),
    enabled: Boolean(projectId && canControl),
    staleTime: Infinity,
  });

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
          <AlertTitle sx={{ mb: 0.25 }}>
            {de ? "Webhook-Abgleich pausiert: Tariflimit erreicht" : "Webhook sync paused: free plan limit reached"}
          </AlertTitle>
          {limitText ? `${limitText}. ` : ""}
          {de
            ? "Bestehende Nutzer werden weiter aktualisiert. Upgrade deinen Tarif, damit zurückgehaltene Nutzer automatisch importiert werden."
            : "Existing users keep updating. Upgrade your plan and the users held back are imported automatically."}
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
                    {realtime.data && projectId ? (
                      <WebhookPush projectId={projectId} sourceId={realtime.data.sourceId} pushUrl={realtime.data.pushUrl} canEdit={canControl} />
                    ) : connected?.pushUrl && source && projectId ? (
                      <WebhookPush projectId={projectId} sourceId={source.id} pushUrl={connected.pushUrl} canEdit={canControl} />
                    ) : realtime.isLoading ? (
                      <Alert severity="info" icon={<InfoOutlined />}>{w("connectHistory")}</Alert>
                    ) : (
                      <Alert severity="info">{w("afterHistory")}</Alert>
                    )}
                  </Stack>
                </Card>
              </Stack>
            </StepItem>

            <StepItem n={3} title={w("stepData")}>
              <Typography variant="caption" color="text.secondary">
                {w("stepDataText")}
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
                        {connected?.hasJourneys === false ? (de ? "Nur Nutzer werden abgeglichen (keine Journeys im alten Tool). Stoppen oder Trennen pausiert; danach geht es dort weiter, wo es aufgehört hat." : "Only users are synced (no journeys in your old tool). Stop or Disconnect pauses it; it then continues where it stopped.") : w("historicalStarts")}
                      </Typography>
                    </Stack>
                    {connected && (limitReached || syncPaused) && (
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
                        <AlertTitle sx={{ mb: 0.25 }}>
                          {syncPaused
                            ? de
                              ? "Webhook-Abgleich pausiert: Limit der erreichbaren Nutzer erreicht"
                              : "Webhook sync paused: reachable-user limit reached"
                            : de
                              ? "Limit der erreichbaren Nutzer erreicht"
                              : "Reachable-user limit reached"}
                        </AlertTitle>
                        {limitText ? `${limitText}. ` : ""}
                        {syncPaused
                          ? de
                            ? "PixlPush importiert keine weiteren Nutzer aus deinem Webhook. Deine bestehenden Nutzer bleiben unverändert. Upgrade deinen Tarif, damit der Abgleich automatisch an dieser Stelle fortgesetzt wird."
                            : "PixlPush stopped importing users from your webhook. Your existing users are unchanged. Upgrade your plan to raise the limit: syncing resumes automatically where it stopped."
                          : de
                            ? "Der Webhook-Abgleich wird pausiert, sobald ein weiterer Nutzer hinzugefügt würde. Bestehende Nutzer bleiben aktuell. Upgrade deinen Tarif, um den Import fortzusetzen."
                            : "Webhook sync stops as soon as it would add another user. Existing users keep updating. Upgrade your plan to keep importing."}
                      </Alert>
                    )}
                    {connected && (
                      <WebhookSyncStatus
                        connected={connected}
                        now={now}
                        busy={busySync}
                        canEdit={canEdit}
                        syncNowPending={syncNow.isPending}
                        togglePending={setSyncEnabled.isPending}
                        disconnectPending={disconnect.isPending}
                        onSyncNow={() => run(() => syncNow.mutateAsync())}
                        onToggle={(on) => run(() => setSyncEnabled.mutateAsync(on))}
                        onDisconnect={() => run(() => disconnect.mutateAsync())}
                      />
                    )}
                    {connected?.historyImported && connected.hasJourneys !== false && !connected.switchedOver && (
                      <Alert
                        severity="info"
                        sx={{ flexWrap: { xs: "wrap", md: "nowrap" }, "& .MuiAlert-message": { flex: 1, minWidth: 0 }, "& .MuiAlert-action": { alignItems: "center", ml: { xs: 0, md: "auto" }, pl: { xs: 0, md: 2 }, mr: 0, width: { xs: "100%", md: "auto" } } }}
                        action={<Button variant="contained" sx={{ whiteSpace: "nowrap", px: 3, minWidth: { md: 240 }, width: { xs: "100%", md: "auto" } }} onClick={() => document.getElementById("journey-switch")?.scrollIntoView({ behavior: "smooth" })}>{w("switchButton")}</Button>}
                      >
                        <AlertTitle sx={{ mb: 0.25 }}>{w("switchTitle")}</AlertTitle>
                        {w("switchText")}
                      </Alert>
                    )}
                  </Stack>
                </Card>
              </Stack>
            </StepItem>

            <StepItem n={4} title={w("step3")}>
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
                    <Box id="journey-switch"><DataSyncMigrations
                      projectId={projectId}
                      accountId={account?.id}
                      canEdit={canEdit}
                      canControl={canControl}
                    /></Box>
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
