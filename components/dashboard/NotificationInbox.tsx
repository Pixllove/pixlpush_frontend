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
import { useTranslation } from '@/components/i18n/LanguageProvider';

const categoryOptions: NotificationCategory[] = [
  'account', 'security', 'project', 'onboarding', 'team', 'billing', 'messaging', 'integration', 'announcement',
];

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

function relativeTime(value: string, t: (key: string, variables?: Record<string, string | number>) => string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('dashboard.notifications.relativeTime.recently');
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
  if (!unit) return t('dashboard.notifications.relativeTime.justNow');
  const count = Math.max(1, Math.abs(Math.round(seconds / unit[1])));
  switch (unit[0]) {
    case 'year': return t(count === 1 ? 'dashboard.notifications.relativeTime.year' : 'dashboard.notifications.relativeTime.years', { count });
    case 'month': return t(count === 1 ? 'dashboard.notifications.relativeTime.month' : 'dashboard.notifications.relativeTime.months', { count });
    case 'week': return t(count === 1 ? 'dashboard.notifications.relativeTime.week' : 'dashboard.notifications.relativeTime.weeks', { count });
    case 'day': return count === 1 ? t('dashboard.notifications.relativeTime.day') : t('dashboard.notifications.relativeTime.days', { count });
    case 'hour': return t(count === 1 ? 'dashboard.notifications.relativeTime.hour' : 'dashboard.notifications.relativeTime.hours', { count });
    default: return t('dashboard.notifications.relativeTime.minute', { count });
  }
}

function payloadString(notification: AccountNotification, key: string): string | null {
  const value = notification.payload?.[key];
  return typeof value === 'string' && value ? value : null;
}

type NotificationTranslator = (key: string, variables?: Record<string, string | number>) => string;

function roleLabel(role: string | null, t: NotificationTranslator): string {
  if (!role) return '';
  const key = role.toLowerCase();
  const roleKeys: Record<string, string> = {
    owner: 'dashboard.team.owner',
    admin: 'dashboard.team.admin',
    developer: 'dashboard.team.developer',
    analyst: 'dashboard.team.analyst',
    viewer: 'dashboard.team.readOnly',
    read_only: 'dashboard.team.readOnly',
    billing: 'dashboard.team.billing',
  };
  return roleKeys[key] ? t(roleKeys[key]) : role;
}

