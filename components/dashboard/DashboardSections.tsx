"use client";

import { useEffect, useRef, useState } from "react";
import TeamAccessPanel from "./team/TeamAccessPanel";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import {
  AddRounded,
  DonutLargeOutlined,
  GroupsOutlined,
  MailOutlineRounded,
  NotificationsNoneRounded,
  PeopleAltOutlined,
  AccountBalanceWalletRounded,
  ArrowForwardRounded,
  AutoGraphRounded,
  AutorenewRounded,
  CalendarTodayRounded,
  CheckCircleRounded,
  CodeRounded,
  ContentCopyRounded,
  CreditCardRounded,
  DeleteOutlineRounded,
  SettingsOutlined,
  EditRounded,
  EmailRounded,
  ErrorOutlineRounded,
  EventRounded,
  FiberManualRecordRounded,
  FileDownloadRounded,
  FileUploadRounded,
  FilterAltRounded,
  FilterListRounded,
  GridViewRounded,
  GroupsRounded,
  InsightsRounded,
  KeyRounded,
  LockRounded,
  DonutLargeRounded,
  MoreHorizRounded,
  NotificationsActiveRounded,
  PeopleAltRounded,
  PlayCircleOutlineRounded,
  RocketLaunchRounded,
  ReceiptLongRounded,
  SendRounded,
  SettingsRounded,
  StorageRounded,
  ShieldRounded,
  TrendingUpRounded,
  VerifiedRounded,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import { RootState } from "@/lib/store";
import { formatUserDateTime } from "@/lib/timezone";
import { projectContext } from "@/lib/projects";
import {
  audienceGroupsApi,
  emailApi,
  eventsApi,
  lifecycleSegmentsApi,
  pushApi,
  effectivePushCampaignChannels,
  userStatsApi,
  usersApi,
} from "@/lib/projects/api";
import type { SegmentRulesInput, UserListFilter } from "@/lib/projects/api";
import { usersToCsv } from "@/lib/users-export";
import type { AudienceGroup, EndUser, LifecycleSegment, UserSource, UserStats } from "@/types/project";
import type {
  EmailCampaign,
  EmailTemplate,
  PushCampaign,
  PushDeliveryChannel,
  PushTemplate,
} from "@/lib/projects/api";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mappingSwitchLabelSx, webhookSwitchSx } from "@/components/integrations/WebhookMapping";
import { sameProject } from "@/lib/query";
import ReusableDataTable, { DataTableColumn } from "./ReusableDataTable";
import PushComposer from "./PushComposer";
import JourneyWorkspace from "./JourneyWorkspace";
import AudienceGroupCreateDialog from "./AudienceGroupCreateDialog";
import LifecycleSegmentCreateDialog from "./LifecycleSegmentCreateDialog";
import UserImportDialog from "./UserImportDialog";
import DeleteConfirmDialog from "./DeleteConfirmDialog";
import { SEGMENT_PURPOSES } from "@/lib/lifecycle-purposes";
import SegmentSettingsPanel from "./SegmentSettingsPanel";
import { Toast } from "@/components/auth/AuthFeedback";
import SearchField from "./SearchField";
import EmptyState, { listEmpty } from "./EmptyState";
import HomeCommandCenter from "./HomeCommandCenter";
import PremiumWorkspaceTabs from "./PremiumWorkspaceTabs";
import { analyticsErrorCategory, trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { pushText } from "@/components/dashboard/pushI18n";

const safeFormAudienceReturnTo = (value: string | null) =>
  value && /^\/dashboard\/forms\/[^/?]+\/edit\?step=audience$/.test(value) ? value : null;

const userFilterOptions: Array<{ value: UserListFilter; label: string }> = [
  { value: "all", label: "All users" },
  { value: "email-subscribed", label: "Email subscribed" },
  { value: "email-unsubscribed", label: "Email unsubscribed" },
  { value: "email-bounced", label: "Email bounced" },
  { value: "email-spam", label: "Email spam complaints" },
  { value: "push-enabled", label: "Push enabled" },
  { value: "push-unavailable", label: "Push unavailable" },
  { value: "billable", label: "Billable users" },
  { value: "unreachable", label: "Unreachable users" },
];

function localizedUserFilterLabel(value: UserListFilter, german: boolean) {
  if (!german) return userFilterOptions.find((option) => option.value === value)?.label ?? value;
  const labels: Record<UserListFilter, string> = {
    all: "Alle Nutzer",
    "email-subscribed": "E-Mail abonniert",
    "email-unsubscribed": "E-Mail abbestellt",
    "email-bounced": "E-Mail unzustellbar",
    "email-spam": "E-Mail-Spam-Beschwerden",
    "push-enabled": "Push aktiviert",
    "push-unavailable": "Push nicht verfügbar",
    billable: "Abrechenbare Nutzer",
    unreachable: "Nicht erreichbare Nutzer",
  };
  return labels[value];
}

function userFilterCount(stats: UserStats | undefined, filter: UserListFilter) {
  if (!stats) return undefined;
  if (filter === "all") return stats.total;
  return stats.filterCounts?.[filter];
}

function UserFilterOption({ label, count }: { label: string; count?: number }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2} sx={{ width: "100%" }}>
      <Typography component="span" noWrap>{label}</Typography>
      <Chip
        size="small"
        label={count === undefined ? "—" : count.toLocaleString()}
        sx={{
          minWidth: 38,
          height: 24,
          borderRadius: 999,
          bgcolor: "action.hover",
          color: "text.secondary",
          fontSize: "0.75rem",
          fontWeight: 600,
          "& .MuiChip-label": { px: 0.9 },
        }}
      />
    </Stack>
  );
}

export function StatCard({
  label,
  value,
  trend,
  icon: Icon,
}: {
  label: string;
  value: string;
  trend?: string;
  icon: typeof GroupsRounded;
}) {
  return (
    <Card className="saas-stat">
      <Box className="saas-stat-icon">
        <Icon />
      </Box>
      <Box>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {label}
        </Typography>
        <Typography fontSize="var(--fs-24)" fontWeight={600}>
          {value}
        </Typography>
        {trend && (
          <Typography color="#129661" fontSize="var(--fs-12)" fontWeight={500}>
            {trend}
          </Typography>
        )}
      </Box>
    </Card>
  );
}

export function UsersPageDescription() {
  const { language } = useTranslation();
  const german = language === "de";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  // Hidden, not removed, on the other tabs so the page keeps its height and does not jump on tab switch.
  const hidden = tab === "segments" || tab === "groups";
  return (
    <span style={{ visibility: hidden ? "hidden" : undefined }} aria-hidden={hidden || undefined}>
      {german
        ? "Verwalte deine Nutzer, überprüfe Lifecycle-Segmente und Aktivitäten oder gruppiere Nutzer in gezielten Zielgruppen."
        : "Manage your users, review lifecycle segments and activity, or group users into targeted audience groups."}
    </span>
  );
}

export function OverviewSection() {
  return <HomeCommandCenter />;
}

