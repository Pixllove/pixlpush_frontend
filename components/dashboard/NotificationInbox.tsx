'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  InputAdornment,
  InputLabel,
  List,
  ListItemButton,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AccountCircleRounded,
  CampaignRounded,
  CheckCircleOutlineRounded,
  CheckRounded,
  CloseRounded,
  CreditCardRounded,
  FolderRounded,
  GroupsRounded,
  HubRounded,
  MarkEmailUnreadRounded,
  NotificationsNoneRounded,
  RefreshRounded,
  SearchRounded,
  SecurityRounded,
} from '@mui/icons-material';
import { alpha } from '@mui/material/styles';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import {
  useDismissNotification,
  useInfiniteNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/hooks/notifications/use-notifications';
import type { AccountNotification, NotificationCategory, NotificationRecipient } from '@/types/notifications';
import { formatUserDateTime } from '@/lib/timezone';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { PixlPush, type NormalizedPushPayload } from '@pixlpush/web';

const categoryLabels: Record<NotificationCategory, string> = {
  account: 'Account',
  security: 'Security',
  project: 'Project',
  onboarding: 'Onboarding',
  team: 'Team',
  billing: 'Billing',
  messaging: 'Messaging',
  integration: 'Integration',
  announcement: 'Announcement',
};

const categoryOptions = Object.entries(categoryLabels) as [NotificationCategory, string][];

const categoryStyles: Record<NotificationCategory, { color: string; background: string; Icon: typeof NotificationsNoneRounded }> = {
  account: { color: '#5b34b7', background: '#efe9fb', Icon: AccountCircleRounded },
  security: { color: '#b33b37', background: '#fbeceb', Icon: SecurityRounded },
  project: { color: '#2772a2', background: '#e8f3fa', Icon: FolderRounded },
  onboarding: { color: '#b16a10', background: '#fff3dd', Icon: CheckCircleOutlineRounded },
  team: { color: '#2d8b65', background: '#e7f6ef', Icon: GroupsRounded },
  billing: { color: '#8b4a9c', background: '#f6eafa', Icon: CreditCardRounded },
  messaging: { color: '#bd5a28', background: '#fff0e7', Icon: CampaignRounded },
  integration: { color: '#3866a6', background: '#eaf0fb', Icon: HubRounded },
  announcement: { color: '#aa3f63', background: '#fceaf0', Icon: MarkEmailUnreadRounded },
};

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absolute = Math.abs(seconds);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  const unit = units.find(([, size]) => absolute >= size);
  if (!unit) return 'Just now';
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(seconds / unit[1]), unit[0]);
}

function payloadString(notification: AccountNotification, key: string): string | null {
  const value = notification.payload?.[key];
  return typeof value === 'string' && value ? value : null;
}

/** The Project a notification belongs to, so a click can switch to it before opening the page. */
export function notificationProjectId(notification: AccountNotification): string | null {
  return notification.projectId ?? payloadString(notification, 'projectId');
}

/**
 * Where a click takes the user. Notifications carry ids, not links (except broadcasts that set
 * an explicit href), so each type maps to the page where the user acts on it. null = nothing to
 * open; the click only marks it read.
 */
export function notificationHref(notification: AccountNotification): string | null {
  for (const key of ['href', 'link', 'url']) {
    const value = payloadString(notification, key);
    if (value?.startsWith('/') && !value.startsWith('//')) return value;
  }
  const entityId = payloadString(notification, 'entityId');
  const entityType = payloadString(notification, 'entityType');
  switch (notification.type) {
    case 'project_created':
      return notification.payload?.isFirstProject === true ? '/dashboard/settings/sdk-keys' : '/dashboard';
    case 'account_created':
      return notification.payload?.invited === true ? '/dashboard' : '/dashboard/onboarding';
    case 'project_role_changed':
      return '/dashboard/team';
    case 'billing_grace_ending':
    case 'billing_access_locked':
      return '/dashboard/billing?tab=methods';
    case 'project_suspended':
    case 'project_reactivated':
    case 'account_unblocked':
      return '/dashboard';
    case 'admin_journey_paused':
    case 'admin_journey_resumed':
      return entityId ? `/dashboard/journeys/builder?id=${encodeURIComponent(entityId)}` : '/dashboard/journeys';
    case 'admin_campaign_stopped': {
      const channel = entityType?.startsWith('email') ? 'email' : 'push';
      return entityId ? `/dashboard/${channel}?highlight=${encodeURIComponent(entityId)}` : `/dashboard/${channel}`;
    }
    default:
      // project_access_removed, invitation_received (accepted from the email), account_blocked.
      return null;
  }
}

