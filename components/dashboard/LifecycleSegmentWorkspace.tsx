"use client";

import { TableProgress, pagingBodySx } from "./TablePaging";
import { sameProject } from "@/lib/query";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowBackRounded,
  EmailRounded,
  GroupsRounded,
  NotificationsActiveRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  Grid,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import EmptyState, { listEmpty } from "./EmptyState";
import { useQuery } from "@tanstack/react-query";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { lifecycleSegmentsApi } from "@/lib/projects/api";
import SearchField from "./SearchField";
import { formatUserDateTime } from "@/lib/timezone";
import { trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";

/** Deleted and blocked users get a light red badge, paused a grey one. */
const statusChipClass = (status?: string | null) =>
  /deleted|blocked/i.test(status ?? "")
    ? "danger-chip"
    : /paused/i.test(status ?? "")
      ? "paused-chip"
      : "active-chip";

const statusLabel = (status: string | null | undefined, german: boolean) => {
  const value = status || "Active";
  if (!german) return value;
  return (
    (
      {
        Active: "Aktiv",
        active: "Aktiv",
        Deleted: "Gelöscht",
        deleted: "Gelöscht",
        Blocked: "Blockiert",
        blocked: "Blockiert",
        Paused: "Pausiert",
        paused: "Pausiert",
        "Logged out": "Abgemeldet",
        logged_out: "Abgemeldet",
        Anonymous: "Anonym",
        anonymous: "Anonym",
      } as Record<string, string>
    )[value] ?? value
  );
};

export default function LifecycleSegmentWorkspace({
  segmentId,
}: {
  segmentId: string;
}) {
  const { language } = useTranslation();
  const german = language === "de";
  const text = (english: string, germanText: string) =>
    german ? germanText : english;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { active } = useActiveProject();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const segmentQuery = useQuery({
    queryKey: ["projects", "lifecycle-segments", active?.id, segmentId],
    queryFn: () => lifecycleSegmentsApi.get(active!.id, segmentId),
    enabled: Boolean(active?.id),
  });
  const engagementQuery = useQuery({
    queryKey: ["projects", "lifecycle-segments", active?.id, segmentId, "engagement"],
    queryFn: () => lifecycleSegmentsApi.engagement(active!.id, segmentId),
    enabled: Boolean(active?.id),
  });
  const email = engagementQuery.data?.email;
  const push = engagementQuery.data?.push;
  const membersQuery = useQuery({
    // Next page: the current members stay (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id, segmentId),
    queryKey: [
      "projects",
      "lifecycle-segments",
      active?.id,
      segmentId,
      "members",
      cursor,
    ],
    queryFn: () =>
      lifecycleSegmentsApi.members(active!.id, segmentId, {
        limit: 50,
        cursor,
      }),
    enabled: Boolean(active?.id),
  });
  const segment = segmentQuery.data;
  const members = (membersQuery.data?.members ?? []).filter((user) =>
    `${user.externalUserId ?? ""} ${user.name ?? ""} ${user.email ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const users = segment?.userCount ?? segment?.usersCount ?? 0;
  const formattedUsers = users.toLocaleString(german ? "de-DE" : undefined);

  return (
    <Stack gap={2} className="audience-group-workspace">
      <Button
        startIcon={<ArrowBackRounded />}
        onClick={() => {
          trackNamedWebsiteEvent("lifecycle_segment_back_clicked");
          router.push(
            `/dashboard/users?tab=${searchParams.get("tab") || "segments"}`,
          );
        }}
        className="group-back-button"
      >
        {text(
          "Back to lifecycle segments",
          "Zurück zu den Lifecycle-Segmenten",
        )}
      </Button>

      <Card className="group-title-card">
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {text("Lifecycle segment", "Lifecycle-Segment")}
        </Typography>
        {segmentQuery.isLoading ? (
          <>
            <Skeleton width={220} height={24} />
            <Skeleton width={320} height={17} />
          </>
        ) : (
          <>
            <Typography variant="h3" component="h1">
              {segment?.name ?? text("Lifecycle segment", "Lifecycle-Segment")}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {segment?.description ||
                text(
                  "Automatically updated based on user activity.",
                  "Wird automatisch anhand der Nutzeraktivität aktualisiert.",
                )}
            </Typography>
          </>
        )}
      </Card>

      <Card className="group-section-card">
        <Typography variant="h3">
          {text("Engagement", "Interaktion")}
        </Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {text(
            "Email and push performance for this lifecycle segment.",
            "Leistung von E-Mail- und Push-Nachrichten für dieses Lifecycle-Segment.",
          )}
        </Typography>
        <Grid container spacing={1.2} sx={{ mt: 1 }}>
          {metric(EmailRounded, text("Emails sent", "Gesendete E-Mails"), count(email?.sent))}
          {metric(
            EmailRounded,
            text("Emails opened", "Geöffnete E-Mails"),
            count(email?.opened),
          )}
          {metric(
            GroupsRounded,
            text("Users in segment", "Nutzer im Segment"),
            formattedUsers,
          )}
          {metric(
            NotificationsActiveRounded,
            text("Pushes opened", "Geöffnete Push-Nachrichten"),
            count(push?.clicked),
          )}
        </Grid>
        <Grid container spacing={1.5} sx={{ mt: 1 }}>
          <Grid item xs={12} md={6}>
            <Box className="group-engagement-panel">
              <Typography fontWeight={600}>
                {text("Email engagement", "E-Mail-Interaktion")}
              </Typography>
              {[
                ["Open rate", "Öffnungsrate", percent(email?.openRate)],
                ["Click rate", "Klickrate", percent(email?.clickRate)],
                ["Delivery rate", "Zustellrate", percent(email?.deliveryRate)],
                ["Bounce rate", "Unzustellbarkeitsrate", percent(email?.bounceRate)],
                ["Unsubscribe rate", "Abmelderate", percent(email?.unsubscribeRate)],
                ["Spam complaint rate", "Spam-Beschwerderate", percent(email?.complaintRate)],
              ].map(([english, germanText, value]) => (
                <MetricRow
                  key={english}
                  label={text(english, germanText)}
                  amount={value}
                />
              ))}
            </Box>
          </Grid>
          <Grid item xs={12} md={6}>
            <Box className="group-engagement-panel">
              <Typography fontWeight={600}>
                {text("Push engagement", "Push-Interaktion")}
              </Typography>
              {[
                ["Sent", "Gesendet", count(push?.sent)],
                ["Delivered", "Zugestellt", count(push?.delivered)],
                ["Failed", "Fehlgeschlagen", count(push?.failed)],
                ["Open rate", "Öffnungsrate", percent(push?.clickRate)],
                ["No token", "Kein Token", percent(push?.noTokenRate)],
              ].map(([english, germanText, value]) => (
                <MetricRow
                  key={english}
                  label={text(english, germanText)}
                  amount={value}
                />
              ))}
            </Box>
          </Grid>
        </Grid>
      </Card>

      <Card className="group-section-card users-in-group">
        <Stack
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          alignItems={{ md: "center" }}
          gap={1}
        >
          <Box>
            <Typography variant="h3">
              {text("Users in this segment", "Nutzer in diesem Segment")}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {formattedUsers} {text("users", "Nutzer")}
            </Typography>
          </Box>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={text(
              "Search users by name or email",
              "Nutzer nach Name oder E-Mail suchen",
            )}
          />
        </Stack>
        <Box sx={{ overflowX: "auto", mt: 1.5, position: "relative" }}>
          <TableProgress show={membersQuery.isFetching && !membersQuery.isLoading} />
          <Table size="small">
            <TableHead>
              <TableRow>
                {[
                  ["User", "Nutzer"],
                  ["Email", "E-Mail"],
                  ["Status", "Status"],
                  ["Location", "Standort"],
                  ["Created", "Erstellt"],
                ].map(([english, germanText]) => (
                  <TableCell key={english}>
                    {text(english, germanText)}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody sx={pagingBodySx(membersQuery.isFetching && !membersQuery.isLoading)}>
              {membersQuery.isLoading
                ? Array.from({ length: 6 }, (_, index) => (
                    <TableRow key={`segment-member-skeleton-${index}`}>
                      {Array.from({ length: 5 }, (_, cell) => (
                        <TableCell key={cell}>
                          <Skeleton variant="text" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : members.map((user) => {
                    const openUser = () => {
                      trackNamedWebsiteEvent("lifecycle_segment_user_opened", {
                        segment_id: segmentId,
                      });
                      router.push(`/dashboard/users/${user.id}?tab=segments`);
                    };
                    return (
                      <TableRow
                        key={user.id}
                        hover
                        tabIndex={0}
                        className="group-user-row"
                        onClick={openUser}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ")
                            openUser();
                        }}
                      >
                        <TableCell>
                          <Typography fontSize="var(--fs-12)" fontWeight={500}>
                            {user.name || user.externalUserId || user.id}
                          </Typography>
                        </TableCell>
                        <TableCell>{user.email || "—"}</TableCell>
                        <TableCell>
                          <Chip
                            label={statusLabel(user.accountStatus, german)}
                            size="small"
                            className={statusChipClass(user.accountStatus)}
                          />
                        </TableCell>
                        <TableCell>
                          {[user.country, user.region]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </TableCell>
                        <TableCell>
                          {user.createdAt &&
                          !Number.isNaN(Date.parse(user.createdAt))
                            ? formatUserDateTime(user.createdAt)
                            : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
              {!membersQuery.isLoading && members.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      size="compact"
                      {...listEmpty({
                        icon: <PeopleAltOutlined />,
                        noun: "users",
                        description: text(
                          "Users appear here once they enter this segment.",
                          "Nutzer werden hier angezeigt, sobald sie diesem Segment beitreten.",
                        ),
                        search: query,
                        onClear: () => setQuery(""),
                        error: membersQuery.isError && "Could not load users",
                        onRetry: () => {
                          trackNamedWebsiteEvent(
                            "lifecycle_segment_members_retry_clicked",
                          );
                          void membersQuery.refetch();
                        },
                      })}
                    />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
        <Stack
          direction="row"
          justifyContent="flex-end"
          gap={1}
          sx={{ mt: 1.5 }}
        >
          <Button
            size="small"
            variant="outlined"
            disabled={!cursor || membersQuery.isFetching}
            onClick={() => {
              trackNamedWebsiteEvent("lifecycle_segment_page_changed", {
                direction: "previous",
              });
              setCursor(null);
            }}
          >
            {text("Previous", "Zurück")}
          </Button>
          <Button
            size="small"
            variant="contained"
            disabled={!membersQuery.data?.nextCursor || membersQuery.isFetching}
            onClick={() => {
              trackNamedWebsiteEvent("lifecycle_segment_page_changed", {
                direction: "next",
              });
              setCursor(membersQuery.data?.nextCursor ?? null);
            }}
          >
            {text("Next", "Weiter")}
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}

const count = (n?: number) => (n === undefined ? "…" : n.toLocaleString());
const percent = (n?: number) => (n === undefined ? "…" : `${n}%`);
function metric(Icon: typeof EmailRounded, label: string, value: string) {
  return (
    <Card className="group-metric" key={label}>
      <Icon fontSize="small" />
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {label}
      </Typography>
      <Typography fontSize="var(--fs-16)" fontWeight={600}>
        {value}
      </Typography>
    </Card>
  );
}

function MetricRow({ label, amount }: { label: string; amount: string }) {
  return (
    <Stack
      direction="row"
      justifyContent="space-between"
      className="group-metric-row"
    >
      <Typography fontSize="var(--fs-12)">{label}</Typography>
      <Typography fontSize="var(--fs-12)" fontWeight={500}>
        {amount}
      </Typography>
    </Stack>
  );
}