// Kept available for the deeper analytics surface while Home owns the primary dashboard experience.
export function LegacyOverviewSection() {
  const selectedProject = useSelector(
    (state: RootState) => state.ui.selectedProject,
  );
  const { active, projects } = useActiveProject();
  const projectName = active?.name ?? "this project";
  const project = projectContext(selectedProject);
  const [switching, setSwitching] = useState(false);
  // The fade is for switching Projects. Opening the page, and the remembered Project being restored just
  // after it, are not switches: animating those made the whole page dip on every visit.
  const shownProject = useRef(selectedProject);
  useEffect(() => {
    const previous = shownProject.current;
    shownProject.current = selectedProject;
    // A switch is from one real Project to another. The stored selection replacing the placeholder on
    // reload is not one, and fading for it dimmed the whole page on every load.
    if (
      !previous ||
      previous === selectedProject ||
      !projects.some((p) => p.id === previous)
    )
      return;
    setSwitching(true);
    const timer = window.setTimeout(() => setSwitching(false), 260);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of selection can be a switch
  }, [selectedProject]);
  const m = project.metrics;
  const points =
    selectedProject === "PixlLove"
      ? "0,108 60,96 120,102 180,78 240,84 300,60 360,68 420,45 480,52 540,34 600,40 660,24 720,30 780,14 840,20 900,4"
      : "0,118 60,103 120,108 180,88 240,96 300,72 360,79 420,54 480,61 540,43 600,47 660,26 720,34 780,18 840,24 900,8";
  const activity = [
    [
      "Event received",
      "purchase_completed",
      "customer_123",
      "2 min ago",
      "#8c45df",
    ],
    ["Push opened", "Welcome back", "customer_847", "14 min ago", "#ef7049"],
    [
      "Audience entered",
      "At-risk users · 183",
      "Audience Group",
      "32 min ago",
      "#38a274",
    ],
    [
      "Journey completed",
      "Welcome onboarding",
      "customer_219",
      "1 hr ago",
      "#5486d8",
    ],
  ];
  return (
    <Stack
      gap={2.5}
      className={`overview-page ${switching ? "project-switching" : ""}`}
    >
      <Card className="overview-command">
        <Stack
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          gap={2}
        >
          <Box>
            <Stack direction="row" alignItems="center" gap={1}>
              <Box className="live-dot" />
              <Typography
                fontSize="var(--fs-12)"
                fontWeight={500}
                color="#168c5b"
                letterSpacing=".08em"
              >
                LIVE PROJECT HEALTH · {projectName.toUpperCase()}
              </Typography>
            </Stack>
            <Typography className="command-title">
              Good morning, Hassib.
            </Typography>
            <Typography color="rgba(255,255,255,.68)" fontSize="var(--fs-13)">
              {projectName} is healthy and your retention motion is trending up.
            </Typography>
          </Box>
          <Stack direction="row" gap={1} alignItems="center">
            <Button className="command-button" startIcon={<FilterAltRounded />}>
              Last 30 days
            </Button>
            <Button
              className="command-button command-button-primary"
              startIcon={<InsightsRounded />}
            >
              View insights
            </Button>
          </Stack>
        </Stack>
        <Grid container spacing={1.5} sx={{ mt: 2.5 }}>
          <Grid item xs={12} sm={4}>
            <Box className="command-stat">
              <Typography>Reachable audience</Typography>
              <strong>{m.reachable}</strong>
              <span>
                <TrendingUpRounded /> {m.reachableChange} vs last period
              </span>
            </Box>
          </Grid>
          <Grid item xs={12} sm={4}>
            <Box className="command-stat">
              <Typography>Engaged this week</Typography>
              <strong>{m.engaged}</strong>
              <span>
                <TrendingUpRounded /> {m.engagedChange} vs last period
              </span>
            </Box>
          </Grid>
          <Grid item xs={12} sm={4}>
            <Box className="command-stat">
              <Typography>Retention pulse</Typography>
              <strong>Healthy</strong>
              <span>
                <FiberManualRecordRounded /> {m.reachRate} of users reachable
              </span>
            </Box>
          </Grid>
        </Grid>
      </Card>

      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard
            icon={GroupsRounded}
            label="Reachable users"
            value={m.reachable}
            trend={`+${m.reachableChange} this month`}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard
            icon={AutoGraphRounded}
            label="Activation rate"
            value={m.activation}
            trend={`+${m.activationChange} this month`}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard
            icon={NotificationsActiveRounded}
            label="Push open rate"
            value={m.pushOpen}
            trend={`+${m.pushChange} this month`}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard
            icon={EventRounded}
            label="Events received"
            value={m.events}
            trend={`+${m.eventsChange} this month`}
          />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Card className="saas-card chart-card">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
            >
              <Box>
                <Stack direction="row" alignItems="center" gap={1}>
                  <Typography variant="h3">Reachable audience</Typography>
                  <Chip
                    label={`+${m.reachableChange}`}
                    size="small"
                    className="positive-chip"
                  />
                </Stack>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Unique users contactable through push or email in{" "}
                  {projectName}
                </Typography>
              </Box>
              <ToggleButtonGroup
                exclusive
                size="small"
                value="reachable"
                aria-label="Chart series"
              >
                <ToggleButton value="reachable">Reachable</ToggleButton>
                <ToggleButton value="engaged">Engaged</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <Box className="analytics-chart">
              <Box className="chart-y-axis">
                <span>45k</span>
                <span>30k</span>
                <span>15k</span>
                <span>0</span>
              </Box>
              <svg
                viewBox="0 0 900 150"
                preserveAspectRatio="none"
                aria-label="Reachable audience trend"
              >
                <defs>
                  <linearGradient
                    id={`reachFill-${selectedProject}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#9a55e8" stopOpacity=".22" />
                    <stop offset="100%" stopColor="#9a55e8" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon
                  points={`0,150 ${points} 900,150`}
                  fill={`url(#reachFill-${selectedProject})`}
                />
                <polyline
                  points={points}
                  fill="none"
                  stroke="#8b43dc"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="780"
                  cy="18"
                  r="5"
                  fill="#fff"
                  stroke="#8b43dc"
                  strokeWidth="3"
                />
              </svg>
            </Box>
            <Stack
              direction="row"
              justifyContent="space-between"
              className="chart-labels"
            >
              <span>Aug 20</span>
              <span>Aug 27</span>
              <span>Sep 03</span>
              <span>Sep 10</span>
              <span>Sep 17</span>
            </Stack>
            <Stack direction="row" gap={2.5} className="chart-summary">
              <Box>
                <Typography>Current reach</Typography>
                <strong>{m.reachable}</strong>
              </Box>
              <Box>
                <Typography>New this period</Typography>
                <strong className="green-text">
                  +{selectedProject === "PixlLove" ? "19,842" : "4,684"}
                </strong>
              </Box>
              <Box>
                <Typography>Reachability rate</Typography>
                <strong>{m.reachRate}</strong>
              </Box>
            </Stack>
          </Card>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Card className="saas-card channel-card">
            <Stack direction="row" justifyContent="space-between">
              <Box>
                <Typography variant="h3">Channel performance</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Last 30 days · {projectName}
                </Typography>
              </Box>
              <AutoGraphRounded className="muted-purple" />
            </Stack>
            <Box className="channel-donut">
              <Box className="donut-center">
                <strong>{m.reachRate}</strong>
                <span>reachable</span>
              </Box>
            </Box>
            <Stack gap={1.2} className="channel-legend">
              <Stack direction="row" alignItems="center">
                <Box className="legend-dot push" />
                <Typography sx={{ flex: 1 }} fontSize="var(--fs-12)">
                  Push reachable
                </Typography>
                <strong>
                  {selectedProject === "PixlLove" ? "94,218" : "32,108"}
                </strong>
                <Typography color="#15965e" fontSize="var(--fs-12)">
                  {selectedProject === "PixlLove" ? "73.1%" : "75.9%"}
                </Typography>
              </Stack>
              <Stack direction="row" alignItems="center">
                <Box className="legend-dot email" />
                <Typography sx={{ flex: 1 }} fontSize="var(--fs-12)">
                  Email reachable
                </Typography>
                <strong>
                  {selectedProject === "PixlLove" ? "76,402" : "24,740"}
                </strong>
                <Typography color="#15965e" fontSize="var(--fs-12)">
                  {selectedProject === "PixlLove" ? "59.3%" : "58.5%"}
                </Typography>
              </Stack>
              <Stack direction="row" alignItems="center">
                <Box className="legend-dot overlap" />
                <Typography sx={{ flex: 1 }} fontSize="var(--fs-12)">
                  Both channels
                </Typography>
                <strong>
                  {selectedProject === "PixlLove" ? "41,716" : "14,528"}
                </strong>
                <Typography color="#15965e" fontSize="var(--fs-12)">
                  {selectedProject === "PixlLove" ? "32.4%" : "34.3%"}
                </Typography>
              </Stack>
            </Stack>
            <Button
              href="/dashboard/email"
              sx={{ mt: 1, px: 0 }}
              endIcon={<ArrowForwardRounded />}
            >
              Explore channel analytics
            </Button>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          <Card className="saas-card lifecycle-card">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
            >
              <Box>
                <Typography variant="h3">Lifecycle health</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Where your users are today
                </Typography>
              </Box>
              <Button size="small" href="/dashboard/users">
                Manage
              </Button>
            </Stack>
            <Stack gap={1.8} sx={{ mt: 2.5 }}>
              {[
                ["New users", "12,480", "30%", "#9b53e1"],
                ["Onboarding complete", "16,204", "38%", "#ef7049"],
                ["Paid customers", "8,421", "20%", "#35a579"],
                ["At-risk / inactive", "5,215", "12%", "#e0a04d"],
              ].map(([name, count, share, color]) => (
                <Box key={name} className="lifecycle-row">
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    sx={{ mb: 0.7 }}
                  >
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {name}
                    </Typography>
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {count}
                      <span className="row-share"> · {share}</span>
                    </Typography>
                  </Stack>
                  <Box className="lifecycle-track">
                    <Box sx={{ width: share, bgcolor: color }} />
                  </Box>
                </Box>
              ))}
            </Stack>
            <Button
              href="/dashboard/users"
              sx={{ mt: 2, px: 0 }}
              endIcon={<ArrowForwardRounded />}
            >
              View lifecycle segments
            </Button>
          </Card>
        </Grid>
        <Grid item xs={12} md={7}>
          <Card className="saas-card campaign-performance">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
            >
              <Box>
                <Typography variant="h3">Top performing campaigns</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  Driving the most engaged users this period
                </Typography>
              </Box>
              <Button href="/dashboard/email" size="small">
                View all
              </Button>
            </Stack>
            <Table size="small" sx={{ mt: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Campaign</TableCell>
                  <TableCell>Channel</TableCell>
                  <TableCell>Reach</TableCell>
                  <TableCell align="right">Engagement</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[
                  ["Back in Action", "Email", "22.1K", "42.8%"],
                  ["Welcome Series", "Push", "18.4K", "32.1%"],
                  ["Loyalty Rewards", "Push", "36.7K", "28.4%"],
                ].map(([name, channel, reach, metric], i) => (
                  <TableRow hover key={name}>
                    <TableCell>
                      <Stack direction="row" alignItems="center" gap={1.2}>
                        <Box
                          className={`campaign-mini-icon ${i === 0 ? "orange" : i === 1 ? "purple" : "green"}`}
                        >
                          {i === 0 ? (
                            <EmailRounded fontSize="small" />
                          ) : i === 1 ? (
                            <NotificationsActiveRounded fontSize="small" />
                          ) : (
                            <GroupsRounded fontSize="small" />
                          )}
                        </Box>
                        <Typography fontSize="var(--fs-12)" fontWeight={500}>
                          {name}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={channel}
                        size="small"
                        className="neutral-chip"
                      />
                    </TableCell>
                    <TableCell sx={{ fontSize: "var(--fs-12)" }}>{reach}</TableCell>
                    <TableCell align="right">
                      <Typography
                        fontSize="var(--fs-12)"
                        fontWeight={500}
                        color="#15965e"
                      >
                        {metric}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </Grid>
      </Grid>

      <Card className="saas-card activity-card">
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Box>
            <Typography variant="h3">Live activity</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              A real-time pulse of your active Project
            </Typography>
          </Box>
          <Stack direction="row" alignItems="center" gap={0.7}>
            <Box className="live-dot" />
            <Typography fontSize="var(--fs-12)" fontWeight={500} color="#168c5b">
              Receiving events
            </Typography>
            <Button href="/dashboard/users" size="small" sx={{ ml: 1 }}>
              View users
            </Button>
          </Stack>
        </Stack>
        <Stack className="activity-list">
          {activity.map(([type, object, user, time, color]) => (
            <Stack
              direction="row"
              alignItems="center"
              gap={1.5}
              className="activity-row"
              key={type}
            >
              <Box
                className="activity-icon"
                sx={{ color, bgcolor: `${color}14` }}
              >
                {type === "Event received" ? (
                  <CodeRounded />
                ) : type === "Push opened" ? (
                  <NotificationsActiveRounded />
                ) : type === "Audience entered" ? (
                  <GroupsRounded />
                ) : (
                  <CheckCircleRounded />
                )}
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography fontSize="var(--fs-12)" fontWeight={500}>
                  {type}
                </Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {user} <span className="activity-separator">·</span> {object}
                </Typography>
              </Box>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {time}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </Card>
    </Stack>
  );
}

const SOURCE_BADGE: Record<UserSource, { label: string; color: string; bg: string }> = {
  sdk: { label: "SDK", color: "#1d4ed8", bg: "#e0ecff" },
  webhook: { label: "Webhook", color: "#6d28d9", bg: "#efe7fd" },
  import: { label: "Import", color: "#b45309", bg: "#fdf0dc" },
};

/** Short source badges; a user known to the SDK and the webhook shows both. */
function SourceBadges({ sources }: { sources?: UserSource[] }) {
  if (!sources?.length) return <Typography fontSize="var(--fs-12)" color="text.secondary">—</Typography>;
  return (
    <Stack direction="row" gap={0.5} flexWrap="wrap">
      {sources.map((source) => (
        <Box
          key={source}
          component="span"
          sx={{ px: 0.75, py: 0.125, borderRadius: 1, fontSize: "var(--fs-11)", fontWeight: 600, lineHeight: 1.6, color: SOURCE_BADGE[source].color, bgcolor: SOURCE_BADGE[source].bg, whiteSpace: "nowrap" }}
        >
          {SOURCE_BADGE[source].label}
        </Box>
      ))}
    </Stack>
  );
}

// The 4 default segments every project starts with (on); other predefined segments appear once switched on
// (Create segment → a default, or a Webhook segment association) or mapped to a webhook segment.
const DEFAULT_PRESETS = new Set(["user_identified", "registration_started", "registration_completed", "paywall_drop_off"]);
// A segment that follows the webhook (server/product rules) is controlled by its Webhook mapping row: shown only while on.
function segmentInUse(segment: LifecycleSegment) {
  const followsWebhook = segment.rules?.source === "server" || segment.rules?.source === "product";
  if (!segment.preset && followsWebhook) return segment.enabled !== false;
  if (!segment.preset || DEFAULT_PRESETS.has(segment.preset) || segment.enabled !== false) return true;
  const mapped = segment.rules?.mappedEvents;
  return Array.isArray(mapped) && mapped.length > 0;
}

export function UsersSection() {
  const { language } = useTranslation();
  const german = language === "de";
  // Same rule as Webhook mapping: Default = one of PixlPush's built-in lifecycle segments
  // (preset, or a webhook segment associated with one by name); everything else is Custom.
  const isDefaultSegment = (row: LifecycleSegment) =>
    Boolean(row.preset) || SEGMENT_PURPOSES.some((item) => item.key !== "other" && item.label === row.name);
  // List order: Default Other, Default Purchase, then Custom (Other, then Purchase); stable within each group.
  const segmentGroup = (row: LifecycleSegment) => (isDefaultSegment(row) ? 0 : 2) + (row.segmentType === "purchase" ? 1 : 0);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const highlightedId = searchParams.get("highlight");
  const [tab, setTab] = useState<"users" | "segments" | "groups">(
    requestedTab === "segments" || requestedTab === "groups"
      ? requestedTab
      : "users",
  );
  const [createGroupOpen, setCreateGroupOpen] = useState(() => searchParams.get("createGroup") === "1");
  const [createSegmentOpen, setCreateSegmentOpen] = useState(false);
  const [segmentSdk, setSegmentSdk] = useState<"web" | "mobile">();
  // ?import=1 (from Max's "import my users" prompt) opens the import dialog directly.
  const [importUsersOpen, setImportUsersOpen] = useState(searchParams.get("import") === "1");
  const queryClient = useQueryClient();
  const [userSearch, setUserSearch] = useState("");
  const [userCursors, setUserCursors] = useState<string[]>([]);
  const [segmentSearch, setSegmentSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  // What the server was last asked for: set once the user pauses typing, not on every key.
  const [appliedUserSearch, setAppliedUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<UserListFilter>("all");
  const selectedProject = useSelector(
    (state: RootState) => state.ui.selectedProject,
  );
  const { active } = useActiveProject();
  const projectName = active?.name ?? "this project";
  const project = projectContext(selectedProject);
  const usersQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: [
      "projects",
      "users",
      active?.id,
      appliedUserSearch,
      userFilter,
      userCursors[userCursors.length - 1],
    ],
    queryFn: () =>
      usersApi.list(active!.id, {
        search: appliedUserSearch,
        filter: userFilter,
        limit: 100,
        cursor: userCursors[userCursors.length - 1],
      }),
    enabled: Boolean(active?.id),
    refetchInterval: tab === "users" ? 60_000 : false,
  });
  const segmentsQuery = useQuery({
    queryKey: ["projects", "lifecycle-segments", active?.id],
    queryFn: () => lifecycleSegmentsApi.list(active!.id),
    enabled: Boolean(active?.id),
  });
  const segmentEventsQuery = useQuery({
    queryKey: ["projects", "events", "catalog", active?.id, segmentSdk],
    queryFn: () => eventsApi.listCatalog(active!.id, segmentSdk!),
    enabled: Boolean(active?.id && createSegmentOpen && segmentSdk),
  });
  const groupsQuery = useQuery({
    queryKey: ["projects", "audience-groups", active?.id],
    queryFn: () => audienceGroupsApi.list(active!.id),
    enabled: Boolean(active?.id),
  });
  // Deletes the classification only; the users stay (their segment is cleared).
  const [settingsSegment, setSettingsSegment] = useState<LifecycleSegment | null>(null);
  const deleteSegment = useMutation({
    mutationFn: (segmentId: string) =>
      lifecycleSegmentsApi.delete(active!.id, segmentId),
    onSuccess: (_result, segmentId) => {
      trackNamedWebsiteEvent("lifecycle_segment_delete_succeeded", { segment_id: segmentId });
      queryClient.invalidateQueries({
        queryKey: ["projects", "lifecycle-segments", active?.id],
      });
      queryClient.invalidateQueries({ queryKey: ["projects", "users"] });
    },
    onError: (cause, segmentId) => trackNamedWebsiteEvent("lifecycle_segment_delete_failed", { segment_id: segmentId, error_category: analyticsErrorCategory(cause) }),
  });
  // On/off: a switched-off segment is skipped by the re-sort, so its users move out.
  const toggleSegment = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      lifecycleSegmentsApi.update(active!.id, id, { enabled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects", "lifecycle-segments", active?.id] });
      queryClient.invalidateQueries({ queryKey: ["projects", "users"] });
    },
  });
  const deleteGroup = useMutation({
    mutationFn: (groupId: string) =>
      audienceGroupsApi.delete(active!.id, groupId),
    onSuccess: (_result, groupId) => {
      trackNamedWebsiteEvent("audience_group_delete_succeeded", { group_id: groupId });
      return queryClient.invalidateQueries({
        queryKey: ["projects", "audience-groups", active?.id],
      });
    },
    onError: (cause, groupId) => trackNamedWebsiteEvent("audience_group_delete_failed", { group_id: groupId, error_category: analyticsErrorCategory(cause) }),
  });
  const createGroup = useMutation({
    mutationFn: (input: { name: string; description: string }) =>
      audienceGroupsApi.create(active!.id, input),
    onSuccess: (group) => {
      trackNamedWebsiteEvent("audience_group_create_succeeded", { group_id: group.id });
      queryClient.invalidateQueries({
        queryKey: ["projects", "audience-groups", active?.id],
      });
      setCreateGroupOpen(false);
      queryClient.invalidateQueries({ queryKey: ["form-groups", active?.id] });
      const returnTo = safeFormAudienceReturnTo(searchParams.get("returnTo"));
      if (returnTo) router.push(`${returnTo}&newGroupId=${encodeURIComponent(group.id)}`);
      else router.push(`/dashboard/users/groups/${group.id}?tab=groups`);
    },
    onError: (cause) => trackNamedWebsiteEvent("audience_group_create_failed", { error_category: analyticsErrorCategory(cause) }),
  });
  const createSegment = useMutation({
    mutationFn: (input: {
      name: string;
      description: string;
      rules: SegmentRulesInput;
    }) =>
      lifecycleSegmentsApi.create(active!.id, {
        name: input.name,
        description: input.description || undefined,
        rules: input.rules,
      }),
    onSuccess: (segment) => {
      trackNamedWebsiteEvent("lifecycle_segment_create_succeeded", { segment_id: segment.id });
      queryClient.invalidateQueries({
        queryKey: ["projects", "lifecycle-segments", active?.id],
      });
      setCreateSegmentOpen(false);
      setSegmentSdk(undefined);
      router.push(`/dashboard/users/segments/${segment.id}?tab=segments`);
    },
    onError: (cause) => trackNamedWebsiteEvent("lifecycle_segment_create_failed", { error_category: analyticsErrorCategory(cause) }),
  });
  useEffect(() => setUserCursors([]), [appliedUserSearch, userFilter, active?.id]);
  useEffect(() => {
    if (
      requestedTab === "users" ||
      requestedTab === "segments" ||
      requestedTab === "groups"
    )
      setTab(requestedTab);
  }, [requestedTab]);
  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(
      () =>
        router.replace(
          `/dashboard/users?tab=${encodeURIComponent(requestedTab === "segments" || requestedTab === "groups" ? requestedTab : tab)}`,
          { scroll: false },
        ),
      4600,
    );
    return () => window.clearTimeout(timer);
  }, [highlightedId, requestedTab, router, tab]);
  const statsQuery = useQuery({
    queryKey: ["projects", "users", "stats", active?.id],
    queryFn: () => userStatsApi.get(active!.id),
    enabled: Boolean(active?.id),
    refetchInterval: tab === "users" ? 60_000 : false,
  });
  const stats = statsQuery.data;
  const tabs = [
    {
      id: "users" as const,
      label: german ? "Alle Nutzer" : "All users",
      icon: PeopleAltRounded,
      count: stats ? stats.total.toLocaleString() : "—",
    },
    {
      id: "segments" as const,
      label: german ? "Lifecycle-Segmente" : "Lifecycle segments",
      icon: InsightsRounded,
      count: segmentsQuery.data
        ? segmentsQuery.data.filter(segmentInUse).length.toLocaleString()
        : "—",
    },
    {
      id: "groups" as const,
      label: german ? "Zielgruppen" : "Audience groups",
      icon: GroupsRounded,
      count: groupsQuery.data ? groupsQuery.data.length.toLocaleString() : "—",
    },
  ];
  const users = usersQuery.data?.users ?? [];
  // One imported user at a time; a whole file is removed from Import users → Previous imports.
  const [deleteUser, setDeleteUser] = useState<EndUser | null>(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const deleteUsers = useMutation({
    mutationFn: (ids: string[]) => usersApi.deleteImported(active!.id, ids),
    onSuccess: ({ deleted }) => {
      setDeleteNotice(
        deleted
          ? german
            ? `${deleteUser?.externalUserId || deleteUser?.email || "Nutzer"} gelöscht.`
            : `${deleteUser?.externalUserId || deleteUser?.email || "User"} deleted.`
          : german
            ? "Dieser Nutzer kann nicht gelöscht werden: Er stammt auch aus deiner App oder deinem Webhook."
            : "This user can't be deleted: it also comes from your app or webhook.",
      );
      setDeleteUser(null);
      queryClient.invalidateQueries({ queryKey: ["projects", "users"] });
    },
  });
  const formatDate = (value: string | null) =>
    value ? formatUserDateTime(value) : german ? "Nie" : "Never";
  const handleTabChange = (nextTab: "users" | "segments" | "groups") => {
    trackNamedWebsiteEvent("users_view_changed", { view_name: nextTab });
    setTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "users") params.delete("tab");
    else params.set("tab", nextTab);
    const query = params.toString();
    router.replace(`/dashboard/users${query ? `?${query}` : ""}`, { scroll: false });
  };
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  // Every user (all pages), every field. Writable fields use the importer's
  // header names; "PixlPush ..." / timestamp columns are info only and the
  // importer skips them, so the file can be re-imported as-is.
  const exportUsers = async () => {
    if (!active || exporting) return;
    trackNamedWebsiteEvent("users_export_started", { filter: userFilter });
    setExporting(true);
    try {
      const all: EndUser[] = [];
      let cursor: string | null = null;
      do {
        const page = await usersApi.list(active.id, { limit: 100, cursor });
        all.push(...page.users);
        cursor = page.nextCursor;
      } while (cursor);

      const blob = new Blob([usersToCsv(all)], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "users.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      trackNamedWebsiteEvent("users_export_succeeded", { user_count: all.length, filter: userFilter });
    } catch {
      trackNamedWebsiteEvent("users_export_failed", { filter: userFilter, error_category: "unknown" });
      setExportError(german ? "Deine Nutzer konnten gerade nicht exportiert werden. Bitte versuche es erneut." : "We couldn't export your users right now. Please try again.");
    } finally {
      setExporting(false);
    }
  };
  const userColumns: DataTableColumn<EndUser>[] = [
    {
      key: "externalUserId",
      label: german ? "Nutzer" : "User",
      render: (row) => (
        <Box
          className="user-table-link"
          role="link"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ")
              router.push(`/dashboard/users/${row.id}?tab=users`);
          }}
        >
          <Typography fontSize="var(--fs-12)" fontWeight={500}>
            {row.externalUserId || row.id}
          </Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {row.name || (row.externalUserId ? (german ? "Identifizierter Nutzer" : "Identified user") : (german ? "Anonymer Nutzer" : "Anonymous user"))}
          </Typography>
        </Box>
      ),
    },
    {
      key: "sources",
      label: "Source",
      render: (row) => <SourceBadges sources={row.sources} />,
    },
    {
      key: "lifecycleSegment",
      label: german ? "Lifecycle-Segment" : "Lifecycle segment",
      render: (row) => (
        <Typography fontSize="var(--fs-12)">
          {row.lifecycleSegment?.name || (german ? "Kein Segment" : "No segment")}
        </Typography>
      ),
    },
    {
      key: "email",
      label: german ? "E-Mail" : "Email",
      render: (row) => (
        <Typography fontSize="var(--fs-12)">{row.email || "—"}</Typography>
      ),
    },
    {
      key: "lastActiveAt",
      label: german ? "Zuletzt aktiv" : "Last active",
      render: (row) => (
        <Typography fontSize="var(--fs-12)">{formatDate(row.lastActiveAt)}</Typography>
      ),
    },
    {
      key: "country",
      label: german ? "Land" : "Country",
      render: (row) => (
        <Typography fontSize="var(--fs-12)">{row.country || (german ? "Unbekannt" : "Unknown")}</Typography>
      ),
    },
    {
      key: "actions",
      label: "",
      align: "right",
      render: (row) =>
        row.deletable ? (
          <IconButton
            size="small"
            aria-label={`Delete ${row.externalUserId || row.email || row.id}`}
            onClick={(event) => {
              event.stopPropagation();
              setDeleteUser(row);
            }}
          >
            <DeleteOutlineRounded fontSize="small" color="error" />
          </IconButton>
        ) : null,
    },
  ];
  const segments = (segmentsQuery.data ?? []).filter(segmentInUse).filter((segment) =>
    `${segment.name} ${segment.description ?? ""}`
      .toLowerCase()
      .includes(segmentSearch.toLowerCase()),
 ).sort((a, b) => segmentGroup(a) - segmentGroup(b));
  const segmentTotalUsers = segments.reduce(
    (sum, segment) => sum + (segment.userCount ?? segment.usersCount ?? 0),
    0,
  );
  const segmentColumns: DataTableColumn<LifecycleSegment>[] = [
    {
      key: "name",
      label: german ? "Segment" : "Segment",
      render: (row) => (
        <Box
          className="segment-table-link"
          role="link"
          tabIndex={0}
          onClick={() =>
            router.push(`/dashboard/users/segments/${row.id}?tab=segments`)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ")
              router.push(`/dashboard/users/segments/${row.id}?tab=segments`);
          }}
        >
          <Stack direction="row" alignItems="center" gap={1.2}>
            <Box className="segment-color" sx={{ bgcolor: "#9b53e1" }} />
            <Box>
              <Stack direction="row" alignItems="center" gap={1}>
                <Typography fontSize="var(--fs-12)" fontWeight={500}>
                  {row.name}
                </Typography>
                <Chip label={isDefaultSegment(row) ? (german ? "STANDARD" : "DEFAULT") : (german ? "BENUTZERDEFINIERT" : "CUSTOM")} size="small" />
              </Stack>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {row.description ||
                  (row.rules?.source === "server" ? (german ? "Durch Ereignisse von deinem Server aktualisiert." : "Updated by events from your server.") : row.rules?.source === "product" ? (german ? "Aus den Abo-Daten deines Servers für die ausgewählten Produkte aktualisiert." : "Updated from your server's subscription data for the selected products.") : (german ? "Automatisch anhand der Nutzeraktivität aktualisiert." : "Automatically updated based on user activity."))}
              </Typography>
            </Box>
          </Stack>
        </Box>
      ),
    },
    {
      key: "updatedAt",
      label: german ? "Aktiviert" : "Enabled",
      render: (row) => (
        <FormControlLabel
          sx={mappingSwitchLabelSx}
          onClick={(event) => event.stopPropagation()}
          control={
            <Switch
              sx={webhookSwitchSx}
              checked={row.enabled !== false}
              disabled={toggleSegment.isPending && toggleSegment.variables?.id === row.id}
              onChange={(_event, enabled) => toggleSegment.mutate({ id: row.id, enabled })}
            />
          }
          label={row.enabled !== false ? (german ? "Aktiviert" : "Enabled") : (german ? "Deaktiviert" : "Disabled")}
        />
      ),
    },
    {
      key: "share",
      label: german ? "Anteil" : "Share",
      align: "right",
      render: (row) => (
        <Typography fontSize="var(--fs-12)">
          {segmentTotalUsers
            ? `${Math.round(((row.userCount ?? row.usersCount ?? 0) / segmentTotalUsers) * 100)}%`
            : "—"}
        </Typography>
      ),
    },
    {
      key: "userCount",
      label: german ? "Nutzer" : "Users",
      align: "right",
      render: (row) => (
        <Box className="segment-count">
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            <GroupsRounded fontSize="inherit" /> {german ? "Nutzer" : "Users"}
          </Typography>
          <strong>
            {(row.userCount ?? row.usersCount ?? 0).toLocaleString()}
          </strong>
        </Box>
      ),
    },
    {
      key: "action",
      label: "",
      align: "right",
      render: (row) => (
        <Stack direction="row" justifyContent="flex-end">
        <IconButton
          aria-label={`${german ? "Einstellungen" : "Settings"} ${row.name}`}
          title={german ? "Segment-Einstellungen" : "Segment settings"}
          onClick={() => setSettingsSegment(row)}
        >
          <SettingsOutlined fontSize="small" />
        </IconButton>
        {row.preset ? null : (
        <IconButton
            aria-label={`${german ? "Segment löschen" : "Delete"} ${row.name}`}
            title={german ? "Segment löschen" : "Delete segment"}
          className="group-delete-button"
          disabled={deleteSegment.isPending}
          onClick={() => {
            trackNamedWebsiteEvent("lifecycle_segment_delete_started", { segment_id: row.id });
            if (
              window.confirm(
                german ? `Segment „${row.name}“ löschen? Die Nutzer bleiben erhalten, verlieren aber diese Klassifizierung.` : `Delete the segment "${row.name}"? Its users are kept; they just lose this classification.`,
              )
            )
              deleteSegment.mutate(row.id);
          }}
        >
          <DeleteOutlineRounded fontSize="small" />
        </IconButton>
        )}
        </Stack>
      ),
    },
  ];
  const groups = (groupsQuery.data ?? []).filter((group) =>
    `${group.name} ${group.description ?? ""}`
      .toLowerCase()
      .includes(groupSearch.toLowerCase()),
  );
  const groupColumns: DataTableColumn<AudienceGroup>[] = [
    {
      key: "name",
      label: german ? "Zielgruppe" : "Audience group",
      render: (row) => (
        <Stack
          direction="row"
          alignItems="center"
          gap={1.2}
          className="group-table-link"
          role="link"
          tabIndex={0}
          onClick={() =>
            router.push(`/dashboard/users/groups/${row.id}?tab=groups`)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              router.push(`/dashboard/users/groups/${row.id}?tab=groups`);
            }
          }}
        >
          <Box className="group-dot" />
          <Box>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontSize="var(--fs-12)" fontWeight={500}>
                {row.name}
              </Typography>
              <Chip label={row.rules ? (german ? "REGELBASIERT" : "RULE-BASED") : (german ? "MANUELL" : "MANUAL")} size="small" />
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {row.description || (row.rules ? (german ? "Mitglieder werden hinzugefügt, sobald sie deine Regeln erfüllen" : "Members are added when they match your rules") : (german ? "Mitglieder werden hinzugefügt, wenn du sie hinzufügst" : "Members are added when you add them"))}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      key: "updatedAt",
      label: german ? "Aktualisiert" : "Updated",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.updatedAt
            ? formatUserDateTime(row.updatedAt)
            : (german ? "Automatisch aktualisiert" : "Updated automatically")}
        </Typography>
      ),
    },
    {
      key: "memberCount",
      label: german ? "Nutzer" : "Users",
      align: "right",
      render: (row) => (
        <Box className="segment-count">
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            <GroupsRounded fontSize="inherit" /> {german ? "Nutzer" : "Users"}
          </Typography>
          <strong>{(row.memberCount ?? 0).toLocaleString()}</strong>
        </Box>
      ),
    },
    {
      key: "action",
      label: "",
      align: "right",
      render: (row) => (
        <Stack
          direction="row"
          justifyContent="flex-end"
          alignItems="center"
          gap={0.5}
        >
          <Button
            size="small"
            variant="outlined"
            className="group-view-button"
            onClick={() =>
              router.push(`/dashboard/users/groups/${row.id}?tab=groups`)
            }
          >
            {german ? "Zielgruppe anzeigen" : "View group"}
          </Button>
          <IconButton
            aria-label={`${german ? "Entfernen" : "Remove"} ${row.name}`}
            title={german ? "Zielgruppe entfernen" : "Remove group"}
            className="group-delete-button"
            disabled={deleteGroup.isPending}
            onClick={() => {
              trackNamedWebsiteEvent("audience_group_delete_started", { group_id: row.id });
              if (window.confirm(german ? `Zielgruppe ${row.name} löschen?` : `Delete ${row.name}?`))
                deleteGroup.mutate(row.id);
            }}
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconButton>
        </Stack>
      ),
    },
  ];
  return (
    <Stack gap={2.5} className="users-workspace">
      <PremiumWorkspaceTabs
        value={tab}
        onChange={handleTabChange}
        ariaLabel={german ? "Nutzeransichten" : "User views"}
        options={tabs.map(({ id, ...option }) => ({ value: id, ...option }))}
      />
      {tab === "users" && (
        <Stack gap={2}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <StatCard
                icon={GroupsRounded}
                label={german ? "Alle Nutzer" : "All users"}
                value={stats ? stats.total.toLocaleString() : "—"}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <StatCard
                icon={NotificationsActiveRounded}
                label={german ? "Erreichbare Nutzer" : "Reachable users"}
                value={stats ? stats.reachable.toLocaleString() : "—"}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <StatCard
                icon={EventRounded}
                label={german ? "Ereignisse heute" : "Events today"}
                value={stats ? stats.eventsToday.toLocaleString() : "—"}
              />
            </Grid>
          </Grid>
          <Card className="saas-card data-panel">
            <Stack
              direction={{ xs: "column", lg: "row" }}
              justifyContent="space-between"
              alignItems={{ lg: "center" }}
              gap={2}
            >
              <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} gap={1.5} sx={{ flexShrink: 0 }}>
                <Typography variant="h3" sx={{ whiteSpace: "nowrap" }}>{german ? "Alle Nutzer" : "All users"}</Typography>
                <Select
                  size="small"
                  value={userFilter}
                  onChange={(event) => setUserFilter(event.target.value as UserListFilter)}
                  className="filter-select"
                  MenuProps={{
                    slotProps: {
                      paper: {
                        sx: {
                          maxHeight: "min(480px, 70vh)",
                          scrollbarWidth: "thin",
                          "&::-webkit-scrollbar": { width: 6 },
                          "&::-webkit-scrollbar-thumb": { borderRadius: 3, bgcolor: "divider" },
                        },
                      },
                    },
                  }}
                  startAdornment={
                    <InputAdornment position="start">
                      <FilterListRounded fontSize="small" />
                    </InputAdornment>
                  }
                >
                  {userFilterOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      <UserFilterOption label={localizedUserFilterLabel(option.value, german)} count={userFilterCount(stats, option.value)} />
                    </MenuItem>
                  ))}
                </Select>
              </Stack>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                alignItems={{ sm: "center" }}
                flexWrap={{ sm: "wrap", lg: "nowrap" }}
                justifyContent={{ lg: "flex-end" }}
                gap={1}
                sx={{
                  "& .MuiButton-root": { whiteSpace: "nowrap", flexShrink: 0 },
                  "& > :not(.MuiButton-root)": { minWidth: { sm: 320 }, flex: { sm: "1 1 320px" }, maxWidth: { lg: 380 } },
                }}
              >
                <SearchField
                  value={userSearch}
                  onChange={setUserSearch}
                  onSearch={setAppliedUserSearch}
                  placeholder={german ? "Nach Nutzer-ID, E-Mail oder Land suchen" : "Search by user ID, email or country"}
                />
                <Button
                  variant="contained"
                  startIcon={<FileUploadRounded />}
                  className="users-import-button"
                  onClick={() => setImportUsersOpen(true)}
                >
                  {german ? "Nutzer importieren" : "Import users"}
                </Button>
                <Button
                  variant="contained"
                  startIcon={<FileDownloadRounded />}
                  className="users-export-button"
                  onClick={exportUsers}
                  disabled={!users.length || exporting}
                >
                  {exporting ? (german ? "Export wird erstellt…" : "Exporting…") : (german ? "Exportieren" : "Export")}
                </Button>
              </Stack>
            </Stack>
            {exportError && (
              <Alert severity="error" onClose={() => setExportError(null)} sx={{ mb: 1.5 }}>
                {exportError}
              </Alert>
            )}
            {deleteNotice && (
              <Alert severity="success" onClose={() => setDeleteNotice("")} sx={{ mb: 1.5 }}>
                {deleteNotice}
              </Alert>
            )}
            {deleteUsers.isError && (
              <Alert severity="error" onClose={() => deleteUsers.reset()} sx={{ mb: 1.5 }}>
                We couldn&apos;t delete those users. Please try again.
              </Alert>
            )}
            <DeleteConfirmDialog
              open={Boolean(deleteUser)}
              onClose={() => setDeleteUser(null)}
              loading={deleteUsers.isPending}
              onConfirm={() => deleteUser && deleteUsers.mutate([deleteUser.id])}
              title={`Delete ${deleteUser?.externalUserId || deleteUser?.email || "this user"}?`}
              description="This imported user is removed from your users, audiences and sends. To remove everyone from one file, delete it under Import users → Previous imports."
            />
            {usersQuery.isError ? (
              <EmptyState
                size="compact"
                {...listEmpty({
                  noun: "users",
                  error: "Could not load users",
                  onRetry: () => usersQuery.refetch(),
                })}
              />
            ) : (
              <ReusableDataTable
                columns={userColumns}
                rows={users}
                onRowClick={(row) => router.push(`/dashboard/users/${row.id}?tab=users`)}
                totalCount={users.length}
                noun="users"
                empty={listEmpty({
                  icon: <PeopleAltOutlined />,
                  noun: "users",
                  description: german ? "Nutzer erscheinen hier, sobald deine App sie über das SDK sendet oder du sie importierst." : "Users appear here once your app sends them through the SDK or you import them.",
                  search: appliedUserSearch,
                  onClear: () => {
                    setUserSearch("");
                    setAppliedUserSearch("");
                  },
                })}
                showMenu={false}
                loading={
                  usersQuery.isPending ||
                  usersQuery.isFetching ||
                  userSearch.trim() !== appliedUserSearch
                }
                hasNextPage={Boolean(usersQuery.data?.nextCursor)}
                hasPreviousPage={userCursors.length > 0}
                onNextPage={() =>
                  usersQuery.data?.nextCursor &&
                  setUserCursors((current) => [
                    ...current,
                    usersQuery.data!.nextCursor!,
                  ])
                }
                onPreviousPage={() =>
                  setUserCursors((current) => current.slice(0, -1))
                }
              />
            )}
          </Card>
        </Stack>
      )}
      {tab === "segments" && (
        <Stack gap={2}>
          <Card className="setup-strip segment-getting-started">
            <Box className="setup-intro">
              <Box className="setup-icon">
                <DonutLargeRounded />
              </Box>
              <Box>
                <Typography fontWeight={600}>{german ? "Erste Schritte" : "Getting started"}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {german ? <>Erstelle <strong>Lifecycle-Segmente</strong> basierend auf dem Verhalten der Nutzer in deiner App. Integriere das SDK, wähle Ereignisse, lege Bedingungen und Filter fest – wir halten die Segmente automatisch aktuell.</> : <>Create <strong>Lifecycle Segments</strong> based on what users do in your app. Integrate the SDK, choose events, set conditions and filters, and we&apos;ll keep segments up to date automatically.</>}
                </Typography>
                <Button
                  href="/docs"
                  size="small"
                  sx={{ mt: 1, px: 0 }}
                  endIcon={<ArrowForwardRounded />}
                >
                  {german ? "Dokumentation anzeigen" : "View documentation"}
                </Button>
              </Box>
            </Box>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              gap={1}
              className="setup-steps"
            >
              <Box className="setup-step">
                <Box className="setup-step-icon">
                  <CodeRounded />
                </Box>
                <Box>
                  <Stack direction="row" alignItems="center" gap={0.7}>
                    <span>1</span>
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {german ? "SDK integrieren" : "Integrate SDK"}
                    </Typography>
                  </Stack>
                  <Typography className="setup-step-desc">
                    {german ? "Verbinde das PixlPush-SDK, um Ereignisse aus deiner App zu senden." : "Connect the PixlPush SDK to start sending events from your app."}
                  </Typography>
                </Box>
              </Box>
              <Box className="setup-step">
                <Box className="setup-step-icon">
                  <AutoGraphRounded />
                </Box>
                <Box>
                  <Stack direction="row" alignItems="center" gap={0.7}>
                    <span>2</span>
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {german ? "Ereignisse auswählen" : "Choose events"}
                    </Typography>
                  </Stack>
                  <Typography className="setup-step-desc">
                    {german ? "Wähle die Ereignisse aus, die du erfassen möchtest, z. B. Registrierung, Kauf oder Bildschirmansicht." : "Pick the events you want to track, like sign up, purchase or screen view."}
                  </Typography>
                </Box>
              </Box>
              <Box className="setup-step">
                <Box className="setup-step-icon">
                  <FilterListRounded />
                </Box>
                <Box>
                  <Stack direction="row" alignItems="center" gap={0.7}>
                    <span>3</span>
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {german ? "Bedingungen hinzufügen" : "Add conditions"}
                    </Typography>
                  </Stack>
                  <Typography className="setup-step-desc">
                    {german ? "Definiere Regeln und Filter, um die richtigen Nutzer in das Segment aufzunehmen." : "Define rules and filters to include the right users in the segment."}
                  </Typography>
                </Box>
              </Box>
              <Box className="setup-step">
                <Box className="setup-step-icon">
                  <GroupsRounded />
                </Box>
                <Box>
                  <Stack direction="row" alignItems="center" gap={0.7}>
                    <span>4</span>
                    <Typography fontSize="var(--fs-12)" fontWeight={500}>
                      {german ? "Segmentaktualisierungen" : "Segment updates"}
                    </Typography>
                  </Stack>
                  <Typography className="setup-step-desc">
                    {german ? "Segmente werden automatisch aktualisiert, sobald Nutzer in deiner App aktiv werden." : "Segments update automatically as users take action in your app."}
                  </Typography>
                </Box>
              </Box>
            </Stack>
          </Card>
          <Card className="saas-card data-panel">
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              gap={2}
            >
              <Box>
                <Typography variant="h3">{german ? "Lifecycle-Segmente" : "Lifecycle segments"}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {german ? `Automatische Klassifizierungen, die aktualisiert werden, sobald Nutzer in ${projectName} aktiv werden.` : <>Automatic classifications that update as users take action in {projectName}.</>}
                </Typography>
              </Box>
              <Button
                variant="contained"
                startIcon={<AddRounded />}
                onClick={() => { trackNamedWebsiteEvent("lifecycle_segment_create_started", { source: "users_segments" }); setCreateSegmentOpen(true); }}
              >
                {german ? "Segment erstellen" : "Create segment"}
              </Button>
            </Stack>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              gap={1.2}
              className="data-toolbar"
            >
              <SearchField
                value={segmentSearch}
                onChange={setSegmentSearch}
                placeholder={german ? "Segmente durchsuchen" : "Search segments"}
              />
              <Select
                size="small"
                defaultValue="updated"
                className="filter-select"
                startAdornment={
                  <InputAdornment position="start">
                    <CalendarTodayRounded fontSize="small" />
                  </InputAdornment>
                }
              >
                <MenuItem value="updated">{german ? "Zuletzt aktualisiert" : "Recently updated"}</MenuItem>
                <MenuItem value="created">{german ? "Erstellungsdatum" : "Date created"}</MenuItem>
                <MenuItem value="largest">{german ? "Meiste Nutzer" : "Most users"}</MenuItem>
              </Select>
            </Stack>
            {segmentsQuery.isError ? (
              <EmptyState
                size="compact"
                {...listEmpty({
                  noun: "segments",
                  error: "Could not load lifecycle segments",
                  onRetry: () => segmentsQuery.refetch(),
                })}
              />
            ) : (
              <ReusableDataTable
                columns={segmentColumns}
                rows={segments}
                totalCount={segments.length}
                noun="segments"
                highlightedRowId={highlightedId}
                empty={listEmpty({
                  icon: <DonutLargeOutlined />,
                  noun: "segments",
                  description: german ? "Segmente gruppieren Nutzer nach ihrer Position im Lifecycle." : "Segments group users by where they are in their lifecycle.",
                  search: segmentSearch,
                  onClear: () => setSegmentSearch(""),
                  create: {
                    label: german ? "Segment erstellen" : "Create segment",
                    onClick: () => setCreateSegmentOpen(true),
                  },
                })}
                showMenu={false}
                loading={segmentsQuery.isPending || segmentsQuery.isFetching}
              />
            )}
          </Card>
        </Stack>
      )}
      {tab === "groups" && (
        <Card className="saas-card data-panel">
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            gap={2}
          >
            <Box>
              <Typography variant="h3">{german ? "Zielgruppen" : "Audience groups"}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
              {german ? "Organisiere Nutzer mithilfe von Lifecycle-Segmenten, Nutzerdaten und Bedingungen in dynamischen Zielgruppen für gezielte Kampagnen und Journey-Automatisierungen." : "Organize users into dynamic audience groups using lifecycle segments, user data, and conditions for targeted campaigns and Journey Automations."}
              </Typography>
            </Box>
            <Button
              variant="contained"
              startIcon={<AddRounded />}
              onClick={() => { trackNamedWebsiteEvent("audience_group_create_started", { source: "users_groups" }); setCreateGroupOpen(true); }}
            >
              {german ? "Zielgruppe erstellen" : "Create group"}
            </Button>
          </Stack>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            gap={1.2}
            className="data-toolbar"
          >
            <SearchField
              value={groupSearch}
              onChange={setGroupSearch}
              placeholder={german ? "Zielgruppen durchsuchen" : "Search audience groups"}
            />
            <Select
              size="small"
              defaultValue="created"
              className="filter-select"
              startAdornment={
                <InputAdornment position="start">
                  <CalendarTodayRounded fontSize="small" />
                </InputAdornment>
              }
            >
              <MenuItem value="created">{german ? "Erstellungsdatum" : "Date created"}</MenuItem>
              <MenuItem value="updated">{german ? "Zuletzt aktualisiert" : "Recently updated"}</MenuItem>
              <MenuItem value="largest">{german ? "Meiste Nutzer" : "Most users"}</MenuItem>
            </Select>
          </Stack>
          {groupsQuery.isError ? (
            <EmptyState
              size="compact"
              {...listEmpty({
                noun: "audience groups",
                error: "Could not load audience groups",
                onRetry: () => groupsQuery.refetch(),
              })}
            />
          ) : (
            <ReusableDataTable
              columns={groupColumns}
              rows={groups}
              totalCount={groups.length}
              noun="groups"
              highlightedRowId={highlightedId}
              empty={listEmpty({
                icon: <GroupsOutlined />,
                noun: "audience groups",
                description: german ? "Zielgruppen sind gespeicherte Audiences, die du in Kampagnen und Journeys ansprechen kannst." : "Groups are saved audiences you can target in campaigns and journeys.",
                search: groupSearch,
                onClear: () => setGroupSearch(""),
                create: {
                  label: german ? "Zielgruppe erstellen" : "Create group",
                  onClick: () => setCreateGroupOpen(true),
                },
              })}
              showMenu={false}
              loading={groupsQuery.isPending || groupsQuery.isFetching}
            />
          )}
        </Card>
      )}
      <AudienceGroupCreateDialog
        open={createGroupOpen}
        onClose={() => {
          if (createGroup.isPending) return;
          if (createGroupOpen) trackNamedWebsiteEvent("audience_group_create_cancelled", { source: "users_groups" });
          setCreateGroupOpen(false);
          const returnTo = safeFormAudienceReturnTo(searchParams.get("returnTo"));
          if (returnTo) router.push(returnTo);
          else if (searchParams.get("createGroup") === "1") router.replace("/dashboard/users?tab=groups", { scroll: false });
        }}
        onCreate={(name, description) => {
          trackNamedWebsiteEvent("audience_group_create_submitted", { source: "users_groups" });
          createGroup.mutate({ name, description });
        }}
        loading={createGroup.isPending}
        error={
          createGroup.isError
            ? (german ? "Die Zielgruppe konnte nicht erstellt werden. Bitte versuche es erneut." : "Could not create the audience group. Please try again.")
            : undefined
        }
      />
      <SegmentSettingsPanel segment={settingsSegment} german={german} onClose={() => setSettingsSegment(null)} />
      <LifecycleSegmentCreateDialog
        open={createSegmentOpen}
        onClose={() => {
          if (!createSegment.isPending) {
            if (createSegmentOpen) trackNamedWebsiteEvent("lifecycle_segment_create_cancelled", { source: "users_segments" });
            setCreateSegmentOpen(false);
            setSegmentSdk(undefined);
          }
        }}
        selectedSdk={segmentSdk}
        onSdkSelect={setSegmentSdk}
        onCreate={(input) => {
          trackNamedWebsiteEvent("lifecycle_segment_create_submitted", { sdk: segmentSdk ?? "unknown" });
          createSegment.mutate(input);
        }}
        events={segmentEventsQuery.data?.events}
        eventsLoading={segmentEventsQuery.isPending || segmentEventsQuery.isFetching}
        loading={createSegment.isPending}
        error={
          segmentEventsQuery.isError
            ? (german ? `Die ${segmentSdk === "web" ? "Web-Push" : "Mobile-App"}-SDK-Ereignisse konnten nicht geladen werden.` : `Could not load ${segmentSdk === "web" ? "Web Push" : "Mobile App"} SDK events.`)
            : createSegment.isError
              ? ((createSegment.error as { message?: string })?.message ??
                (german ? "Das Lifecycle-Segment konnte nicht erstellt werden." : "Could not create the lifecycle segment."))
              : undefined
        }
      />
      <UserImportDialog
        open={importUsersOpen}
        onClose={() => setImportUsersOpen(false)}
      />
    </Stack>
  );
}

