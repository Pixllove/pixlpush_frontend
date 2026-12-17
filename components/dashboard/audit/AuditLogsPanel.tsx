'use client';

import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ArrowDownwardRounded, ChevronRightRounded } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import EmptyState from '../EmptyState';
import { auditApi } from '@/lib/projects/api';
import type { ApiError } from '@/types/auth';
import type { AuditCategory, AuditLogEntry, AuditLogQuery } from '@/types/project';
import SearchField from '../SearchField';
import AuditDatePicker from './AuditDatePicker';
import SidePanel from '../SidePanel';
import { describeViewerTimezone, formatUserLocalDateTime } from '@/lib/timezone';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { availableProjects } from '@/lib/projects/availability';

export const CATEGORY_LABEL: Record<AuditCategory, string> = {
  team: 'Team & access',
  project: 'Project',
  settings: 'Settings',
  integration: 'Integrations',
  workspace: 'Workspace',
  auth: 'Sign-in & security',
};

const CATEGORY_COLOR: Record<AuditCategory, { color: string; bg: string }> = {
  team: { color: '#5a2bd6', bg: '#f0ebfd' },
  project: { color: '#1d5fd1', bg: '#e8f0fd' },
  settings: { color: '#8a5a00', bg: '#fdf3e1' },
  integration: { color: '#0b7a75', bg: '#e3f6f4' },
  workspace: { color: '#15965e', bg: '#e8f8ef' },
  auth: { color: '#6b6577', bg: '#f0eef3' },
};

const border = '1px solid #e7e5ec';
const headCell = { fontSize: "var(--fs-11)", fontWeight: 500, letterSpacing: 0.6, textTransform: 'uppercase', color: '#6b6577', py: 1.2, bgcolor: '#fafafb' } as const;
const AUDIT_PAGE_SIZE = 10;

const errorText = (e: unknown, t: (key: string) => string) =>
  (e as ApiError)?.code === 'NETWORK_ERROR' ? t('dashboard.auditLogs.errors.network') : t('dashboard.auditLogs.errors.load');

export const fullDate = (iso: string) =>
  formatUserLocalDateTime(iso);

/** Show a real viewer-local timestamp on every audit row, including recent events. */
const displayTimestamp = (iso: string) => formatUserLocalDateTime(iso);

const actorName = (e: AuditLogEntry) => (e.actor ? e.actor.name ?? e.actor.email : 'System');

const roleKey = (value: string) => value.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^read_only$/, 'readOnly');
const roleLabel = (value: string, t: (key: string) => string) => {
  const key = roleKey(value);
  const translated = t(`dashboard.auditLogs.roles.${key}`);
  return translated === `dashboard.auditLogs.roles.${key}` ? value : translated;
};