function localizedNotificationText(notification: AccountNotification, t: NotificationTranslator, language: 'en' | 'de'): { title: string; body: string } {
  if (language === 'en') return { title: notification.title, body: notification.body };
  const project = payloadString(notification, 'projectName') ?? notification.project?.name ?? '';
  const role = roleLabel(payloadString(notification, 'role'), t);
  const previousRole = roleLabel(payloadString(notification, 'previousRole'), t);

  switch (notification.type) {
    case 'account_created':
      if (notification.title.toLowerCase().startsWith('welcome')) {
        return {
          title: t('dashboard.notifications.events.welcome'),
          body: project
            ? t('dashboard.notifications.events.welcomeJoinedBody', { project })
            : t('dashboard.notifications.events.welcomeBody'),
        };
      }
      break;
    case 'project_created':
      if (notification.payload?.isFirstProject === true) {
        return { title: t('dashboard.notifications.events.firstProjectReady'), body: t('dashboard.notifications.events.firstProjectBody', { project }) };
      }
      if (project) return { title: t('dashboard.notifications.events.projectCreated'), body: t('dashboard.notifications.events.projectCreatedBody', { project }) };
      break;
    case 'invitation_received':
      return {
        title: t('dashboard.notifications.events.invited', { project }),
        body: t('dashboard.notifications.events.invitedBody', { project, role }),
      };
    case 'project_role_changed':
      return {
        title: t('dashboard.notifications.events.roleChanged'),
        body: t('dashboard.notifications.events.roleChangedBody', { previousRole, role }),
      };
    case 'project_access_removed':
      return { title: t('dashboard.notifications.events.accessRemoved'), body: t('dashboard.notifications.events.accessRemovedBody') };
    case 'account_blocked':
      return { title: t('dashboard.notifications.events.accountBlocked'), body: t('dashboard.notifications.events.accountBlockedBody') };
    case 'account_unblocked':
      return { title: t('dashboard.notifications.events.accountUnblocked'), body: t('dashboard.notifications.events.accountUnblockedBody') };
    case 'project_suspended':
      return { title: t('dashboard.notifications.events.projectSuspended', { project }), body: t('dashboard.notifications.events.projectSuspendedBody') };
    case 'project_reactivated':
      return {
        title: notification.title.toLowerCase().startsWith('project restored')
          ? t('dashboard.notifications.events.projectRestored', { project })
          : t('dashboard.notifications.events.projectReactivated', { project }),
        body: t('dashboard.notifications.events.projectReactivatedBody'),
      };
    case 'billing_access_locked':
      return { title: t('dashboard.notifications.events.billingAccessPaused', { project }), body: t('dashboard.notifications.events.billingAccessPausedBody', { project }) };
    case 'billing_grace_ending':
      return { title: t('dashboard.notifications.events.billingPaymentNeeded', { project }), body: t('dashboard.notifications.events.billingPaymentNeededBody', { project }) };
    case 'support_reply':
      return { title: t('dashboard.notifications.events.supportReplied', { subject: notification.title.replace(/^Support replied:\s*/i, '') }), body: t('dashboard.notifications.events.supportReplyBody') };
    default:
      break;
  }
  return { title: notification.title, body: notification.body };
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
  const { language, t } = useTranslation();
  const read = useMarkNotificationRead();
  const dismiss = useDismissNotification();
  const notification = item.notification;
  const localized = localizedNotificationText(notification, t, language);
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
              {localized.title}
            </Typography>
            <Tooltip title={formatUserDateTime(notification.createdAt)}>
              <Typography component="time" dateTime={notification.createdAt} fontSize="var(--fs-11)" color="text.disabled" whiteSpace="nowrap" sx={{ pt: .15 }}>
                {relativeTime(notification.createdAt, t)}
              </Typography>
            </Tooltip>
          </Stack>
          <Typography fontSize="var(--fs-12)" color={isUnread ? 'text.secondary' : 'text.disabled'} sx={{ mt: .55, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: compact ? 2 : 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {localized.body}
          </Typography>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={.7} sx={{ mt: 1 }}>
            <Chip size="small" label={t(`dashboard.notifications.categories.${notification.category}`)} sx={{ color: style.color, bgcolor: style.background, fontWeight: 600 }} />
            {notification.project && <Chip size="small" variant="outlined" label={notification.project.name} sx={{ maxWidth: compact ? 150 : 220, '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }} />}
            {notification.priority === 'critical' && <Chip size="small" label={t('dashboard.notifications.important')} sx={{ color: '#b33b37', bgcolor: '#fbeceb', fontWeight: 600 }} />}
            {isUnread && <Box aria-label={t('dashboard.notifications.unread')} sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: style.color, ml: .25 }} />}
          </Stack>
        </Box>
        {!isUnread && <CheckRounded sx={{ position: 'absolute', right: 13, bottom: 14, fontSize: 17, color: '#aeb4be' }} />}
      </ListItemButton>
      <Tooltip title={t('dashboard.notifications.dismiss')}>
        <IconButton
          className="notification-dismiss"
          size="small"
          aria-label={t('dashboard.notifications.dismissNamed', { title: localized.title })}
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
  const { t } = useTranslation();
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
              <Typography className="notification-inbox-title">{t('dashboard.notifications.notificationInbox')}</Typography>
              <Typography className="notification-inbox-subtitle">{t('dashboard.notifications.inboxDescription')}</Typography>
            </Box>
          </Box>
          <Box className="notification-inbox-actions">
            <Box className="notification-inbox-count" aria-live="polite">
              <span className="notification-inbox-count-dot" aria-hidden="true" />
              {unreadCount > 0 ? t('dashboard.notifications.unreadCount', { count: unreadCount }) : t('dashboard.notifications.allCaughtUp')}
            </Box>
            <Button size="small" variant="outlined" startIcon={<RefreshRounded />} onClick={() => { trackNamedWebsiteEvent('notification_inbox_refreshed', { compact }); void notifications.refetch(); }} disabled={notifications.isFetching}>{t('dashboard.notifications.refresh')}</Button>
            <Button size="small" variant="text" startIcon={<CheckRounded />} onClick={() => { trackNamedWebsiteEvent('notification_mark_all_read_submitted', { compact }); markAll.mutate(undefined); }} disabled={markAll.isPending}>{t('dashboard.notifications.markAllRead')}</Button>
          </Box>
        </Box>
      )}

      <Stack className="notification-filter-bar" direction={{ xs: 'column', sm: 'row' }} gap={1} sx={{ px: compact ? 1.5 : 0, pt: compact ? 1.2 : 0, pb: compact ? 1.2 : 1.5 }}>
        {!compact && <TextField value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={t('dashboard.notifications.searchPlaceholder')} aria-label={t('dashboard.notifications.searchAria')} sx={{ flex: 1, minWidth: 180 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />}
        <FormControl size="small" sx={{ minWidth: compact ? '100%' : 160 }}>
          <InputLabel id={`notification-project-${compact ? 'menu' : 'page'}`}>{t('dashboard.notifications.project')}</InputLabel>
          <Select labelId={`notification-project-${compact ? 'menu' : 'page'}`} value={projectId} label={t('dashboard.notifications.project')} onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'project', has_value: Boolean(event.target.value), compact }); setProjectId(event.target.value); }}>
            <MenuItem value="">{t('dashboard.notifications.allProjects')}</MenuItem>
            {projects.map((project) => <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>)}
          </Select>
        </FormControl>
        {!compact && <>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel id="notification-category">{t('dashboard.notifications.category')}</InputLabel>
            <Select labelId="notification-category" value={category} label={t('dashboard.notifications.category')} onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'category', has_value: Boolean(event.target.value), compact }); setCategory(event.target.value as NotificationCategory | ''); }}>
              <MenuItem value="">{t('dashboard.notifications.allCategories')}</MenuItem>
              {categoryOptions.map((value) => <MenuItem key={value} value={value}>{t(`dashboard.notifications.categories.${value}`)}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControlLabel control={<Checkbox checked={unreadOnly} onChange={(event) => { trackNamedWebsiteEvent('notification_filter_changed', { filter_name: 'unread_only', has_value: event.target.checked, compact }); setUnreadOnly(event.target.checked); }} size="small" />} label={<Typography variant="body2">{t('dashboard.notifications.unreadOnly')}</Typography>} sx={{ mr: 0, whiteSpace: 'nowrap' }} />
        </>}
      </Stack>

      {compact && <Divider />}

      {notifications.isPending ? <LoadingRows compact={compact} /> : notifications.isError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { trackNamedWebsiteEvent('notification_inbox_retry_clicked', { compact }); void notifications.refetch(); }}>{t('dashboard.notifications.retry')}</Button>} sx={{ m: compact ? 1.5 : 0, borderRadius: 2 }}>
          {t('dashboard.notifications.loadError')}
        </Alert>
      ) : items.length === 0 ? (
        <Box sx={{ textAlign: 'center', px: 3, py: compact ? 6 : 10, color: 'text.secondary' }}>
          <Box sx={{ width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.5, bgcolor: '#f2edf9', color: 'primary.main' }}>{unreadOnly || search ? <SearchRounded /> : <CheckCircleOutlineRounded />}</Box>
          <Typography fontWeight={700} color="text.primary">{unreadOnly ? t('dashboard.notifications.noUnread') : search ? t('dashboard.notifications.noMatching') : t('dashboard.notifications.allCaughtUp')}</Typography>
          <Typography variant="body2" sx={{ mt: .5, maxWidth: 330, mx: 'auto' }}>{t('dashboard.notifications.emptyDescription')}</Typography>
        </Box>
      ) : (
        <>
          <List className="notification-results" disablePadding sx={{ p: compact ? 1 : 0 }}>{items.map((item) => <NotificationRow key={item.id} item={item} compact={compact} onNavigate={onNavigate} activeProjectId={active?.id} selectProject={selectProject} />)}</List>
          {notifications.hasNextPage && <Button fullWidth size="small" onClick={() => { trackNamedWebsiteEvent('notification_load_more_clicked', { compact }); void notifications.fetchNextPage(); }} disabled={notifications.isFetchingNextPage} sx={{ mt: .5 }}>{notifications.isFetchingNextPage ? t('dashboard.notifications.loadingMore') : t('dashboard.notifications.loadMore')}</Button>}
        </>
      )}
    </Box>
  );
}