export function ChannelSection({ channel }: { channel: "email" | "push" }) {
  const email = channel === "email";
  if (email) return <EmailDataSection />;
  return <PushSection />;
}

function EmailDataSection() {
  const { active } = useActiveProject();
  const queryClient = useQueryClient();
  const project = projectContext(
    useSelector((state: RootState) => state.ui.selectedProject),
  );
  const [tab, setTab] = useState<"send" | "drafts" | "templates">("send");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const templatesQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["email", "templates", active?.id, page, appliedSearch],
    queryFn: () =>
      emailApi.templates.list(active!.id, {
        page,
        limit: 25,
        search: appliedSearch,
        category: "template",
      }),
    enabled: Boolean(active?.id),
  });
  const draftsQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["email", "campaigns", active?.id, "draft", page, appliedSearch],
    queryFn: () =>
      emailApi.campaigns.list(active!.id, {
        tab: "draft",
        page,
        limit: 25,
        search: appliedSearch,
      }),
    enabled: Boolean(active?.id),
  });
  const sentQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["email", "campaigns", active?.id, "sent", page, appliedSearch],
    queryFn: () =>
      emailApi.campaigns.list(active!.id, {
        tab: "sent",
        page,
        limit: 25,
        search: appliedSearch,
      }),
    enabled: Boolean(active?.id),
  });
  type EmailRow = {
    id: string;
    name: string;
    detail: string;
    meta: string;
    status: string;
  };
  const date = (value?: string) => value ? formatUserDateTime(value) : "—";
  const templateRows: EmailRow[] = (templatesQuery.data?.items ?? []).map(
    (item: EmailTemplate) => ({
      id: item.id,
      name: item.name,
      detail: item.subject || "No subject",
      meta: `${item.category === "template" ? "Reusable email" : (item.category ?? "Reusable email")} · Updated ${date(item.updatedAt)}`,
      status: "Reusable email",
    }),
  );
  const campaignRows: EmailRow[] = (
    (tab === "drafts" ? draftsQuery.data?.items : sentQuery.data?.items) ?? []
  ).map((item: EmailCampaign) => ({
    id: item.id,
    name: item.name,
    detail: item.template?.subject || "No subject",
    meta:
      tab === "drafts"
        ? `Draft · Updated ${date(item.updatedAt)}`
        : `${item.stats?.sent?.toLocaleString() ?? "—"} sent · ${item.stats?.openRate?.toFixed(1) ?? "—"}% open rate`,
    status: item.status
      ? item.status.charAt(0).toUpperCase() + item.status.slice(1)
      : "Sent",
  }));
  const activeQuery =
    tab === "templates"
      ? templatesQuery
      : tab === "drafts"
        ? draftsQuery
        : sentQuery;
  const rows: EmailRow[] = tab === "templates" ? templateRows : campaignRows;
  const campaignCounts = sentQuery.data?.tabCounts;
  const emailTabs = [
    {
      id: "send" as const,
      label: "Send",
      count: campaignCounts?.send ?? sentQuery.data?.total ?? 0,
      icon: SendRounded,
    },
    {
      id: "drafts" as const,
      label: "Drafts",
      count: campaignCounts?.drafts ?? draftsQuery.data?.total ?? 0,
      icon: EditRounded,
    },
    {
      id: "templates" as const,
      label: "Reusable Emails",
      count: templatesQuery.data?.total ?? 0,
      icon: GridViewRounded,
    },
  ];
  const columns: DataTableColumn<EmailRow>[] = [
    {
      key: "name",
      label: "Email",
      render: (row) => (
        <Stack direction="row" alignItems="center" gap={1.5}>
          <Box className="email-preview">
            <Box />
            <Box />
            <Box />
          </Box>
          <Box>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontSize="var(--fs-12)" fontWeight={500}>
                {row.name}
              </Typography>
              <Chip
                label={row.status}
                size="small"
                className={
                  row.status === "Sent" || row.status === "Delivered"
                    ? "active-chip"
                    : "neutral-chip"
                }
              />
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {row.detail}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
              {row.meta}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      key: "status",
      label: "Type",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.status}
        </Typography>
      ),
    },
    {
      key: "meta",
      label: "Updated",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.meta.split(" · ")[1] ?? row.meta}
        </Typography>
      ),
    },
    {
      key: "action",
      label: "",
      align: "right",
      render: () => (
        <Button size="small" variant="contained">
          {tab === "drafts"
            ? "Continue editing"
            : tab === "templates"
              ? "Edit"
              : "View"}
        </Button>
      ),
    },
  ];
  return (
    <Stack gap={2.5} className="email-workspace">
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
        gap={2}
      >
        <Box>
          <Typography variant="h3">Email workspace</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            Create, manage, and reuse email content for {project.name} campaigns
            and journeys.
          </Typography>
        </Box>
        <Stack direction="row" gap={1}>
          <Button variant="contained" startIcon={<AddRounded />}>
            Create email campaign
          </Button>
          <Button variant="outlined" startIcon={<GridViewRounded />}>
            Create reusable email
          </Button>
        </Stack>
      </Stack>
      <PremiumWorkspaceTabs
        value={tab}
        onChange={(value) => {
          trackNamedWebsiteEvent("push_workspace_view_changed", { view_name: value });
          setTab(value);
          setPage(1);
          void queryClient.invalidateQueries({
            queryKey: ["email"],
            refetchType: "active",
          });
        }}
        ariaLabel="Email views"
        options={emailTabs.map(({ id, ...option }) => ({
          value: id,
          ...option,
        }))}
      />
      <Card className="saas-card data-panel email-data-panel">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={2}
        >
          <Box>
            <Typography variant="h3">
              {tab === "templates"
                ? "Reusable Emails"
                : tab === "drafts"
                  ? "Draft emails"
                  : "Sent campaigns"}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {tab === "templates"
                ? "Reusable content blocks ready for your next campaign."
                : tab === "drafts"
                  ? "Continue editing saved email drafts."
                  : "Track the latest email campaigns and their performance."}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} className="data-toolbar email-toolbar">
            <SearchField
              value={search}
              onChange={setSearch}
              onSearch={(value) => {
                setAppliedSearch(value);
                setPage(1);
              }}
              placeholder={`Search ${tab === "templates" ? "reusable emails" : tab === "drafts" ? "drafts" : "campaigns"}`}
            />
            <Select
              size="small"
              defaultValue="recent"
              className="filter-select"
            >
              <MenuItem value="recent">Recently updated</MenuItem>
              <MenuItem value="name">Name</MenuItem>
            </Select>
          </Stack>
        </Stack>
        <ReusableDataTable
          columns={columns}
          rows={rows}
          totalCount={String(activeQuery.data?.total ?? 0)}
          noun={
            tab === "templates"
              ? "reusable emails"
              : tab === "drafts"
                ? "drafts"
                : "campaigns"
          }
          empty={listEmpty({
            icon: <MailOutlineRounded />,
            noun:
              tab === "templates"
                ? "reusable emails"
                : tab === "drafts"
                  ? "drafts"
                  : "sent campaigns",
            description:
              tab === "templates"
                ? "Reusable emails you save are kept here to reuse in campaigns and journeys."
                : tab === "drafts"
                  ? "Emails you start and save appear here until they are sent."
                  : "Campaigns appear here once they have been sent.",
            search: appliedSearch,
            onClear: () => {
              setSearch("");
              setAppliedSearch("");
              setPage(1);
            },
            error: activeQuery.isError && "Could not load emails",
            onRetry: () => activeQuery.refetch(),
          })}
          showMenu={false}
          loading={
            activeQuery.isPending ||
            activeQuery.isFetching ||
            search.trim() !== appliedSearch
          }
          page={page}
          serverPageSize={25}
          hasPreviousPage={page > 1}
          hasNextPage={rows.length === 25}
          onPreviousPage={() => setPage((current) => Math.max(1, current - 1))}
          onNextPage={() => setPage((current) => current + 1)}
        />
      </Card>
    </Stack>
  );
}