/** Translate common server descriptions while preserving unknown backend events verbatim. */
export function localizeAuditDescription(entry: AuditLogEntry, t: (key: string, variables?: Record<string, string | number>) => string) {
  const description = entry.description;
  if (/^Revealed token$/i.test(description)) return t('dashboard.auditLogs.events.revealedToken');
  let match = description.match(/^Disconnected\s+[“"](.+?)[”"]$/i);
  if (match) return t('dashboard.auditLogs.events.disconnected', { name: match[1] });
  match = description.match(/^Started a\s+[“"](.+?)[”"]\s+sync$/i);
  if (match) return t('dashboard.auditLogs.events.startedSync', { name: match[1] });
  if (/^Started authenticator MFA enrollment$/i.test(description)) return t('dashboard.auditLogs.events.startedMfa');
  match = description.match(/^Accepted the invitation and joined as\s+(.+)$/i);
  if (match) return t('dashboard.auditLogs.events.acceptedInvitation', { role: roleLabel(match[1], t) });
  match = description.match(/^Changed (.+?)['’]s role from (.+?) to (.+)$/i);
  if (match) return t('dashboard.auditLogs.events.changedRole', { person: match[1], from: roleLabel(match[2], t), to: roleLabel(match[3], t) });
  match = description.match(/^Invited (.+?) as (.+)$/i);
  if (match) return t('dashboard.auditLogs.events.invited', { email: match[1], role: roleLabel(match[2], t) });
  match = description.match(/^Revoked the invitation to (.+)$/i);
  if (match) return t('dashboard.auditLogs.events.revokedInvitation', { email: match[1] });
  if (/^Updated the project details$/i.test(description)) return t('dashboard.auditLogs.events.updatedProjectDetails');
  match = description.match(/^Created the project (.+)$/i);
  if (match) return t('dashboard.auditLogs.events.createdProject', { name: match[1] });
  match = description.match(/^Created SDK key\s+[“"](.+?)[”"]$/i);
  if (match) return t('dashboard.auditLogs.events.createdSdkKey', { name: match[1] });
  if (/^Payment method setup billing details$/i.test(description)) return t('dashboard.auditLogs.events.paymentMethodSetup');
  match = description.match(/^Payment methods billing details\s+[“"](.+?)[”"]$/i);
  if (match) return t('dashboard.auditLogs.events.paymentMethodDetails', { name: match[1] });
  match = description.match(/^Stripe set the subscription to (.+?) \((.+?)\)$/i);
  if (match) return t('dashboard.auditLogs.events.stripeSubscription', { plan: match[1], status: match[2] });
  if (/^Signed in with Google$/i.test(description)) return t('dashboard.auditLogs.events.signedInGoogle');
  if (/^Signed out$/i.test(description)) return t('dashboard.auditLogs.events.signedOut');
  for (const [pattern, key] of [
    [/^Paused journey\s+[“"](.+?)[”"]$/i, 'pausedJourney'],
    [/^Activated journey\s+[“"](.+?)[”"]$/i, 'activatedJourney'],
    [/^Created journey\s+[“"](.+?)[”"]$/i, 'createdJourney'],
    [/^Created push template\s+[“"](.+?)[”"]$/i, 'createdPushTemplate'],
  ] as const) {
    match = description.match(pattern);
    if (match) return t(`dashboard.auditLogs.events.${key}`, { name: match[1] });
  }
  if (/^Sent a test push notification$/i.test(description)) return t('dashboard.auditLogs.events.sentTestPush');
  return description;
}

const EVENT_ACTION_KEYS: Record<string, string> = {
  revealed_token: 'revealedToken', token_revealed: 'revealedToken', integration_token_revealed: 'revealedToken',
  disconnected: 'disconnected', webhook_disconnected: 'disconnected', webhook_sync_started: 'startedSync', started_webhook_sync: 'startedSync',
  authenticator_mfa_enrollment_started: 'startedMfa', member_role_changed: 'memberRoleChanged', invitation_accepted: 'invitationAccepted', invitation_created: 'invitationCreated', invitation_revoked: 'invitationRevoked',
  project_updated: 'projectUpdated', project_created: 'projectCreated', sdk_key_created: 'sdkKeyCreated', signed_in: 'signedIn', signed_in_google: 'signedIn', signed_out: 'signedOut',
  journey_paused: 'journeyPaused', journey_activated: 'journeyActivated', journey_created: 'journeyCreated', push_template_created: 'pushTemplateCreated', test_push_sent: 'testPushSent',
};

const eventActionLabel = (action: string, t: (key: string) => string) => {
  const key = EVENT_ACTION_KEYS[action.toLowerCase()];
  return key ? t(`dashboard.auditLogs.eventActions.${key}`) : action.toLowerCase();
};

function CategoryChip({ category }: { category: AuditCategory }) {
  const { t } = useTranslation();
  const c = CATEGORY_COLOR[category] ?? CATEGORY_COLOR.auth;
  return <Chip size="small" label={t(`dashboard.auditLogs.categories.${category}`)} sx={{ color: c.color, bgcolor: c.bg, fontWeight: 500, fontSize: "var(--fs-12)", height: 22 }} />;
}

/** Event code as a small badge, e.g. "resource_deleted". */
export function EventBadge({ action }: { action: string }) {
  const { language, t } = useTranslation();
  return (
    <Chip
      size="small"
      label={language === 'de' ? eventActionLabel(action, t) : action.toLowerCase()}
      sx={{ height: 20, fontSize: "var(--fs-12)", fontFamily: 'var(--pp-mono)', color: '#4a4556', bgcolor: '#f0eef3', borderRadius: 1 }}
    />
  );
}

/** Who did what, where and when, across the projects you manage. */

export default function AuditLogsPanel() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  // What the server was last asked for: set once the user pauses typing.
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState<AuditCategory | 'all'>('all');
  const [filters, setFilters] = useState<AuditLogQuery>({});
  const [dates, setDates] = useState({ from: '', to: '' });
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const options = useQuery({ queryKey: ['audit-logs', 'filters'], queryFn: auditApi.filters });

  const query: AuditLogQuery = {
    ...filters,
    ...(category !== 'all' ? { category } : {}),
    ...(term ? { q: term } : {}),
    // Date inputs are whole days: "to" includes the chosen day.
    ...(dates.from ? { from: new Date(`${dates.from}T00:00:00`).toISOString() } : {}),
    ...(dates.to ? { to: new Date(`${dates.to}T23:59:59.999`).toISOString() } : {}),
  };
  const feed = useInfiniteQuery({
    queryKey: ['audit-logs', query],
    queryFn: ({ pageParam }) => auditApi.list({ ...query, limit: AUDIT_PAGE_SIZE, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = Boolean(filters.projectId || filters.actorAccountId || search.trim() || dates.from || dates.to || category !== 'all');

  const clear = () => {
    setSearch('');
    setTerm('');
    setCategory('all');
    setFilters({});
    setDates({ from: '', to: '' });
  };

  return (
    <Stack gap={2}>
      <Tabs value={category} onChange={(_, v) => setCategory(v)} aria-label={t('dashboard.auditLogs.activityType')} sx={{ mb: 0 }}>
        <Tab value="all" label={t('dashboard.auditLogs.all')} />
        {(Object.keys(CATEGORY_LABEL) as AuditCategory[]).map((c) => <Tab key={c} value={c} label={t(`dashboard.auditLogs.categories.${c}`)} />)}
      </Tabs>
      <Box sx={{ p: 1.5, border: '1px solid #ece9f2', borderRadius: '8px', bgcolor: '#fff', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Stack direction={{ xs: 'column', lg: 'row' }} gap={1.5} alignItems={{ lg: 'center' }}>
          <SearchField value={search} onChange={setSearch} onSearch={setTerm} placeholder={t('dashboard.auditLogs.searchPlaceholder')} aria-label={t('dashboard.auditLogs.searchAria')} sx={{ flex: 1, minWidth: 240 }} />
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr)) auto' }, gap: 1.2, alignItems: 'center' }}>
          <TextField size="small" select label={t('dashboard.auditLogs.project')} value={filters.projectId ?? ''} onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value || undefined }))} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
            <MenuItem value="">{t('dashboard.auditLogs.allProjects')}</MenuItem>
            {availableProjects(options.data?.projects).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
          </TextField>
          <TextField size="small" select label={t('dashboard.auditLogs.user')} value={filters.actorAccountId ?? ''} onChange={(e) => setFilters((f) => ({ ...f, actorAccountId: e.target.value || undefined }))} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
            <MenuItem value="">{t('dashboard.auditLogs.allUsers')}</MenuItem>
            {options.data?.actors.map((a) => <MenuItem key={a.id} value={a.id}>{a.name ?? a.email}</MenuItem>)}
          </TextField>
          <AuditDatePicker label={t('dashboard.auditLogs.from')} value={dates.from} max={dates.to || undefined} onChange={(from) => setDates((d) => ({ ...d, from }))} />
          <AuditDatePicker label={t('dashboard.auditLogs.to')} value={dates.to} min={dates.from || undefined} onChange={(to) => setDates((d) => ({ ...d, to }))} />
          {filtered ? <Button size="small" onClick={clear} sx={{ height: 40, textTransform: 'none' }}>{t('dashboard.auditLogs.clearFilters')}</Button> : <span />}
        </Box>
      </Box>

      {feed.isError && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => feed.refetch()}>{t('dashboard.auditLogs.retry')}</Button>}>{errorText(feed.error, t)}</Alert>
      )}

      <Box sx={{ border, borderRadius: '8px', bgcolor: '#fff', overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 820 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={headCell}>
                <Stack direction="row" alignItems="center" gap={0.5}>{t('dashboard.auditLogs.dateTime')} <ArrowDownwardRounded sx={{ fontSize: 14 }} /></Stack>
              </TableCell>
              <TableCell sx={headCell}>{t('dashboard.auditLogs.user')}</TableCell>
              <TableCell sx={headCell}>{t('dashboard.auditLogs.activity')}</TableCell>
              <TableCell sx={headCell}>{t('dashboard.auditLogs.category')}</TableCell>
              <TableCell sx={headCell}>{t('dashboard.auditLogs.project')}</TableCell>
              <TableCell sx={headCell} align="right">{t('dashboard.auditLogs.details')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {feed.isPending &&
              [0, 1, 2, 3, 4].map((i) => (
                <TableRow key={i} aria-label={i === 0 ? t('dashboard.auditLogs.loading') : undefined} role={i === 0 ? 'status' : undefined} sx={{ height: 58 }}>
                  {[0, 1, 2, 3, 4, 5].map((c) => <TableCell key={c}><Skeleton height={22} /></TableCell>)}
                </TableRow>
              ))}
            {feed.isSuccess && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ height: 290, borderBottom: 0 }}>
                  <EmptyState
                    size="compact"
                    icon={filtered ? <SearchOffRounded /> : <HistoryRounded />}
                    title={t('dashboard.auditLogs.noActivity')}
                    description={filtered ? t('dashboard.auditLogs.noActivityFiltered') : t('dashboard.auditLogs.noActivityDescription')}
                  />
                </TableCell>
              </TableRow>
            )}
            {items.map((entry) => (
              (() => {
                const description = localizeAuditDescription(entry, t);
                return (
              <TableRow
                key={entry.id}
                hover
                data-testid="audit-row"
                tabIndex={0}
                aria-label={t('dashboard.auditLogs.openActivityDetails', { description })}
                aria-haspopup="dialog"
                onClick={() => setSelected(entry)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelected(entry);
                  }
                }}
                sx={{ cursor: 'pointer', '& td': { fontSize: "var(--fs-13)", py: 1.3, borderColor: '#efeef3' } }}
              >
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title={describeViewerTimezone(entry.createdAt)}><span>{displayTimestamp(entry.createdAt)}</span></Tooltip>
                </TableCell>
                <TableCell>
                  <Typography fontSize="var(--fs-13)" fontWeight={600}>{actorName(entry)}</Typography>
                  {entry.actor?.name && <Typography fontSize="var(--fs-12)" color="text.secondary">{entry.actor.email}</Typography>}
                </TableCell>
                <TableCell sx={{ maxWidth: 420 }}>{description}</TableCell>
                <TableCell><CategoryChip category={entry.category} /></TableCell>
                <TableCell>{entry.project?.name ?? <Typography component="span" fontSize="var(--fs-13)" color="text.secondary">{t('dashboard.auditLogs.account')}</Typography>}</TableCell>
                <TableCell align="right">
                  <IconButton size="small" aria-label={t('dashboard.auditLogs.viewDetails', { description })} sx={{ border, borderRadius: '8px' }}>
                    <ChevronRightRounded fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
                );
              })()
            ))}
          </TableBody>
        </Table>
      </Box>

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography color="text.secondary" fontSize="var(--fs-12)">{items.length ? t(items.length === 1 ? 'dashboard.auditLogs.showingEntry' : 'dashboard.auditLogs.showingEntries', { count: items.length }) : ''}</Typography>
        {feed.hasNextPage && (
          <Button variant="outlined" size="small" onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}>
            {feed.isFetchingNextPage ? t('dashboard.auditLogs.loadingMore') : t('dashboard.auditLogs.loadMore')}
          </Button>
        )}
      </Stack>

      <DetailsDrawer entry={selected} onClose={() => setSelected(null)} />
    </Stack>
  );
}