/** A PixlPush push kept in the inbox: opening it counts as a click on the push and follows its link. */
export function webPushOf(notification: AccountNotification): NormalizedPushPayload | null {
  const notificationJobId = payloadString(notification, 'notificationJobId');
  if (notification.type !== 'web_push' || !notificationJobId) return null;
  return { notificationJobId, deepLink: payloadString(notification, 'deepLink') ?? undefined, title: notification.title, body: notification.body };
}

function supportChatTicketId(notification: AccountNotification): string | null {
  if (notification.type !== 'support_reply' && notification.payload?.openSupportChat !== true) return null;
  const ticketId = notification.payload?.ticketId;
  return typeof ticketId === 'string' && ticketId ? ticketId : null;
}

function NotificationRow({
  item,
  compact,
  onNavigate,
  activeProjectId,
  selectProject,
}: {
  item: NotificationRecipient;
  compact: boolean;
  onNavigate?: () => void;
  activeProjectId?: string;
  selectProject: (projectId: string) => Promise<void>;
}) {
  const router = useRouter();
  const read = useMarkNotificationRead();
  const dismiss = useDismissNotification();
  const notification = item.notification;
  const style = notification.type === 'account_unblocked'
    ? { color: '#15803d', background: '#e8f5ec', Icon: CheckCircleOutlineRounded }
    : categoryStyles[notification.category];
  const Icon = style.Icon;
  const href = notificationHref(notification);
  const isUnread = !item.readAt;

  const open = async () => {
    trackNamedWebsiteEvent('notification_opened', { category: notification.category, notification_type: notification.type, has_destination: Boolean(href), compact });
    if (isUnread) read.mutate(notification.id);
    const push = webPushOf(notification);
    if (push) {
      void PixlPush.openNotification(push);
      onNavigate?.();
      return;
    }
    const supportTicketId = supportChatTicketId(notification);
    if (supportTicketId) {
      window.dispatchEvent(new CustomEvent('pixlpush:open-support-chat', { detail: { ticketId: supportTicketId } }));
      onNavigate?.();
      return;
    }
    if (!href) return;
    // Open the page in the notification's Project, not whichever one is active.
    const projectId = notificationProjectId(notification);
    if (projectId && projectId !== activeProjectId) await selectProject(projectId);
    router.push(href);
    onNavigate?.();
  };

  return (
    <Box className="notification-row-shell" sx={{ position: 'relative', '&:hover .notification-dismiss': { opacity: 1 } }}>
      <ListItemButton
        className="notification-row"
        onClick={() => void open()}
        sx={{
          px: compact ? 1.5 : 2,
          py: compact ? 1.4 : 1.7,
          pr: 5.5,
          mb: .75,
          alignItems: 'flex-start',
          borderRadius: 2,
          border: '1px solid',
          borderColor: isUnread ? alpha(style.color, .17) : 'transparent',
          borderLeft: `3px solid ${isUnread ? style.color : '#d9dee6'}`,
          bgcolor: isUnread ? alpha(style.color, .035) : '#fff',
          '&:hover': { bgcolor: isUnread ? alpha(style.color, .08) : '#f8f7fa', transform: 'translateX(2px)' },
          transition: 'background-color .18s ease, transform .18s ease, border-color .18s ease',
        }}
      >
        <Box sx={{ width: compact ? 34 : 38, height: compact ? 34 : 38, borderRadius: 2, display: 'grid', placeItems: 'center', flexShrink: 0, mr: 1.4, color: isUnread ? style.color : '#8f97a4', bgcolor: isUnread ? style.background : '#eef0f3' }}>
          <Icon sx={{ fontSize: compact ? 18 : 20 }} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}>
            <Typography fontSize="var(--fs-13)" fontWeight={isUnread ? 700 : 600} color={isUnread ? 'text.primary' : 'text.secondary'} sx={{ lineHeight: 1.35 }}>
              {notification.title}
            </Typography>
            <Tooltip title={formatUserDateTime(notification.createdAt)}>
              <Typography component="time" dateTime={notification.createdAt} fontSize="var(--fs-11)" color="text.disabled" whiteSpace="nowrap" sx={{ pt: .15 }}>
                {relativeTime(notification.createdAt)}
              </Typography>
            </Tooltip>
          </Stack>
          <Typography fontSize="var(--fs-12)" color={isUnread ? 'text.secondary' : 'text.disabled'} sx={{ mt: .55, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: compact ? 2 : 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {notification.body}
          </Typography>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={.7} sx={{ mt: 1 }}>
            <Chip size="small" label={categoryLabels[notification.category]} sx={{ color: style.color, bgcolor: style.background, fontWeight: 600 }} />
            {notification.project && <Chip size="small" variant="outlined" label={notification.project.name} sx={{ maxWidth: compact ? 150 : 220, '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }} />}
            {notification.priority === 'critical' && <Chip size="small" label="Important" sx={{ color: '#b33b37', bgcolor: '#fbeceb', fontWeight: 600 }} />}
            {isUnread && <Box aria-label="Unread" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: style.color, ml: .25 }} />}
          </Stack>
        </Box>
        {!isUnread && <CheckRounded sx={{ position: 'absolute', right: 13, bottom: 14, fontSize: 17, color: '#aeb4be' }} />}
      </ListItemButton>
      <Tooltip title="Dismiss notification">
        <IconButton
          className="notification-dismiss"
          size="small"
          aria-label={`Dismiss ${notification.title}`}
          disabled={dismiss.isPending}
          onClick={(event) => {
            event.stopPropagation();
            trackNamedWebsiteEvent('notification_dismissed', { category: notification.category, notification_type: notification.type, compact });
            dismiss.mutate(notification.id);
          }}
          sx={{ position: 'absolute', right: 10, top: 10, opacity: { xs: 1, sm: 0 }, bgcolor: '#fff', border: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: '#f5f3f7' }, transition: 'opacity .15s ease' }}
        >
          <CloseRounded sx={{ fontSize: 15 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

function LoadingRows({ compact }: { compact: boolean }) {
  return (
    <Stack gap={.9} sx={{ p: compact ? 1 : 0 }}>
      {[1, 2, 3, 4].slice(0, compact ? 3 : 4).map((value) => (
        <Stack key={value} direction="row" gap={1.4} sx={{ p: compact ? 1.5 : 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
          <Skeleton variant="rounded" width={compact ? 34 : 38} height={compact ? 34 : 38} />
          <Box sx={{ flex: 1 }}><Skeleton width="62%" /><Skeleton width="92%" /><Skeleton width="35%" /></Box>
        </Stack>
      ))}
    </Stack>
  );
}

export default function NotificationInbox({
  compact = false,
  enabled = true,
  onNavigate,
}: {
  compact?: boolean;
  enabled?: boolean;
  onNavigate?: () => void;
}) {
  const { projects, active, selectProject } = useActiveProject();
  const markAll = useMarkAllNotificationsRead();
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<NotificationCategory | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const search = useDeferredValue(searchInput.trim());
  const query = useMemo(() => ({
    limit: compact ? 8 : 30,
    projectId: projectId || undefined,
    category: category || undefined,
    search: search || undefined,
    unread: unreadOnly || undefined,
  }), [category, compact, projectId, search, unreadOnly]);
  const notifications = useInfiniteNotifications(query, enabled);
  const items = useMemo(() => {
    const rows = notifications.data?.pages.flatMap((page) => page.items) ?? [];
    return [...rows].sort((a, b) => {
      const notificationOrder = Date.parse(b.notification.createdAt) - Date.parse(a.notification.createdAt);
      if (Number.isFinite(notificationOrder) && notificationOrder !== 0) return notificationOrder;
      const recipientOrder = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (Number.isFinite(recipientOrder) && recipientOrder !== 0) return recipientOrder;
      return b.id.localeCompare(a.id);
    });
  }, [notifications.data]);
  const unreadCount = items.filter((item) => !item.readAt).length;

  return (
    <Box className={`notification-inbox${compact ? ' is-compact' : ''}`} sx={{ bgcolor: '#fff', border: compact ? 'none' : '1px solid', borderColor: 'divider', borderRadius: compact ? 0 : 3, p: compact ? 0 : { xs: 1.5, sm: 2.5 } }}>
      {!compact && (
        <Box className="notification-inbox-header">
          <Box className="notification-inbox-heading">
            <Box className="notification-inbox-icon"><NotificationsNoneRounded fontSize="small" /></Box>
            <Box>
              <Typography className="notification-inbox-title">Your notification inbox</Typography>
              <Typography className="notification-inbox-subtitle">Account, project, team and security updates.</Typography>
            </Box>
          </Box>
          <Box className="notification-inbox-actions">
            <Box className="notification-inbox-count" aria-live="polite">
              <span className="notification-inbox-count-dot" aria-hidden="true" />
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </Box>
            <Button size="small" variant="outlined" startIcon={<RefreshRounded />} onClick={() => { trackNamedWebsiteEvent('notification_inbox_refreshed', { compact }); void notifications.refetch(); }} disabled={notifications.isFetching}>Refresh</Button>
            <Button size="small" variant="text" startIcon={<CheckRounded />} onClick={() => { trackNamedWebsiteEvent('notification_mark_all_read_submitted', { compact }); markAll.mutate(undefined); }} disabled={markAll.isPending}>Mark all read</Button>
          </Box>
        </Box>
      )}

      <Stack className="notification-filter-bar" direction={{ xs: 'column', sm: 'row' }} gap={1} sx={{ px: compact ? 1.5 : 0, pt: compact ? 1.2 : 0, pb: compact ? 1.2 : 1.5 }}>
        {!compact && <TextField value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search notifications" aria-label="Search notifications" sx={{ flex: 1, minWidth: 180 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />}
        <FormControl size="small" sx={{ minWidth: compact ? '100%' : 160 }}>
          <InputLabel id={`notification-project-${compact ? 'menu' : 'page'}`}>Project</InputLabel>
          <Select labelId={`notification-project-${compact ? 'menu' : 'page'}`} value={projectId} label="Project" onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'project', has_value: Boolean(event.target.value), compact }); setProjectId(event.target.value); }}>
            <MenuItem value="">All projects</MenuItem>
            {projects.map((project) => <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>)}
          </Select>
        </FormControl>
        {!compact && <>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel id="notification-category">Category</InputLabel>
            <Select labelId="notification-category" value={category} label="Category" onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'category', has_value: Boolean(event.target.value), compact }); setCategory(event.target.value as NotificationCategory | ''); }}>
              <MenuItem value="">All categories</MenuItem>
              {categoryOptions.map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControlLabel control={<Checkbox checked={unreadOnly} onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'unread_only', has_value: event.target.checked, compact }); setUnreadOnly(event.target.checked); }} size="small" />} label={<Typography variant="body2">Unread only</Typography>} sx={{ mr: 0, whiteSpace: 'nowrap' }} />
        </>}
      </Stack>

      {compact && <Divider />}

      {notifications.isPending ? <LoadingRows compact={compact} /> : notifications.isError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { trackNamedWebsiteEvent('notification_inbox_retry_clicked', { compact }); void notifications.refetch(); }}>Retry</Button>} sx={{ m: compact ? 1.5 : 0, borderRadius: 2 }}>
          We couldn’t load your notifications.
        </Alert>
      ) : items.length === 0 ? (
        <Box sx={{ textAlign: 'center', px: 3, py: compact ? 6 : 10, color: 'text.secondary' }}>
          <Box sx={{ width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.5, bgcolor: '#f2edf9', color: 'primary.main' }}>{unreadOnly || search ? <SearchRounded /> : <CheckCircleOutlineRounded />}</Box>
          <Typography fontWeight={700} color="text.primary">{unreadOnly ? 'No unread notifications' : search ? 'No matching notifications' : 'You’re all caught up'}</Typography>
          <Typography variant="body2" sx={{ mt: .5, maxWidth: 330, mx: 'auto' }}>Important account and project updates will appear here as they happen.</Typography>
        </Box>
      ) : (
        <>
          <List className="notification-results" disablePadding sx={{ p: compact ? 1 : 0 }}>{items.map((item) => <NotificationRow key={item.id} item={item} compact={compact} onNavigate={onNavigate} activeProjectId={active?.id} selectProject={selectProject} />)}</List>
          {notifications.hasNextPage && <Button fullWidth size="small" onClick={() => { trackNamedWebsiteEvent('notification_load_more_clicked', { compact }); void notifications.fetchNextPage(); }} disabled={notifications.isFetchingNextPage} sx={{ mt: .5 }}>{notifications.isFetchingNextPage ? 'Loading…' : 'Load more notifications'}</Button>}
        </>
      )}
    </Box>
  );
}