function EmailSection() {
  const [tab, setTab] = useState<"send" | "drafts" | "templates">("templates");
  const project = projectContext(
    useSelector((state: RootState) => state.ui.selectedProject),
  );
  const emailRows =
    tab === "templates"
      ? [
          {
            id: "welcome",
            name: "Welcome New Users",
            detail:
              "Introduce PixlLove, highlight profile setup, and invite users to start matching.",
            meta: "Onboarding · Updated today",
            status: "Reusable email",
          },
          {
            id: "premium",
            name: "Premium Offer",
            detail:
              "A clean offer layout with benefits, pricing nudge, and a strong upgrade action.",
            meta: "Promotion · Updated yesterday",
            status: "Reusable email",
          },
          {
            id: "reengagement",
            name: "Re-engagement",
            detail:
              "Bring inactive subscribers back with warm copy and personalized reminders.",
            meta: "Winback · Updated 2 days ago",
            status: "Reusable email",
          },
          {
            id: "product-update",
            name: "Product Update",
            detail:
              "Share new features, product improvements, and important announcements.",
            meta: "Product · Updated 4 days ago",
            status: "Reusable email",
          },
        ]
      : tab === "drafts"
        ? [
            {
              id: "draft-1",
              name: "Welcome back",
              detail: "Continue editing your onboarding email draft.",
              meta: "Draft · Edited 2 hrs ago",
              status: "Draft",
            },
            {
              id: "draft-2",
              name: "Spring promotion",
              detail: "Draft campaign for the next seasonal promotion.",
              meta: "Draft · Edited yesterday",
              status: "Draft",
            },
          ]
        : [
            {
              id: "campaign-1",
              name: "Back in Action",
              detail: "Re-engagement campaign sent to at-risk users.",
              meta: "125.4K delivered · 42.8% open rate",
              status: "Delivered",
            },
            {
              id: "campaign-2",
              name: "Welcome Series",
              detail: "Onboarding email sequence for new users.",
              meta: "18.4K delivered · 38.2% open rate",
              status: "Delivered",
            },
          ];
  const emailColumns: DataTableColumn<(typeof emailRows)[number]>[] = [
    {
      key: "name",
      label: "Email",
      render: (row) => (
        <Stack direction="row" alignItems="center" gap={1.5}>
          <Box className="email-preview">
            <Box />
            <Box />
            <Box />
          </Box>
          <Box>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontSize="var(--fs-12)" fontWeight={500}>
                {row.name}
              </Typography>
              <Chip
                label={row.status}
                size="small"
                className={
                  row.status === "Delivered" ? "active-chip" : "neutral-chip"
                }
              />
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {row.detail}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
              {row.meta}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      key: "status",
      label: "Type",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.status}
        </Typography>
      ),
    },
    {
      key: "meta",
      label: "Updated",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.meta.split(" · ")[1] ?? row.meta}
        </Typography>
      ),
    },
    {
      key: "action",
      label: "",
      align: "right",
      render: (row) => (
        <Button size="small" variant="contained">
          {tab === "drafts"
            ? "Continue editing"
            : tab === "templates"
              ? "Edit"
              : "View"}
        </Button>
      ),
    },
  ];
  const emailTabs = [
    { id: "send" as const, label: "Send", count: "1", icon: SendRounded },
    { id: "drafts" as const, label: "Drafts", count: "2", icon: EditRounded },
    {
      id: "templates" as const,
      label: "Reusable Emails",
      count: "4",
      icon: GridViewRounded,
    },
  ];
  return (
    <Stack gap={2.5} className="email-workspace">
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
        gap={2}
      >
        <Box>
          <Typography variant="h3">Email workspace</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            Create, manage, and reuse email content for {project.name} campaigns
            and journeys.
          </Typography>
        </Box>
        <Stack direction="row" gap={1}>
          <Button variant="contained" startIcon={<AddRounded />}>
            Create email campaign
          </Button>
          <Button variant="outlined" startIcon={<GridViewRounded />}>
            Create reusable email
          </Button>
        </Stack>
      </Stack>
      <PremiumWorkspaceTabs
        value={tab}
        onChange={setTab}
        ariaLabel="Email views"
        options={emailTabs.map(({ id, ...option }) => ({
          value: id,
          ...option,
        }))}
      />
      <Card className="saas-card data-panel email-data-panel">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={2}
        >
          <Box>
            <Typography variant="h3">
              {tab === "templates"
                ? "Reusable Emails"
                : tab === "drafts"
                  ? "Draft emails"
                  : "Sent campaigns"}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {tab === "templates"
                ? "Reusable content blocks ready for your next campaign."
                : tab === "drafts"
                  ? "Continue editing saved email drafts."
                  : "Track the latest email campaigns and their performance."}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} className="data-toolbar email-toolbar">
            <SearchField
              placeholder={`Search ${tab === "templates" ? "reusable emails" : tab === "drafts" ? "drafts" : "campaigns"}`}
            />
            <Select
              size="small"
              defaultValue="recent"
              className="filter-select"
            >
              <MenuItem value="recent">Recently updated</MenuItem>
              <MenuItem value="name">Name</MenuItem>
            </Select>
          </Stack>
        </Stack>
        <ReusableDataTable
          columns={emailColumns}
          rows={emailRows}
          totalCount={String(emailRows.length)}
          noun={
            tab === "templates"
              ? "reusable emails"
              : tab === "drafts"
                ? "drafts"
                : "campaigns"
          }
          showMenu={false}
        />
      </Card>
    </Stack>
  );
}