const pretty = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const label = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const detailFieldLabel = (key: string, t: (key: string) => string) => {
  const translated = t(`dashboard.auditLogs.fields.${key}`);
  return translated === `dashboard.auditLogs.fields.${key}` ? label(key) : translated;
};

function DetailRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <Stack direction="row" gap={2} sx={{ py: 1, borderBottom: '1px solid #f1f0f4' }}>
      <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ width: 110, flexShrink: 0 }}>{k}</Typography>
      <Box sx={{ fontSize: "var(--fs-13)", minWidth: 0, wordBreak: 'break-word' }}>{v}</Box>
    </Stack>
  );
}

/** Readable details: who/what/where, before → after, changed fields. */
function DetailsDrawer({ entry, onClose }: { entry: AuditLogEntry | null; onClose: () => void }) {
  const { t } = useTranslation();
  const meta = (entry?.metadata ?? {}) as Record<string, unknown>;
  const before = (meta.before ?? {}) as Record<string, unknown>;
  const after = (meta.after ?? {}) as Record<string, unknown>;
  const changeKeys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changedFields = Array.isArray(meta.changedFields) ? (meta.changedFields as string[]) : [];
  const extra = Object.entries(meta).filter(([k]) => !['before', 'after', 'changedFields', 'method', 'route'].includes(k));

  return (
    <SidePanel open={Boolean(entry)} onClose={onClose} eyebrow={t('dashboard.auditLogs.activityDetails')} title={entry ? localizeAuditDescription(entry, t) : undefined} closeLabel={t('dashboard.auditLogs.closeDetails')}>
      {entry && (
        <>
          <Box>
            <DetailRow k={t('dashboard.auditLogs.when')} v={<Tooltip title={describeViewerTimezone(entry.createdAt)}><span>{fullDate(entry.createdAt)}</span></Tooltip>} />
            <DetailRow k={t('dashboard.auditLogs.user')} v={<>{actorName(entry)}{entry.actor?.name && <Typography fontSize="var(--fs-12)" color="text.secondary">{entry.actor.email}</Typography>}</>} />
            <DetailRow k={t('dashboard.auditLogs.project')} v={entry.project?.name ?? t('dashboard.auditLogs.accountLevel')} />
            <DetailRow k={t('dashboard.auditLogs.category')} v={<CategoryChip category={entry.category} />} />
            <DetailRow k={t('dashboard.auditLogs.event')} v={<EventBadge action={entry.action} />} />
            {entry.ipAddress && <DetailRow k={t('dashboard.auditLogs.ipAddress')} v={entry.ipAddress} />}
          </Box>

          {changeKeys.length > 0 && (
            <Box>
              <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ mb: 1 }}>{t('dashboard.auditLogs.changes')}</Typography>
              <Box sx={{ border, borderRadius: '8px' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={headCell}>{t('dashboard.auditLogs.field')}</TableCell>
                      <TableCell sx={headCell}>{t('dashboard.auditLogs.before')}</TableCell>
                      <TableCell sx={headCell}>{t('dashboard.auditLogs.after')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {changeKeys.map((k) => (
                      <TableRow key={k} sx={{ '& td': { fontSize: "var(--fs-12)" } }}>
                        <TableCell>{detailFieldLabel(k, t)}</TableCell>
                        <TableCell sx={{ color: '#b3261e' }}>{pretty(before[k])}</TableCell>
                        <TableCell sx={{ color: '#15965e' }}>{pretty(after[k])}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Box>
          )}

          {changedFields.length > 0 && (
            <Box>
              <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ mb: 1 }}>{t('dashboard.auditLogs.fieldsChanged')}</Typography>
              <Stack direction="row" gap={0.8} flexWrap="wrap">
                {changedFields.map((f) => <Chip key={f} size="small" variant="outlined" label={detailFieldLabel(f, t)} />)}
              </Stack>
              <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ mt: 1 }}>{t('dashboard.auditLogs.valuesNotStored')}</Typography>
            </Box>
          )}

          {extra.length > 0 && (
            <Box>
              <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ mb: 0.5 }}>{t('dashboard.auditLogs.moreInformation')}</Typography>
              {extra.map(([k, v]) => <DetailRow key={k} k={detailFieldLabel(k, t)} v={pretty(v)} />)}
            </Box>
          )}
        </>
      )}
    </SidePanel>
  );
}
