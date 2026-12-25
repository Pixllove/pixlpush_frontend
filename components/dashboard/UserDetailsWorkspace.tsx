"use client";

import { accountStatusInfo } from "@/lib/account-status";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import type { ElementType, ReactNode } from "react";
import {
  ArrowBackRounded,
  CalendarTodayRounded,
  CheckCircleRounded,
  CodeRounded,
  ContentCopyRounded,
  EmailRounded,
  GroupsRounded,
  LanguageRounded,
  LocationOnRounded,
  NotificationsActiveRounded,
  PhoneAndroidRounded,
  PublicRounded,
  RouteRounded,
  SendRounded,
  SortRounded,
  RefreshRounded,
  TimelineRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Select,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { eventsApi, usersApi } from "@/lib/projects/api";
import type { UserActivity, UserProfile } from "@/types/project";
import { formatUserDateTime } from "@/lib/timezone";
import { trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import UserStatusChip from "./UserStatusChip";
import UserMembershipCard from "./UserMembershipCard";
import UserJourneysCard, { journeyLink, journeyState, plainReason } from "./UserJourneysCard";
import Link from "next/link";
import UserTestPushPanel from "./UserTestPushPanel";

const formatDate = (value?: string | null) => formatUserDateTime(value);
const userText = (german: boolean, english: string, germanText: string) => german ? germanText : english;
const localizeKnownValue = (value: string | null | undefined, german: boolean) => {
  if (!value || !german) return value;
  return ({
    subscribed: "Abonniert",
    unsubscribed: "Abgemeldet",
    bounced: "Unzustellbar",
    complained: "Beschwert",
    active: "Aktiv",
    inactive: "Inaktiv",
    enabled: "Aktiviert",
    disabled: "Deaktiviert",
  } as Record<string, string>)[value.toLowerCase()] ?? value;
};
const localizeActivityCategory = (value: string | undefined, german: boolean) => {
  if (!value || !german) return value;
  return ({
    account: "Konto",
    integrations: "Integrationen",
    project: "Projekt",
    settings: "Einstellungen",
    workspace: "Arbeitsbereich",
    "team & access": "Team & Zugriff",
    "sign-in & security": "Anmeldung & Sicherheit",
    "sdk events": "SDK-Ereignisse",
  } as Record<string, string>)[value.toLowerCase()] ?? value;
};
const localizeActivityTitle = (value: string | undefined, german: boolean) => {
  if (!value || !german) return value;
  return ({
    "account restored": "Konto wiederhergestellt",
    "logged in": "Angemeldet",
    "user identified": "Nutzer identifiziert",
    "new install": "Neue Installation",
    "logged out": "Abgemeldet",
    "account deleted": "Konto gelöscht",
    "hard bounce": "Hard Bounce",
    "user imported": "Nutzer importiert",
    "user updated by import": "Nutzer durch Import aktualisiert",
  } as Record<string, string>)[value.toLowerCase()] ?? value;
};
const localizeActivityDetailLabel = (value: string, german: boolean) => {
  if (!german) return value;
  return ({
    title: "Titel",
    subject: "Betreff",
    status: "Status",
    platform: "Plattform",
    device: "Gerät",
    source: "Quelle",
    campaign: "Kampagne",
    journey: "Journey",
  } as Record<string, string>)[value.toLowerCase()] ?? value;
};
/** granted → "Allowed", as browsers and phones word it. */
const permissionLabel = (value: string | null | undefined, german = false) =>
  !value ? value
  : ["granted", "provisional", "authorized", "ephemeral"].includes(value) ? (value === "provisional" ? userText(german, "Allowed (provisional)", "Erlaubt (vorläufig)") : userText(german, "Allowed", "Erlaubt"))
  : value === "denied" ? userText(german, "Blocked", "Blockiert")
  : userText(german, "Not asked yet", "Noch nicht abgefragt");
const display = (value: unknown, german = false) =>
  value === null || value === undefined || value === ""
    ? "—"
    : typeof value === "boolean"
      ? value
        ? userText(german, "Yes", "Ja")
        : userText(german, "No", "Nein")
      : String(value);

const count = (n?: number) => (n === undefined ? "…" : n.toLocaleString());
const percent = (n?: number) => (n === undefined ? "…" : `${n}%`);

const ACTIVITY_PAGE_SIZE = 10;

export default function UserDetailsWorkspace({ userId }: { userId: string }) {
  const { language } = useTranslation();
  const german = language === "de";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { active } = useActiveProject();
  const [activityPage, setActivityPage] = useState(1);
  const [activityOrder, setActivityOrder] = useState<"desc" | "asc">("desc");
  const [activityCategory, setActivityCategory] = useState("");
  const [json, setJson] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const profileQuery = useQuery({
    queryKey: ["projects", "users", active?.id, userId],
    queryFn: () => usersApi.get(active!.id, userId),
    enabled: Boolean(active?.id && userId),
  });
  const activityQuery = useQuery({
    queryKey: [
      "projects",
      "users",
      active?.id,
      userId,
      "activity",
      activityPage,
      activityOrder,
      activityCategory,
    ],
    queryFn: () =>
      usersApi.activity(active!.id, userId, {
        page: activityPage,
        limit: ACTIVITY_PAGE_SIZE,
        order: activityOrder,
        category: activityCategory || null,
      }),
    enabled: Boolean(active?.id && userId),
    // Keep the current page on screen while the next one loads.
    placeholderData: (previous) => previous,
    // New SDK events, pushes and segment changes appear without reloading the page.
    refetchInterval: 15_000,
  });
  const eventsQuery = useQuery({
    queryKey: ["projects", "events", active?.id, userId],
    queryFn: () => eventsApi.listForUser(active!.id, userId),
    enabled: Boolean(active?.id && userId),
  });
  const user = profileQuery.data;
  // PixlPush's own status (login, logout, deletion) and the app's accountStatus, labelled the same way for every app.
  const statusLabel = accountStatusInfo(null, user?.status, german).label;
  const appStatusLabel = accountStatusInfo(user?.accountStatus, user?.status, german).label;
  // Imported/SDK custom fields (signupSource already has its own row).
  const customProperties = Object.entries(user?.properties ?? {}).filter(([key]) => key !== "signupSource");
  // The API returns devices and push subscriptions as lists; show the most relevant one.
  // A device the SDK registered comes before one the customer's server only told us about.
  const isServerDevice = (id?: string) => Boolean(id?.startsWith("server:"));
  const device = user?.installations?.find((item) => !isServerDevice(item.installationId)) ?? user?.installations?.[0];
  const fromServer = isServerDevice(device?.installationId) ? " (from your server)" : "";
  const storedPush = user?.pushSubscriptions?.find((sub) => !sub.active && !sub.invalidatedAt && isServerDevice(sub.installation?.installationId));
  const activePush = user?.pushSubscriptions?.find((sub) => sub.active);
  // The phone's token stopped working: FCM/APNs said it no longer exists (app uninstalled or reset),
  // or the person turned notifications off. Shown in plain words instead of "Not available".
  const deadPush = activePush ? undefined : user?.pushSubscriptions?.filter((sub) => sub.invalidatedAt).sort((x, y) => (y.invalidatedAt ?? "").localeCompare(x.invalidatedAt ?? ""))[0];
  const pushTurnedOff = deadPush && /denied|blocked|off/i.test(deadPush.permission ?? "");
  const activities = activityQuery.data?.activity ?? [];
  const email = user?.engagement?.email;
  const push = user?.engagement?.push;
  const events = eventsQuery.data?.events ?? [];
  const totalPages = activityQuery.data?.totalPages ?? 1;

  return (
    <Stack gap={2.2} className="user-details-workspace">
      <Button
        startIcon={<ArrowBackRounded />}
        onClick={() => {
          trackNamedWebsiteEvent("user_detail_back_clicked", { source_tab: searchParams.get("tab") || "users" });
          router.push(`/dashboard/users?tab=${searchParams.get("tab") || "users"}`);
        }}
        className="group-back-button"
      >
        {userText(german, "Back to Users", "Zurück zu den Nutzern")}
      </Button>
      <Box className="user-detail-breadcrumb">
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {userText(german, "Users", "Nutzer")}&nbsp; › &nbsp;{user?.email || user?.externalUserId || userId}
        </Typography>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          alignItems={{ xs: "flex-start", sm: "center" }}
          gap={1}
        >
          <Typography component="h1" className="user-detail-email-title">
            {user?.email || user?.externalUserId || userId}
          </Typography>
          <UserStatusChip status={user?.status} />
        </Stack>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {user?.name || userText(german, "No name provided", "Kein Name angegeben")}
        </Typography>
      </Box>
      {profileQuery.isLoading ? (
        <LoadingCards />
      ) : profileQuery.isError ? (
        <Card className="saas-card">
          <Typography color="error">
            {userText(german, "Could not load this user. Please try again.", "Dieser Nutzer konnte nicht geladen werden. Bitte versuche es erneut.")}
          </Typography>
        </Card>
      ) : (
        <>
          <Card className="saas-card user-detail-card">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              className="user-detail-card-header"
            >
              <Box>
                <Typography fontWeight={600}>{userText(german, "User Details", "Nutzerdetails")}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {userText(german, "Account identity, subscription, permissions, device, and profile information", "Kontokennung, Abonnement, Berechtigungen, Gerät und Profilinformationen")}
                </Typography>
              </Box>
              <Stack direction="row" gap={1} flexWrap="wrap">
              <Button variant="outlined" size="small" startIcon={<NotificationsActiveRounded />} onClick={() => setTestOpen(true)}>
                {userText(german, "Test notification", "Testbenachrichtigung")}
              </Button>
              <Button
                variant="outlined"
                size="small"
                onClick={() => {
                  trackNamedWebsiteEvent("user_detail_json_opened", { source: "profile" });
                  setJson(user);
                }}
              >
                &#123; &#125;&nbsp; {userText(german, "View JSON", "JSON anzeigen")}
              </Button>
              </Stack>
            </Stack>
            <Divider />
            <UserDetailSection title={userText(german, "Account Information", "Kontoinformationen")}>
              <DetailItem
                icon={GroupsRounded}
                label="Name"
                value={display(user?.name, german)}
              />
              <DetailItem
                icon={CodeRounded}
                label={userText(german, "User ID", "Nutzer-ID")}
                value={display(user?.externalUserId ?? user?.id, german)}
              />
              <DetailItem
                icon={EmailRounded}
                label={userText(german, "Email address", "E-Mail-Adresse")}
                value={display(user?.email, german)}
              />
              <DetailItem
                icon={CheckCircleRounded}
                label={userText(german, "Email consent", "E-Mail-Einwilligung")}
                value={display(user?.emailConsent, german)}
                badge={user?.emailConsent === true}
              />
              <DetailItem
                icon={EmailRounded}
                label={userText(german, "Email status", "E-Mail-Status")}
                value={user?.email ? display(localizeKnownValue(user?.emailStatus, german), german) : userText(german, "No email", "Keine E-Mail")}
              />
              <DetailItem
                icon={CalendarTodayRounded}
                label={userText(german, "Last active", "Zuletzt aktiv")}
                value={formatDate(user?.lastActiveAt)}
              />
              <DetailItem
                icon={RouteRounded}
                label={userText(german, "Signup source", "Registrierungsquelle")}
                value={display(user?.signupSource ?? user?.properties?.signupSource, german)}
              />
              <DetailItem
                icon={LocationOnRounded}
                label="Region"
                value={display(user?.region, german)}
              />
              <DetailItem
                icon={CalendarTodayRounded}
                label={userText(german, "Account created", "Konto erstellt")}
                value={formatDate(user?.createdAt)}
              />
              <DetailItem
                icon={CalendarTodayRounded}
                label={userText(german, "First seen", "Zum ersten Mal gesehen")}
                value={formatDate(user?.firstSeenAt ?? undefined)}
              />
              <DetailItem
                icon={CodeRounded}
                label="PixlPush-ID"
                value={display(user?.pixlpushId, german)}
              />
              <DetailItem
                icon={CheckCircleRounded}
                label={userText(german, "Account status", "Kontostatus")}
                value={appStatusLabel}
              />
              <DetailItem
                icon={GroupsRounded}
                label={userText(german, "User type", "Nutzertyp")}
                value={display(user?.userType, german)}
              />
            </UserDetailSection>
            <UserDetailSection title={userText(german, "Device & App", "Gerät & App")}>
              <DetailItem
                icon={NotificationsActiveRounded}
                label={userText(german, "Push permission", "Push-Berechtigung")}
                // The device's own reading (allowed / blocked / reset), kept current by the SDK.
                value={display(
                  (fromServer && device?.pushPermission ? `${permissionLabel(device.pushPermission, german)}${german ? " (von deinem Server)" : fromServer}` : null) ??
                  permissionLabel(device?.pushPermission ?? activePush?.permission ?? user?.pushSubscriptions?.[0]?.permission, german) ??
                    // No app device yet: show the choice the customer's server sent.
                    (user?.pushMarketingConsent == null ? null : user.pushMarketingConsent ? userText(german, "Allowed (from your server)", "Erlaubt (von deinem Server)") : userText(german, "Turned off (from your server)", "Deaktiviert (von deinem Server)")) ??
                    (fromServer ? userText(german, "Not reported", "Nicht gemeldet") : null),
                )}
              />
              <DetailItem
                icon={PhoneAndroidRounded}
                label={userText(german, "Platform", "Plattform")}
                value={display(
                  device
                    ? [device.platform, device.deviceModel, device.osVersion].filter(Boolean).join(" · ") + (device.platform || device.deviceModel ? (german ? " (von deinem Server)" : fromServer) : "") || (typeof user?.properties?.platform === "string" ? `${user.properties.platform} (${userText(german, "from your server", "von deinem Server")})` : userText(german, "Not reported", "Nicht gemeldet"))
                    : typeof user?.properties?.platform === "string"
                      ? `${user.properties.platform === "ios" ? "iOS" : user.properties.platform === "android" ? "Android" : user.properties.platform} (${userText(german, "from your server", "von deinem Server")})`
                      : null,
                  german,
                )}
              />
              <DetailItem
                icon={NotificationsActiveRounded}
                label={userText(german, "Push token", "Push-Token")}
                value={
                  activePush
                    ? `${userText(german, "Available", "Verfügbar")} (${activePush.provider.toUpperCase()}${isServerDevice(activePush.installation?.installationId) ? userText(german, ", from your server", ", von deinem Server") : ""})`
                    : storedPush
                      ? german
                        ? `Gespeichert (${storedPush.provider.toUpperCase()}, von deinem Server) · nicht sendbar, bis der Nutzer zustimmt oder das SDK das Gerät registriert`
                        : `Stored (${storedPush.provider.toUpperCase()}, from your server) · not sendable yet: your server has not sent push_consent: true for this user, and the SDK has not registered the device`
                      : deadPush
                        ? pushTurnedOff
                          ? userText(german, `Notifications turned off on the phone since ${formatDate(deadPush.invalidatedAt)}`, `Benachrichtigungen am Handy aus seit ${formatDate(deadPush.invalidatedAt)}`)
                          : userText(
                              german,
                              `Can't receive push since ${formatDate(deadPush.invalidatedAt)} · the phone no longer accepts this app's notifications (usually the app was uninstalled or reset). It works again when they open the app.`,
                              `Kein Push möglich seit ${formatDate(deadPush.invalidatedAt)} · das Handy nimmt keine Benachrichtigungen dieser App mehr an (meist wurde die App gelöscht oder zurückgesetzt). Es geht wieder, sobald die App geöffnet wird.`,
                            )
                        : userText(german, "Not available", "Nicht verfügbar")
                }
              />
            </UserDetailSection>
            <UserDetailSection title={userText(german, "Location & Preferences", "Standort & Einstellungen")}>
              <DetailItem
                icon={LocationOnRounded}
                label={userText(german, "Country", "Land")}
                value={display(user?.country, german)}
              />
              <DetailItem
                icon={PublicRounded}
                label={userText(german, "Timezone", "Zeitzone")}
                value={display(user?.timezone, german)}
              />
              <DetailItem
                icon={LanguageRounded}
                label={userText(german, "Language", "Sprache")}
                value={display(user?.preferredLanguage, german)}
              />
            </UserDetailSection>
            <UserDetailSection title={userText(german, "Account Status", "Kontostatus")}>
              <DetailItem
                icon={CheckCircleRounded}
                label={userText(german, "Status", "Status")}
                value={statusLabel}
              />
              <DetailItem
                icon={CalendarTodayRounded}
                label={userText(german, "Last logout", "Letzte Abmeldung")}
                value={user?.loggedOutAt ? formatDate(user.loggedOutAt) : userText(german, "Never", "Nie")}
              />
              <DetailItem
                icon={CalendarTodayRounded}
                label={userText(german, "Account deleted", "Konto gelöscht")}
                value={user?.accountDeletedAt ? formatDate(user.accountDeletedAt) : userText(german, "Not deleted", "Nicht gelöscht")}
              />
              {user?.accountStatus ? (
                <DetailItem
                  icon={CheckCircleRounded}
                  label={userText(german, "Status in your app", "Status in deiner App")}
                  value={appStatusLabel}
                />
              ) : null}
            </UserDetailSection>
          </Card>
          {user?.journeys?.length && active?.id ? <UserJourneysCard projectId={active.id} userId={user.id} canEdit journeys={user.journeys} german={german} pushReachable={Boolean(activePush)} /> : null}
          {user && active?.id && <UserMembershipCard projectId={active.id} user={user} german={german} />}
          <Card className="group-section-card user-engagement-card">
            <Typography variant="h3">{userText(german, "Engagement", "Interaktion")}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {userText(german, "Email and push performance are calculated independently by channel", "E-Mail- und Push-Leistung werden unabhängig nach Kanal berechnet.")}
            </Typography>
            <Grid container spacing={1.2} sx={{ mt: 1 }}>
              {metric(EmailRounded, userText(german, "Emails sent", "Gesendete E-Mails"), count(email?.sent))}
              {metric(EmailRounded, userText(german, "Emails opened", "Geöffnete E-Mails"), count(email?.opened))}
              {metric(NotificationsActiveRounded, userText(german, "Pushes sent", "Gesendete Push-Nachrichten"), count(push?.sent))}
              {metric(SendRounded, userText(german, "Pushes opened", "Geöffnete Push-Nachrichten"), count(push?.clicked))}
            </Grid>
            <Divider sx={{ my: 1.5 }} />
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Box className="group-engagement-panel">
                <Typography fontWeight={600}>{userText(german, "Email engagement", "E-Mail-Interaktion")}</Typography>
                <MetricRows
                  rows={[
                    `${userText(german, "Open rate", "Öffnungsrate")}|${percent(email?.openRate)}`,
                    `${userText(german, "Click rate", "Klickrate")}|${percent(email?.clickRate)}`,
                    `${userText(german, "Delivery rate", "Zustellrate")}|${percent(email?.deliveryRate)}`,
                    `${userText(german, "Bounce rate", "Unzustellbarkeitsrate")}|${percent(email?.bounceRate)}`,
                    `${userText(german, "Unsubscribe rate", "Abmelderate")}|${percent(email?.unsubscribeRate)}`,
                    `${userText(german, "Spam complaint rate", "Spam-Beschwerderate")}|${percent(email?.complaintRate)}`,
                  ]}
                />
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box className="group-engagement-panel">
                <Typography fontWeight={600}>{userText(german, "Push engagement", "Push-Interaktion")}</Typography>
                <MetricRows
                  rows={[
                    `${userText(german, "Sent", "Gesendet")}|${count(push?.sent)}`,
                    `${userText(german, "Delivered", "Zugestellt")}|${count(push?.delivered)}`,
                    `${userText(german, "Failed", "Fehlgeschlagen")}|${count(push?.failed)}`,
                    `${userText(german, "Open rate", "Öffnungsrate")}|${percent(push?.clickRate)}`,
                    `${userText(german, "No token", "Kein Token")}|${percent(push?.noTokenRate)}`,
                  ]}
                />
                </Box>
              </Grid>
            </Grid>
            <Divider sx={{ my: 1.5 }} />
            <Grid container spacing={2}>
              <DetailItem
                icon={TimelineRounded}
                label={userText(german, "Journey Automation", "Journey-Automatisierung")}
                value={(() => {
                  // The journey they are in now (else the latest one), with its status; links to that step.
                  const journeys = user?.journeys ?? [];
                  const current = journeys.find((j) => j.status === "active" || j.status === "staged") ?? journeys[0];
                  if (!current) return userText(german, "No", "Nein");
                  return (
                    <Link href={journeyLink(current, current.step?.key)} style={{ color: "inherit" }}>
                      {`${current.journeyName} · ${journeyState(current, german).label}`}
                      {journeys.length > 1 ? ` (+${journeys.length - 1})` : ""}
                    </Link>
                  );
                })()}
              />
            </Grid>
            {customProperties.length > 0 && (
              <>
                <Divider sx={{ my: 1.5 }} />
                <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ mb: 1 }}>
                  {userText(german, "Custom fields", "Benutzerdefinierte Felder")}
                </Typography>
                <Grid container spacing={2}>
                  {customProperties.map(([key, value]) => (
                    <DetailItem
                      key={key}
                      icon={CodeRounded}
                      label={key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}
                      value={display(typeof value === "object" && value !== null ? JSON.stringify(value) : value, german)}
                    />
                  ))}
                </Grid>
              </>
            )}
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1 }}>
              {userText(german, "SDK events recorded:", "Aufgezeichnete SDK-Ereignisse:")} {" "}
              {count(user?.engagement?.sdkEvents ?? (eventsQuery.isLoading ? undefined : events.length))}
            </Typography>
          </Card>
          <ActivityCard
            german={german}
            activities={activities}
            loading={activityQuery.isLoading}
            fetching={activityQuery.isFetching}
            page={activityPage}
            totalPages={totalPages}
            total={activityQuery.data?.total ?? 0}
            order={activityOrder}
            category={activityCategory}
            categories={activityQuery.data?.categories ?? []}
            onPrevious={() => {
              trackNamedWebsiteEvent("user_activity_page_changed", { direction: "previous" });
              setActivityPage((p) => Math.max(1, p - 1));
            }}
            onNext={() => {
              trackNamedWebsiteEvent("user_activity_page_changed", { direction: "next" });
              setActivityPage((p) => Math.min(totalPages, p + 1));
            }}
            onRefresh={() => { void activityQuery.refetch(); void eventsQuery.refetch(); }}
            onToggleOrder={() => {
              trackNamedWebsiteEvent("user_activity_sort_changed", { order: activityOrder === "desc" ? "asc" : "desc" });
              setActivityOrder((o) => (o === "desc" ? "asc" : "desc"));
              setActivityPage(1);
            }}
            onCategoryChange={(value) => {
              trackNamedWebsiteEvent("user_activity_filter_changed", { filter_name: "category", has_value: Boolean(value) });
              setActivityCategory(value);
              setActivityPage(1);
            }}
            onViewJson={(value) => {
              trackNamedWebsiteEvent("user_activity_json_opened");
              setJson(value);
            }}
          />
        </>
      )}
      {active?.id && user && (
        <UserTestPushPanel
          open={testOpen}
          onClose={() => setTestOpen(false)}
          projectId={active.id}
          userId={user.externalUserId ?? userId}
          userLabel={user.email ?? user.name ?? user.externalUserId ?? userId}
          german={german}
          onSent={(message) => { setNotice(message); void activityQuery.refetch(); }}
        />
      )}
      <Snackbar open={notice !== null} autoHideDuration={5000} onClose={() => setNotice(null)} message={notice ?? ""} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
      <Dialog
        open={json !== null}
        onClose={() => {
          trackNamedWebsiteEvent("user_detail_json_closed");
          setJson(null);
          setCopied(false);
        }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {userText(german, "JSON details", "JSON-Details")}
          <IconButton
            aria-label={userText(german, "Copy JSON", "JSON kopieren")}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(JSON.stringify(json, null, 2));
                trackNamedWebsiteEvent("user_detail_json_copied", { result: "succeeded" });
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                trackNamedWebsiteEvent("user_detail_json_copied", { result: "failed" });
              }
            }}
          >
            <ContentCopyRounded fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 2, bgcolor: "#171322" }}>
          <Box
            component="pre"
            sx={{
              m: 0,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              maxHeight: "65vh",
              overflow: "auto",
              color: "#f7f1ff",
              fontFamily: "var(--pp-mono)",
              fontSize: "var(--fs-12)",
              lineHeight: 1.65,
            }}
          >
            {JSON.stringify(json, null, 2)}
          </Box>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between" }}>
          {copied ? (
            <Typography color="success.main" fontSize="var(--fs-12)" fontWeight={500}>
              {userText(german, "JSON copied", "JSON kopiert")}
            </Typography>
          ) : (
            <span />
          )}
          <Button
            onClick={() => {
              setJson(null);
              setCopied(false);
            }}
          >
            {userText(german, "Close", "Schließen")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function ActivityCard({
  german,
  activities,
  loading,
  fetching,
  page,
  totalPages,
  total,
  order,
  category,
  categories,
  onPrevious,
  onNext,
  onToggleOrder,
  onRefresh,
  onCategoryChange,
  onViewJson,
}: {
  german: boolean;
  activities: UserActivity[];
  loading: boolean;
  fetching: boolean;
  page: number;
  totalPages: number;
  total: number;
  order: "desc" | "asc";
  category: string;
  categories: string[];
  onPrevious: () => void;
  onNext: () => void;
  onToggleOrder: () => void;
  onRefresh: () => void;
  onCategoryChange: (value: string) => void;
  onViewJson: (value: unknown) => void;
}) {
  return (
    <Card className="saas-card activity-history-card">
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        gap={1.5}
      >
        <DetailHeader
          icon={TimelineRounded}
          title={userText(german, "Activity History", "Aktivitätsverlauf")}
          subtitle={userText(german, "App, account, segment, group, journey, email, push, and SDK activity", "App-, Konto-, Segment-, Zielgruppen-, Journey-, E-Mail-, Push- und SDK-Aktivitäten")}
        />
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button
            variant="outlined"
            size="small"
            disabled={fetching}
            startIcon={<RefreshRounded />}
            onClick={onRefresh}
          >
            {fetching ? userText(german, "Refreshing…", "Wird aktualisiert…") : userText(german, "Refresh", "Aktualisieren")}
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={
              <SortRounded
                sx={{ transform: order === "asc" ? "scaleY(-1)" : undefined }}
              />
            }
            onClick={onToggleOrder}
          >
            {order === "desc" ? userText(german, "Newest first", "Neueste zuerst") : userText(german, "Oldest first", "Älteste zuerst")}
          </Button>
          <Select
            size="small"
            value={category}
            displayEmpty
            onChange={(event) => onCategoryChange(String(event.target.value))}
            sx={{ minWidth: 150, fontSize: "var(--fs-13)" }}
          >
            <MenuItem value="">{userText(german, "All activity", "Alle Aktivitäten")}</MenuItem>
            {categories.map((name) => (
              <MenuItem key={name} value={name}>
                {name}
              </MenuItem>
            ))}
          </Select>
        </Stack>
      </Stack>
      <Stack gap={2} sx={{ mt: 2 }}>
        {loading ? (
          Array.from({ length: 2 }, (_, index) => (
            <Box
              key={index}
              sx={{ p: 2, border: "1px solid #e0e6f0", borderRadius: 1 }}
            >
              <Skeleton width="35%" />
              <Skeleton width="60%" />
              <Skeleton width="25%" />
            </Box>
          ))
        ) : activities.length ? (
          activities.map((activity, index) => (
            <Box
              className="user-activity-event"
              key={activity.id || `${activity.type}-${index}`}
            >
              <Stack direction="row" gap={1}>
                <Box className="user-activity-dot">
                  <TimelineRounded fontSize="small" />
                </Box>
                <Box>
                  <Stack direction="row" gap={1} alignItems="center">
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {localizeActivityTitle(activity.title, german) || activity.type || userText(german, "Activity", "Aktivität")}
                    </Typography>
                    <Chip
                      label={localizeActivityCategory(activity.category, german) || userText(german, "Activity", "Aktivität")}
                      size="small"
                    />
                  </Stack>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {formatUserDateTime(activity.occurredAt || activity.createdAt, undefined, true)}
                  </Typography>
                  {activity.details?.length ? (
                    activity.details.map((item) => (
                      <Typography key={item.label} fontSize="var(--fs-12)">
                        <Box component="span" sx={{ color: "text.secondary" }}>
                          {localizeActivityDetailLabel(item.label, german)}:
                        </Box>{" "}
                        {item.label === "Error" || item.label === "Reason" ? plainReason(item.value, german) : item.value}
                      </Typography>
                    ))
                  ) : activity.description ? (
                    <Typography color="text.secondary" fontSize="var(--fs-12)">
                      {activity.description}
                    </Typography>
                  ) : null}
                  <Button
                    size="small"
                    variant="outlined"
                    sx={{ mt: 1 }}
                    onClick={() => onViewJson(activity)}
                  >
                    &#123; &#125;&nbsp; {userText(german, "View JSON", "JSON anzeigen")}
                  </Button>
                </Box>
              </Stack>
            </Box>
          ))
        ) : (
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {userText(german, "No activity recorded for this user.", "Für diesen Nutzer wurden keine Aktivitäten aufgezeichnet.")}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 2 }}>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {userText(german, "Page", "Seite")} {page} {userText(german, "of", "von")} {totalPages} • {total.toLocaleString()}{" "}
          {total === 1 ? userText(german, "activity", "Aktivität") : userText(german, "activities", "Aktivitäten")}
        </Typography>
        <Stack direction="row" gap={1}>
          <Button
            size="small"
            variant="outlined"
            disabled={page <= 1 || fetching}
            onClick={onPrevious}
          >
            {userText(german, "Previous", "Zurück")}
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={page >= totalPages || fetching}
            onClick={onNext}
          >
            {userText(german, "Next", "Weiter")}
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}
function LoadingCards() {
  return (
    <>
      <Card className="saas-card">
        <Skeleton variant="text" width="30%" />
        <Skeleton variant="rounded" height={180} sx={{ mt: 2 }} />
      </Card>
      <Card className="saas-card">
        <Skeleton variant="text" width="25%" />
        <Skeleton variant="rounded" height={130} sx={{ mt: 2 }} />
      </Card>
    </>
  );
}
function DetailHeader({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: ElementType;
  title: string;
  subtitle: string;
}) {
  return (
    <Stack direction="row" alignItems="center" gap={1}>
      <Box className="user-detail-header-icon">
        <Icon fontSize="small" />
      </Box>
      <Box>
        <Typography fontWeight={600} fontSize="var(--fs-13)">
          {title}
        </Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {subtitle}
        </Typography>
      </Box>
    </Stack>
  );
}
function UserDetailSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Box className="user-detail-section">
      <Typography fontWeight={500} fontSize="var(--fs-12)" sx={{ mb: 1 }}>
        {title}
      </Typography>
      <Grid container spacing={1.2}>
        {children}
      </Grid>
    </Box>
  );
}
function DetailItem({
  icon: Icon,
  label,
  value,
  badge,
}: {
  icon: ElementType;
  label: string;
  value: ReactNode;
  badge?: boolean;
}) {
  return (
    <Grid item xs={12} sm={4}>
      <Box className="user-detail-item" sx={{ minWidth: 0 }}>
        <Stack direction="row" gap={0.7} alignItems="center">
          <Icon sx={{ fontSize: 13, color: "#6678ee" }} />
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {label}
          </Typography>
        </Stack>
        {badge ? (
          <Chip label={value} size="small" className="active-chip" />
        ) : (
          // Long ids (PixlPush ID, push tokens) wrap inside their column instead of running into the next one.
          <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ overflowWrap: "anywhere" }}>
            {value}
          </Typography>
        )}
      </Box>
    </Grid>
  );
}
function MetricRows({ rows, empty = "—" }: { rows: string[]; empty?: string }) {
  return (
    <Stack gap={0.5} sx={{ mt: 0.8 }}>
      {rows.length ? (
        rows.map((row) => (
          <Stack key={row} direction="row" justifyContent="space-between" alignItems="center" className="group-metric-row">
            <Typography fontSize="var(--fs-12)">{row.split("|")[0]}</Typography>
            <Typography fontSize="var(--fs-12)" fontWeight={500}>{row.split("|")[1] ?? "—"}</Typography>
          </Stack>
        ))
      ) : (
        <Stack direction="row" justifyContent="space-between" alignItems="center" className="group-metric-row">
          <Typography fontSize="var(--fs-12)">{empty}</Typography>
        </Stack>
      )}
    </Stack>
  );
}
function metric(Icon: ElementType, label: string, value: string) {
  return (
    <Card className="group-metric user-engagement-metric">
      <Box className="user-detail-icon">
        <Icon fontSize="small" />
      </Box>
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {label}
      </Typography>
      <Typography fontSize="var(--fs-20)" fontWeight={600}>
        {value}
      </Typography>
    </Card>
  );
}