function PushSection() {
  const { language } = useTranslation();
  const german = language === "de";
  const pt = (value: string) => pushText(value, german);
  const router = useRouter();
  const { active } = useActiveProject();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const highlightedId = searchParams.get("highlight");
  const requestedTab = searchParams.get("tab");
  const [tab, setTab] = useState<"send" | "drafts" | "templates">(
    requestedTab === "send" ||
      requestedTab === "drafts" ||
      requestedTab === "templates"
      ? requestedTab
      : "templates",
  );
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [composer, setComposer] = useState<"campaign" | "template" | null>(
    null,
  );
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    severity: "success" | "error";
  } | null>(null);
  const [appliedSearch, setAppliedSearch] = useState("");
  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(
      () => window.history.replaceState(null, "", `/dashboard/push?tab=${tab}`),
      4600,
    );
    return () => window.clearTimeout(timer);
  }, [highlightedId, tab]);
  const templatesQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["push", "templates", active?.id, page, appliedSearch],
    queryFn: () =>
      pushApi.templates.list(active!.id, {
        page,
        limit: 25,
        search: appliedSearch,
        category: "template",
      }),
    enabled: Boolean(active?.id),
  });
  const draftsQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["push", "campaigns", active?.id, "draft", page, appliedSearch],
    queryFn: () =>
      pushApi.campaigns.list(active!.id, {
        tab: "draft",
        page,
        limit: 25,
        search: appliedSearch,
      }),
    enabled: Boolean(active?.id),
  });
  const sentQuery = useQuery({
    // Next page, search or filter: keep the current rows (dimmed) until the new ones arrive.
    placeholderData: sameProject(active?.id),
    queryKey: ["push", "campaigns", active?.id, "sent", page, appliedSearch],
    queryFn: () =>
      pushApi.campaigns.list(active!.id, {
        tab: "sent",
        page,
        limit: 25,
        search: appliedSearch,
      }),
    enabled: Boolean(active?.id),
  });
  const actionMutation = useMutation({
    mutationFn: async ({
      kind,
      id,
    }: {
      kind: "duplicate" | "remove";
      id: string;
    }) => {
      if (!active?.id) throw new Error(pt("Select a project first."));
      if (kind === "duplicate")
        return pushApi.templates.duplicate(active.id, id);
      if (tab === "send") return pushApi.campaigns.cancel(active.id, id);
      return tab === "templates"
        ? pushApi.templates.delete(active.id, id)
        : pushApi.campaigns.delete(active.id, id);
    },
    onSuccess: (_result, variables) => {
      trackNamedWebsiteEvent(variables.kind === "duplicate" ? "push_item_duplicate_succeeded" : "push_item_remove_succeeded", { item_id: variables.id, view_name: tab });
      setDeleteTarget(null);
      setToast({
        message:
          variables.kind === "remove"
            ? pt("Deleted successfully.")
            : pt("Duplicated successfully."),
        severity: "success",
      });
      queryClient.invalidateQueries({ queryKey: ["push"] });
      if (active?.id) {
        queryClient.invalidateQueries({ queryKey: ["projects", active.id, "journey-push-templates"] });
        queryClient.invalidateQueries({ queryKey: ["projects", active.id, "journey-push-template-details"] });
      }
    },
    onError: (cause: Error, variables) => {
      trackNamedWebsiteEvent(variables.kind === "duplicate" ? "push_item_duplicate_failed" : "push_item_remove_failed", { item_id: variables.id, view_name: tab, error_category: analyticsErrorCategory(cause) });
      return setToast({
        message: pt(cause.message || "Could not delete this item."),
        severity: "error",
      });
    },
  });
  const openNewComposer = (next: "campaign" | "template") => {
    trackNamedWebsiteEvent("push_composer_opened", { mode: next, source: "push_workspace" });
    setEditingTemplateId(null);
    setEditingDraftId(null);
    setComposer(next);
  };
  const openTemplate = (templateId: string) => {
    trackNamedWebsiteEvent("push_editor_opened", { item_id: templateId, mode: "template" });
    setEditingTemplateId(templateId);
    setEditingDraftId(null);
    setComposer("template");
  };
  const openDraft = (draftId: string) => {
    trackNamedWebsiteEvent("push_editor_opened", { item_id: draftId, mode: "campaign" });
    setEditingTemplateId(null);
    setEditingDraftId(draftId);
    setComposer("campaign");
  };
  const closeComposer = () => {
    trackNamedWebsiteEvent("push_composer_closed", { mode: composer ?? "unknown" });
    setEditingTemplateId(null);
    setEditingDraftId(null);
    setComposer(null);
  };
  const changePushPage = (direction: "next" | "previous") => {
    setPage((current) => {
      const next = direction === "next" ? current + 1 : Math.max(1, current - 1);
      if (next !== current) {
        trackNamedWebsiteEvent("push_workspace_page_changed", {
          view_name: tab,
          direction,
          page_number: next,
        });
      }
      return next;
    });
  };
  if (composer)
    return (
      <PushComposer
        mode={composer}
        templateId={editingTemplateId}
        draftId={editingDraftId}
        onBack={closeComposer}
        onSaved={(target) => {
          closeComposer();
          setTab(target === "send" ? "send" : target);
          setPage(1);
        }}
      />
    );
  type PushRow = {
    id: string;
    name: string;
    title: string;
    message: string;
    category: string;
    created: string;
    status: string;
    target: string;
    sends: string;
    clicks: string;
  };
  const formatDate = (value?: string) => value ? formatUserDateTime(value) : "—";
  const templateRows: PushRow[] = (templatesQuery.data?.items ?? []).map(
    (item: PushTemplate) => ({
      id: item.id,
      name: item.name,
      title: item.title,
      message: item.body,
      category:
        item.category === "push_notification"
          ? pt("Push notification")
          : pt("Reusable notification"),
      created: formatDate(item.updatedAt),
      status: item.status === "active" ? pt("Active") : pt(item.status ?? "Active"),
      target: pt("Reusable notification"),
      sends: item.sends === undefined ? "—" : item.sends.toLocaleString(),
      clicks: item.opens === undefined ? "—" : item.opens.toLocaleString(),
    }),
  );
  const campaignRows: PushRow[] = (
    (tab === "drafts" ? draftsQuery.data?.items : sentQuery.data?.items) ?? []
  ).map((item: PushCampaign) => {
    const audienceLabel = item.audience?.allUsers
      ? pt("All eligible users")
      : item.audience?.audienceGroupIds?.length
        ? pt("Audience group")
        : item.audience?.lifecycleSegmentIds?.length
          ? pt("Lifecycle segment")
          : pt("Selected users");
    const channels = effectivePushCampaignChannels(item);
    const deliveryLabel = channels === null
      ? pt("All push channels")
      : channels.map((channel: PushDeliveryChannel) => pt(channel === "web" ? "Web Notification" : "Mobile Push")).join(" + ");
    return {
      id: item.id,
      name: item.name,
      title: item.template?.title ?? "—",
      message: item.template?.body ?? "—",
      category: item.category === "template" ? pt("Reusable notification") : pt("Push notification"),
      created: formatDate(item.updatedAt),
      status: pt(item.status.charAt(0).toUpperCase() + item.status.slice(1)),
      target: `${audienceLabel} · ${deliveryLabel}`,
      sends:
        item.stats?.sent === undefined ? "—" : item.stats.sent.toLocaleString(),
      clicks:
        item.stats?.opened === undefined
          ? "—"
          : `${item.stats.opened.toLocaleString()} · ${item.stats.openRate.toFixed(1)}%`,
    };
  });
  const activeQuery =
    tab === "templates"
      ? templatesQuery
      : tab === "drafts"
        ? draftsQuery
        : sentQuery;
  const pushRows: PushRow[] = tab === "templates" ? templateRows : campaignRows;
  const pushColumns: DataTableColumn<PushRow>[] = [
    {
      key: "name",
      label: pt("Notification name"),
      render: (row) => (
        <Box>
          <Typography
            component="button"
            type="button"
            fontSize="var(--fs-12)"
            fontWeight={500}
            onClick={(event) => {
              event.stopPropagation();
              if (tab === "templates") openTemplate(row.id);
              else if (tab === "drafts") openDraft(row.id);
              else {
                trackNamedWebsiteEvent("push_sent_item_opened", { view_name: tab });
                router.push(`/dashboard/push?tab=${tab}&highlight=${row.id}`);
              }
            }}
            aria-label={
              tab === "templates" ? `${pt("Edit")} ${row.name}` : `${pt("Open")} ${row.name}`
            }
            sx={{
              display: "block",
              p: 0,
              border: 0,
              background: "transparent",
              color: "inherit",
              font: "inherit",
              textAlign: "left",
              cursor: "pointer",
              "&:hover": { color: "#4775de", textDecoration: "underline" },
            }}
          >
            {row.name}
          </Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {row.category}
          </Typography>
        </Box>
      ),
    },
    {
      key: "title",
      label: pt("Title"),
      render: (row) => <Typography fontSize="var(--fs-12)">{row.title}</Typography>,
    },
    {
      key: "message",
      label: pt("Message"),
      render: (row) => <Typography fontSize="var(--fs-12)">{row.message}</Typography>,
    },
    {
      key: "category",
      label: pt("Category"),
      render: (row) => (
        <Chip label={row.category} size="small" className="neutral-chip" />
      ),
    },
    {
      key: "created",
      label: pt("Created / updated"),
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.created}
        </Typography>
      ),
    },
    {
      key: "status",
      label: pt("Status"),
      render: (row) => (
        <Chip
          label={row.status}
          size="small"
          className={
            row.status === pt("Sent")
              ? "active-chip"
              : row.status === pt("Draft")
                ? "warning-chip"
                : "neutral-chip"
          }
        />
      ),
    },
    {
      key: "target",
      label: pt("Target"),
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.target}
        </Typography>
      ),
    },
    {
      key: "sends",
      label: pt("Sends"),
      align: "right",
      render: (row) => (
        <Typography
          color={row.sends === "—" ? "text.secondary" : "#168c5b"}
          fontSize="var(--fs-12)"
          fontWeight={500}
        >
          {row.sends}
        </Typography>
      ),
    },
    {
      key: "clicks",
      label: pt("Opens"),
      align: "right",
      render: (row) => (
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {row.clicks}
        </Typography>
      ),
    },
    {
      key: "actions",
      label: "",
      align: "right",
      render: (row) => (
        <Stack
          direction="row"
          justifyContent="flex-end"
          className="table-row-actions"
          onClick={(event) => event.stopPropagation()}
        >
          {(tab === "templates" || tab === "drafts") && (
            <IconButton
              size="small"
              className="edit-action"
              aria-label={`${pt("Edit")} ${row.name}`}
              onClick={() => tab === "templates" ? openTemplate(row.id) : openDraft(row.id)}
              disabled={actionMutation.isPending}
            >
              <EditRounded fontSize="small" />
            </IconButton>
          )}
          {tab === "templates" && (
            <IconButton
              size="small"
              className="duplicate-action"
              aria-label={`${pt("Duplicate")} ${row.name}`}
              onClick={() => { trackNamedWebsiteEvent("push_item_duplicate_started", { item_id: row.id, view_name: tab }); actionMutation.mutate({ kind: "duplicate", id: row.id }); }}
              disabled={actionMutation.isPending}
            >
              <ContentCopyRounded fontSize="small" />
            </IconButton>
          )}
          <IconButton
            size="small"
            className="delete-action"
            aria-label={
              tab === "send" ? `${pt("Cancel")} ${row.name}` : `${pt("Delete")} ${row.name}`
            }
            onClick={() => { trackNamedWebsiteEvent("push_item_remove_started", { item_id: row.id, view_name: tab }); setDeleteTarget({ id: row.id, name: row.name }); }}
            disabled={actionMutation.isPending}
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconButton>
        </Stack>
      ),
    },
  ];
  const pushTabs = [
    {
      id: "send" as const,
      label: pt("Send"),
      count: String(
        sentQuery.data?.tabCounts?.send ?? sentQuery.data?.total ?? 0,
      ),
      icon: SendRounded,
    },
    {
      id: "drafts" as const,
      label: pt("Drafts"),
      count: String(
        draftsQuery.data?.tabCounts?.drafts ?? draftsQuery.data?.total ?? 0,
      ),
      icon: EditRounded,
    },
    {
      id: "templates" as const,
      label: pt("Reusable Notifications"),
      count: String(
        templatesQuery.data?.tabCounts?.templates ??
          templatesQuery.data?.total ??
          0,
      ),
      icon: GridViewRounded,
    },
  ];
  return (
    <Stack gap={2.5} className="email-workspace push-workspace">
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="flex-end"
        alignItems={{ md: "center" }}
        gap={2}
      >
        <Stack direction="row" gap={1}>
          <Button
            variant="contained"
            startIcon={<SendRounded />}
            onClick={() => {
              trackNamedWebsiteEvent("push_campaign_create_clicked");
              openNewComposer("campaign");
            }}
          >
            {pt("Create push campaign")}
          </Button>
          <Button
            variant="outlined"
            startIcon={<GridViewRounded />}
            onClick={() => {
              trackNamedWebsiteEvent("push_reusable_create_clicked");
              openNewComposer("template");
            }}
          >
            {pt("Create reusable notification")}
          </Button>
        </Stack>
      </Stack>
      <PremiumWorkspaceTabs
        value={tab}
        onChange={(value) => {
          trackNamedWebsiteEvent("push_workspace_view_changed", { view_name: value });
          setTab(value);
          setPage(1);
          void queryClient.invalidateQueries({
            queryKey: ["push"],
            refetchType: "active",
          });
        }}
        ariaLabel={pt("Push notification views")}
        className="premium-workspace-tabs-spaced"
        options={pushTabs.map(({ id, ...option }) => ({
          value: id,
          ...option,
        }))}
      />
      <Card className="saas-card data-panel email-data-panel">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={2}
        >
          <Box>
            <Typography variant="h3">
              {tab === "templates"
                ? pt("Reusable Notifications")
                : tab === "drafts"
                  ? pt("Draft notifications")
                  : pt("Sent notifications")}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {tab === "templates"
                ? pt("Reusable push content ready for your next campaign.")
                : tab === "drafts"
                  ? pt("Continue editing saved push notification drafts.")
                  : pt("Track delivery and click performance for sent notifications.")}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} className="data-toolbar email-toolbar">
            <SearchField
              value={search}
              onChange={setSearch}
              onSearch={(value) => {
                trackNamedWebsiteEvent("push_workspace_search_submitted", {
                  view_name: tab,
                  has_query: Boolean(value.trim()),
                  query_length: value.trim().length,
                });
                setAppliedSearch(value);
                setPage(1);
              }}
              placeholder={pt("Search by name, title or message")}
            />
            <Select
              size="small"
              defaultValue="recent"
              className="filter-select"
              onChange={(event) => trackNamedWebsiteEvent("push_workspace_sort_changed", {
                view_name: tab,
                sort_by: event.target.value,
              })}
            >
              <MenuItem value="recent">{pt("Recently updated")}</MenuItem>
              <MenuItem value="name">{pt("Name")}</MenuItem>
            </Select>
          </Stack>
        </Stack>
        {activeQuery.isError && (
          <Typography color="warning.main" fontSize="var(--fs-12)">
            {pt("The push API is unavailable. Refresh after the backend is reachable.")}
          </Typography>
        )}
        <ReusableDataTable
          columns={pushColumns}
          rows={pushRows}
          totalCount={
            activeQuery.data?.total ??
            (activeQuery.isError || !active ? pushRows.length : 0)
          }
          noun={
            tab === "templates"
          ? german ? "wiederverwendbare Benachrichtigungen" : "reusable notifications"
              : tab === "drafts"
                ? german ? "Entwürfe" : "drafts"
                : german ? "Kampagnen" : "campaigns"
          }
          empty={listEmpty({
            icon: <NotificationsNoneRounded />,
            noun:
              tab === "templates"
              ? german ? "wiederverwendbare Benachrichtigungen" : "reusable notifications"
                : tab === "drafts"
                  ? german ? "Entwürfe" : "drafts"
                  : german ? "gesendete Benachrichtigungen" : "sent notifications",
            description:
              tab === "templates"
                ? german ? "Hier werden gespeicherte wiederverwendbare Benachrichtigungen für Kampagnen und Journeys aufbewahrt." : "Reusable notifications you save are kept here to reuse in campaigns and journeys."
                : tab === "drafts"
                  ? german ? "Hier erscheinen Benachrichtigungen, die du beginnst und speicherst, bis sie gesendet werden." : "Notifications you start and save appear here until they are sent."
                  : german ? "Benachrichtigungen erscheinen hier, sobald sie gesendet wurden." : "Notifications appear here once they have been sent.",
            search: appliedSearch,
            onClear: () => {
              trackNamedWebsiteEvent("push_empty_search_cleared", { view_name: tab });
              setSearch("");
              setAppliedSearch("");
              setPage(1);
            },
            error: activeQuery.isError && pt("Could not load push notifications"),
            onRetry: () => {
              trackNamedWebsiteEvent("push_workspace_retry_clicked", { view_name: tab });
              return activeQuery.refetch();
            },
          })}
          showMenu={false}
          highlightedRowId={highlightedId}
          loading={
            activeQuery.isPending ||
            activeQuery.isFetching ||
            search.trim() !== appliedSearch
          }
          hasPreviousPage={page > 1}
          hasNextPage={Boolean(
            activeQuery.data &&
            page * activeQuery.data.limit < activeQuery.data.total,
          )}
          onPreviousPage={() => changePushPage("previous")}
          onNextPage={() => changePushPage("next")}
          page={page}
          serverPageSize={25}
          onRowClick={
            tab === "templates"
              ? (row) => openTemplate(row.id)
              : tab === "drafts"
                ? (row) => openDraft(row.id)
                : undefined
          }
        />
      </Card>
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => { if (deleteTarget) trackNamedWebsiteEvent("push_item_remove_cancelled", { item_id: deleteTarget.id, view_name: tab }); setDeleteTarget(null); }}
        loading={actionMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            trackNamedWebsiteEvent("push_item_remove_submitted", { item_id: deleteTarget.id, view_name: tab });
            actionMutation.mutate({ kind: "remove", id: deleteTarget.id });
          }
        }}
        title={german ? `„${deleteTarget?.name ?? "Element"}“ löschen?` : `Delete "${deleteTarget?.name ?? "item"}"?`}
        description={tab === "templates"
          ? german ? "Diese wiederverwendbare Benachrichtigung wird in deinem Workspace ausgeblendet. Bestehende Journeys und Sendungen behalten ihren Inhalt, und Plattformadministratoren behalten die Details." : "This reusable notification will be hidden from your workspace. Existing journeys and sends keep their content, and platform admins retain its details."
          : german ? "Dieses Element wird aus deinem Workspace gelöscht." : "This item will be deleted from your workspace."}
      />
      <Toast
        message={toast?.message ?? null}
        severity={toast?.severity}
        onClose={() => setToast(null)}
      />
    </Stack>
  );
}

export function JourneysSection() {
  return <JourneyWorkspace />;
}

export function IntegrationsSection() {
  const { active } = useActiveProject();
  const projectName = active?.name ?? "this project";
  return (
    <Stack gap={2.5}>
      <Box>
        <Typography variant="h3">Integrations</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          Connect the services {projectName} needs to send, receive and measure
          communication.
        </Typography>
      </Box>
      <Grid container spacing={2}>
        {[
          [
            "Firebase / FCM",
            "Push delivery and device tokens",
            "Connected",
            "Firebase credentials are encrypted and valid.",
            "Connected",
          ],
          [
            "Email sending domain",
            "Production email sender identity",
            "Verified",
            "pixltrace.com · DNS records verified",
            "Verified",
          ],
          [
            "React Native / Expo SDK",
            "Event ingestion and user identity",
            "Receiving events",
            "SDK v1.0.4 · Last event 2 min ago",
            "Connected",
          ],
        ].map(([name, desc, status, detail, button]) => (
          <Grid item xs={12} md={4} key={name}>
            <Card className="integration-card">
              <Box className="integration-icon">
                <StorageRounded />
              </Box>
              <Typography fontWeight={600} sx={{ mt: 2 }}>
                {name}
              </Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
                {desc}
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Stack direction="row" gap={1} alignItems="center">
                <CheckCircleRounded sx={{ color: "#15965e", fontSize: 18 }} />
                <Typography fontSize="var(--fs-12)" fontWeight={500} color="#15965e">
                  {status}
                </Typography>
              </Stack>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.7 }}>
                {detail}
              </Typography>
              <Button variant="outlined" fullWidth sx={{ mt: 2 }}>
                Manage
              </Button>
            </Card>
          </Grid>
        ))}
      </Grid>
      <Card className="saas-card">
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Box>
            <Typography variant="h3">SDK / ingestion keys</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              Rotate public keys safely without breaking older app versions.
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<AddRounded />}>
            Create key
          </Button>
        </Stack>
        <Table size="small" sx={{ mt: 1 }}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Environment</TableCell>
              <TableCell>Created</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {[
              ["Production mobile", "Production", "Jun 12, 2025", "Active"],
              ["Staging testing", "Staging", "May 28, 2025", "Active"],
            ].map((row) => (
              <TableRow key={row[0]}>
                {row.map((x, i) => (
                  <TableCell
                    key={x}
                    sx={{ fontSize: "var(--fs-12)", fontWeight: i === 0 ? 500 : 400 }}
                  >
                    {i === 3 ? (
                      <Chip label={x} size="small" className="active-chip" />
                    ) : (
                      x
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </Stack>
  );
}

/** Team & Access: real members and invitations of the active Project. */
export function TeamSection() {
  return <TeamAccessPanel />;
}

export function SettingsSection() {
  const { active } = useActiveProject();
  const projectName = active?.name ?? "this project";
  return (
    <Stack gap={2.5}>
      <Box>
        <Typography variant="h3">Project settings</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          Settings apply only to the active Project.
        </Typography>
      </Box>
      {[
        ["Project details", projectName, "Project name, ID and environment"],
        [
          "Data & privacy",
          "Consent and retention controls",
          "Manage data minimization and deletion workflows",
        ],
        [
          "Danger zone",
          `Deactivate ${projectName}`,
          "14-day recovery window · does not cancel billing",
        ],
      ].map(([title, value, desc], i) => (
        <Card className="settings-row" key={title}>
          <Box className="settings-icon">
            <SettingsRounded />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={600}>{title}</Typography>
            <Typography fontSize="var(--fs-13)" sx={{ mt: 0.4 }}>
              {value}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
              {desc}
            </Typography>
          </Box>
          <Button
            variant={i === 2 ? "outlined" : "text"}
            color={i === 2 ? "error" : "primary"}
          >
            {i === 2 ? "Deactivate" : "Manage"}
          </Button>
        </Card>
      ))}
    </Stack>
  );
}
