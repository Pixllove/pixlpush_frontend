'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AddRounded,
  AutorenewRounded,
  CheckRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  ExpandMoreRounded,
  KeyRounded,
  MoreVertRounded,
  VisibilityOffRounded,
  VisibilityRounded,
} from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Snackbar,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import EmptyState from './EmptyState';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useSdkKeys } from '@/hooks/projects/use-project-settings';
import { sdkKeyApi } from '@/lib/projects/api';
import SettingsStatus from './SettingsStatus';
import IdentityVerificationCard from './IdentityVerificationCard';
import SidePanel from './SidePanel';
import type { ApiError } from '@/types/auth';
import type { CreatedSdkKey, SdkKey } from '@/types/project';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const KEY_ROLES = ['owner', 'admin', 'developer'];
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const masked = (key: SdkKey) => `${key.keyPrefix}${'•'.repeat(16)}`;
const message = (cause: unknown) => (cause as ApiError).message ?? 'Something went wrong.';

/** Name | API key | Last used | actions, collapsing to two columns on phones. */
const ROW_GRID = { xs: 'minmax(0,1fr) auto', md: 'minmax(150px,1fr) minmax(0,2fr) 130px 40px' };
const mono = { fontFamily: 'var(--pp-mono)', fontSize: 12.5 };
const roundIcon = { border: '1px solid', borderColor: 'divider', width: 30, height: 30 };

/**
 * Public SDK / ingestion key of the active Project, laid out like Supabase's
 * API keys page: the project has one active key shared by mobile and web;
 * active keys can be revealed and copied any time (each reveal is audited).
 */
export default function SdkKeysPanel() {
  const { language, t } = useTranslation();
  const { active } = useActiveProject();
  const canManage = Boolean(active && KEY_ROLES.includes(active.role));
  // The backend refuses the whole list to other roles, so do not ask.
  const { query, create, revoke, remove } = useSdkKeys(canManage ? active?.id : undefined);

  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  /** Keys fetched in this session, by id. */
  const [values, setValues] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [loadingId, setLoadingId] = useState<string>();
  const [copiedId, setCopiedId] = useState<string>();
  const [menu, setMenu] = useState<{ anchor: HTMLElement; key: SdkKey }>();
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<CreatedSdkKey>();
  const [revoking, setRevoking] = useState<SdkKey>();
  const [deleting, setDeleting] = useState<SdkKey>();

  const keys = query.data ?? [];
  const activeKeys = keys.filter((key) => key.status === 'active');
  const revokedKeys = keys.filter((key) => key.status === 'revoked');
  const remember = (id: string, value: string) => setValues((current) => ({ ...current, [id]: value }));

  const fetchKey = async (key: SdkKey) => {
    if (values[key.id]) return values[key.id]!;
    setLoadingId(key.id);
    try {
      const { key: value } = await sdkKeyApi.reveal(active!.id, key.id);
      remember(key.id, value);
      return value;
    } finally {
      setLoadingId(undefined);
    }
  };

  const copy = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    trackNamedWebsiteEvent('sdk_key_copy_succeeded', { key_id: id });
    setCopiedId(id);
    setToast(`${t('dashboard.settings.copyKey')} · ${t('dashboard.settings.copied')}`);
    window.setTimeout(() => setCopiedId((current) => (current === id ? undefined : current)), 2000);
  };

  /** Reveal asks the backend for this key of this project (audited); Hide forgets it again. */
  const toggleReveal = async (key: SdkKey) => {
    trackNamedWebsiteEvent('sdk_key_reveal_clicked', { key_id: key.id, source: 'sdk_keys' });
    setError(undefined);
    if (revealed[key.id]) {
      setRevealed((current) => ({ ...current, [key.id]: false }));
      setValues(({ [key.id]: _hidden, ...rest }) => rest);
      return;
    }
    try {
      await fetchKey(key);
      setRevealed((current) => ({ ...current, [key.id]: true }));
      trackNamedWebsiteEvent('sdk_key_reveal_succeeded', { key_id: key.id });
    } catch (cause) { trackNamedWebsiteEvent('sdk_key_reveal_failed', { key_id: key.id, error_category: analyticsErrorCategory(cause) }); setError(message(cause)); }
  };

  const copyKey = async (key: SdkKey) => {
    trackNamedWebsiteEvent('sdk_key_copy_clicked', { key_id: key.id, source: 'sdk_keys' });
    setError(undefined);
    try { await copy(key.id, await fetchKey(key)); } catch (cause) { trackNamedWebsiteEvent('sdk_key_copy_failed', { key_id: key.id, error_category: analyticsErrorCategory(cause) }); setError(message(cause)); }
  };

  /** Creating a replacement makes the backend revoke the previous active key. */
  const replaceKey = async (key: SdkKey) => {
    trackNamedWebsiteEvent('sdk_key_replace_clicked', { key_id: key.id, source: 'sdk_keys' });
    setError(undefined);
    trackNamedWebsiteEvent('sdk_key_replacement_started', { key_id: key.id });
    try {
      const created = await create.mutateAsync(`${key.name} (replacement)`.slice(0, 80));
      remember(created.id, created.key);
      setFresh(created);
      trackNamedWebsiteEvent('sdk_key_replacement_succeeded', { key_id: key.id });
    } catch (cause) { trackNamedWebsiteEvent('sdk_key_replacement_failed', { key_id: key.id, error_category: analyticsErrorCategory(cause) }); setError(message(cause)); }
  };

  const fromMenu = (run: (key: SdkKey) => void) => () => {
    const key = menu!.key;
    setMenu(undefined);
    run(key);
  };

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-start' }} gap={1.5}>
        <Box>
          <Typography variant="h3">{t('dashboard.settings.sdkKeys')}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ maxWidth: 640 }}>
            {t('dashboard.settings.sdkKeysDescription')}
          </Typography>
        </Box>
        {canManage && (
          <Button variant="outlined" startIcon={<AddRounded />} onClick={() => { trackNamedWebsiteEvent('sdk_key_creation_dialog_opened'); setCreating(true); }} sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
            {t('dashboard.settings.newSdkKey')}
          </Button>
        )}
      </Stack>

      {!canManage && active && <Alert severity="info">{t('dashboard.settings.onlyOwnersAdminsDevelopers')}</Alert>}
      {query.isError && <Alert severity="error">{query.error.message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(undefined)}>{error}</Alert>}
      {canManage && activeKeys.length > 1 && <Alert severity="warning">{t('dashboard.settings.multipleKeys')}</Alert>}

      {canManage && (
        <Card className="saas-card" sx={{ p: '0 !important', overflow: 'hidden' }}>
          <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: ROW_GRID.md, gap: 2, px: 2.5, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
            {[t('dashboard.settings.keyName'), 'API key', t('dashboard.settings.lastUsed').replace('{date}', ''), ''].map((label) => (
              <Typography key={label} color="text.secondary" sx={{ ...mono, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</Typography>
            ))}
          </Box>

          {query.isLoading && <Stack alignItems="center" sx={{ py: 4 }}><CircularProgress size={22} /></Stack>}
          {query.isSuccess && activeKeys.length === 0 && (
            <EmptyState size="compact" icon={<KeyRounded />} title={t('dashboard.settings.noActiveKeys')} description={t('dashboard.settings.noActiveKeysDescription')} />
          )}

          {activeKeys.map((key) => {
            const shown = Boolean(revealed[key.id] && values[key.id]);
            const busy = loadingId === key.id;
            return (
              <Box
                key={key.id}
                sx={{ display: 'grid', gridTemplateColumns: ROW_GRID, gap: { xs: 1, md: 2 }, alignItems: 'center', px: 2.5, py: 1.75, borderBottom: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography fontWeight={600} fontSize="var(--fs-13)" noWrap>{key.name}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.created')} {date(key.createdAt)}</Typography>
                </Box>

                <Stack direction="row" alignItems="center" gap={1} sx={{ minWidth: 0, gridColumn: { xs: '1 / -1', md: 'auto' }, gridRow: { xs: 2, md: 'auto' } }}>
                  <Box
                    sx={{ ...mono, minWidth: 0, flex: '0 1 auto', px: 1.5, py: 0.6, border: '1px solid', borderColor: 'divider', borderRadius: 999, bgcolor: 'background.paper', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: shown ? 'all' : 'none' }}
                    aria-label={shown ? t('dashboard.settings.sdkKeys') : `${t('dashboard.settings.sdkKeys')} · ${t('dashboard.settings.hide')}`}
                  >
                    {shown ? values[key.id] : masked(key)}
                  </Box>
                  {!key.revealable ? (
                    <Tooltip title={language === 'de' ? 'Dieser ältere Schlüssel wurde so gespeichert, dass er nicht erneut angezeigt werden kann. Erstelle einen Ersatz, hinterlege ihn in deiner App und widerrufe diesen Schlüssel anschließend.' : "This older key was saved in a way that can't be shown again. Create a replacement, put it in your app, then revoke this one."}>
                      <span>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<AutorenewRounded />}
                          disabled={create.isPending}
                          onClick={() => replaceKey(key)}
                          sx={{ borderRadius: 999, flexShrink: 0, whiteSpace: 'nowrap' }}
                        >
                          {t('dashboard.settings.replaceKeyAction')}
                        </Button>
                      </span>
                    </Tooltip>
                  ) : (<>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => toggleReveal(key)}
                    disabled={busy}
                    startIcon={busy ? <CircularProgress size={14} /> : shown ? <VisibilityOffRounded /> : <VisibilityRounded />}
                    sx={{ borderRadius: 999, borderColor: 'divider', flexShrink: 0, minWidth: 92 }}
                  >
                    {shown ? t('dashboard.settings.hide') : t('dashboard.settings.reveal')}
                  </Button>
                  <Tooltip title={copiedId === key.id ? t('dashboard.settings.copied') : t('dashboard.settings.copyKey')}>
                    <span>
                      <IconButton size="small" sx={roundIcon} onClick={() => copyKey(key)} disabled={busy} aria-label={t('dashboard.settings.copyKey')}>
                        {copiedId === key.id ? <CheckRounded sx={{ fontSize: 16 }} color="success" /> : <ContentCopyRounded sx={{ fontSize: 16 }} />}
                      </IconButton>
                    </span>
                  </Tooltip>
                  </>)}
                </Stack>

                <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ display: { xs: 'none', md: 'block' } }}>
                  {key.lastUsedAt ? date(key.lastUsedAt) : '—'}
                </Typography>

                <IconButton size="small" aria-label={`Actions for ${key.name}`} data-firebase-ignore="true" onClick={(event) => { trackNamedWebsiteEvent('sdk_key_actions_menu_opened', { key_id: key.id }); setMenu({ anchor: event.currentTarget, key }); }} sx={{ justifySelf: 'end', gridColumn: { xs: 2, md: 'auto' }, gridRow: { xs: 1, md: 'auto' } }}>
                  <MoreVertRounded fontSize="small" />
                </IconButton>
              </Box>
            );
          })}

          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ px: 2.5, py: 1.25, bgcolor: 'action.hover' }}>
            {t('dashboard.settings.auditLogNotice').replace('Audit Logs', '').replace('Audit-Logs', '')}<Link href="/dashboard/audit-logs">{language === 'de' ? 'Audit-Logs' : 'Audit Logs'}</Link>.
          </Typography>
        </Card>
      )}

      {revokedKeys.length > 0 && (
        <Accordion disableGutters className="saas-card" sx={{ '&::before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreRounded />}>
            <Typography fontWeight={600}>{t('dashboard.settings.revokedKeys')} ({revokedKeys.length})</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 1 }}>{t('dashboard.settings.revokedDescription')}</Typography>
            {revokedKeys.map((key) => (
              <Stack key={key.id} direction="row" alignItems="center" gap={1} sx={{ py: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontSize="var(--fs-13)" fontWeight={600} noWrap>{key.name}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ fontFamily: 'var(--pp-mono)' }}>
                    {key.keyPrefix}… · revoked {key.revokedAt ? date(key.revokedAt) : ''}{key.lastUsedAt ? ` · last used ${date(key.lastUsedAt)}` : ''}
                  </Typography>
                </Box>
                <SettingsStatus tone="neutral">{t('dashboard.settings.revoked')}</SettingsStatus>
                <Tooltip title={t('dashboard.settings.deletePermanently')}>
                  <IconButton size="small" data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('sdk_key_delete_dialog_opened', { key_id: key.id }); setDeleting(key); }} aria-label={`Delete ${key.name}`}><DeleteOutlineRounded fontSize="small" /></IconButton>
                </Tooltip>
              </Stack>
            ))}
          </AccordionDetails>
        </Accordion>
      )}

      {canManage && active && <IdentityVerificationCard projectId={active.id} role={active.role} />}

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(undefined)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {menu?.key.revealable !== false && <MenuItem onClick={fromMenu(copyKey)}><ListItemIcon><ContentCopyRounded fontSize="small" /></ListItemIcon>{t('dashboard.settings.copyKey')}</MenuItem>}
        {menu?.key.revealable === false ? (
          <MenuItem onClick={fromMenu(replaceKey)}><ListItemIcon><AutorenewRounded fontSize="small" /></ListItemIcon>{t('dashboard.settings.replaceKeyAction')}</MenuItem>
        ) : (
          <MenuItem onClick={fromMenu(toggleReveal)}>
            <ListItemIcon>{menu && revealed[menu.key.id] ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}</ListItemIcon>
            {menu && revealed[menu.key.id] ? `${t('dashboard.settings.hide')} key` : `${t('dashboard.settings.reveal')} key`}
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={fromMenu(setRevoking)} sx={{ color: 'error.main' }}><ListItemIcon sx={{ color: 'inherit' }}><DeleteOutlineRounded fontSize="small" /></ListItemIcon>{t('dashboard.settings.revokeKey')}</MenuItem>
      </Menu>

      <CreateKeyPanel
        open={creating || Boolean(fresh)}
        fresh={fresh}
        pending={create.isPending}
        slug={active?.slug}
        copied={Boolean(fresh && copiedId === fresh.id)}
        onCopy={() => fresh && copy(fresh.id, fresh.key)}
        onClose={() => { if (creating && !fresh) trackNamedWebsiteEvent('sdk_key_creation_cancelled'); setCreating(false); setFresh(undefined); }}
        onCreate={async (name) => {
          trackNamedWebsiteEvent('sdk_key_creation_submitted');
          try {
            const created = await create.mutateAsync(name);
            remember(created.id, created.key);
            setCreating(false);
            setFresh(created);
            trackNamedWebsiteEvent('sdk_key_creation_succeeded', { key_id: created.id });
          } catch (cause) {
            trackNamedWebsiteEvent('sdk_key_creation_failed', { error_category: analyticsErrorCategory(cause) });
            throw cause;
          }
        }}
      />

      <RevokeDialog
        sdkKey={revoking}
        isLast={activeKeys.length === 1}
        pending={revoke.isPending}
        onClose={() => { if (revoking) trackNamedWebsiteEvent('sdk_key_revoke_cancelled', { key_id: revoking.id }); setRevoking(undefined); }}
        onConfirm={async (key) => {
          trackNamedWebsiteEvent('sdk_key_revoke_started', { key_id: key.id });
          try {
            await revoke.mutateAsync(key.id);
            trackNamedWebsiteEvent('sdk_key_revoke_succeeded', { key_id: key.id });
            setValues(({ [key.id]: _gone, ...rest }) => rest);
            setRevoking(undefined);
            setToast(`"${key.name}" revoked`);
          } catch (cause) {
            trackNamedWebsiteEvent('sdk_key_revoke_failed', { key_id: key.id, error_category: analyticsErrorCategory(cause) });
            throw cause;
          }
        }}
      />

      <Dialog open={Boolean(deleting)} onClose={() => { if (!remove.isPending && deleting) trackNamedWebsiteEvent('sdk_key_delete_cancelled', { key_id: deleting.id }); if (!remove.isPending) setDeleting(undefined); }} maxWidth="xs" fullWidth>
        <DialogTitle>{t('dashboard.settings.deleteRevokedKey')}</DialogTitle>
        <DialogContent>
          <Typography fontSize="var(--fs-13)">{t('dashboard.settings.deleteRevokedDescription').replace('{name}', deleting?.name ?? '')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button data-firebase-ignore="true" onClick={() => { if (deleting) trackNamedWebsiteEvent('sdk_key_delete_cancelled', { key_id: deleting.id }); setDeleting(undefined); }} disabled={remove.isPending}>{t('dashboard.settings.cancel')}</Button>
          <Button
            color="error"
            variant="contained"
            disabled={remove.isPending}
            onClick={async () => {
              const keyId = deleting!.id;
              trackNamedWebsiteEvent('sdk_key_delete_started', { key_id: keyId });
              try { await remove.mutateAsync(keyId); trackNamedWebsiteEvent('sdk_key_delete_succeeded', { key_id: keyId }); } catch (cause) { trackNamedWebsiteEvent('sdk_key_delete_failed', { key_id: keyId, error_category: analyticsErrorCategory(cause) }); setError(message(cause)); }
              setDeleting(undefined);
            }}
          >
            {remove.isPending ? 'Deleting…' : t('dashboard.settings.deletePermanently')}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(toast)} autoHideDuration={2500} onClose={() => setToast(undefined)} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Stack>
  );
}

/** New SDK key in the shared side panel: name it, then copy the key it shows. */
function CreateKeyPanel({ open, fresh, pending, slug, copied, onCopy, onClose, onCreate }: {
  open: boolean;
  fresh?: CreatedSdkKey;
  pending: boolean;
  slug?: string;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const { language, t } = useTranslation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const close = () => { if (pending) return; setName(''); setError(undefined); onClose(); };
  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!name.trim() || pending) return;
    setError(undefined);
    try { await onCreate(name.trim()); setName(''); } catch (cause) { setError(message(cause)); }
  };

  if (fresh) {
    return (
      <SidePanel open={open} onClose={close} eyebrow={t('dashboard.settings.sdkKeyCreated')} title={fresh.name} footer={<Button variant="contained" onClick={close}>{t('dashboard.settings.done')}</Button>}>
        <Typography fontSize="var(--fs-13)" color="text.secondary">
          {language === 'de' ? 'Füge diesen gemeinsamen Projektschlüssel zu deiner Mobile-App und Website hinzu. Du kannst ihn jederzeit auf der SDK-Schlüssel-Seite erneut anzeigen und kopieren. Jeder ältere aktive Projektschlüssel wird beim Erstellen dieses Schlüssels automatisch widerrufen.' : 'Add this shared project key to your mobile app and website. You can reveal and copy it again from the SDK keys page any time. Any older active project key is revoked automatically when this key is created.'}
        </Typography>
        <Box className="key-field" sx={{ mt: '0 !important' }}>
          <KeyRounded />
          <Typography sx={{ wordBreak: 'break-all' }}>{fresh.key}</Typography>
          <Button size="small" startIcon={copied ? <CheckRounded /> : <ContentCopyRounded />} onClick={onCopy}>{copied ? t('dashboard.settings.copied') : t('dashboard.settings.copy')}</Button>
        </Box>
        <Box>
          <Typography fontSize="var(--fs-12)" color="text.secondary">{t('dashboard.settings.projectIdForSdk')}</Typography>
          <Typography fontSize="var(--fs-13)" fontWeight={600} sx={mono}>{slug}</Typography>
        </Box>
      </SidePanel>
    );
  }

  return (
    <SidePanel
      open={open}
      onClose={close}
      eyebrow={t('dashboard.settings.newSdkKey')}
      title={t('dashboard.settings.createSdkKey')}
      footer={<>
        <Button onClick={close} disabled={pending}>{t('dashboard.settings.cancel')}</Button>
        <Button variant="contained" startIcon={<KeyRounded />} disabled={!name.trim() || pending} onClick={() => submit()}>{pending ? t('dashboard.settings.creating') : t('dashboard.settings.createKey')}</Button>
      </>}
    >
      <Typography fontSize="var(--fs-13)" color="text.secondary">
        {language === 'de' ? 'Ein Projektschlüssel wird von den Mobile- und Web-Integrationen gemeinsam verwendet. Beim Erstellen dieses Schlüssels werden alle anderen aktiven SDK-Schlüssel des Projekts automatisch widerrufen.' : 'One project SDK key is shared by the mobile and web integrations. Creating this key automatically revokes every other active SDK key in the project.'}
      </Typography>
      <Box component="form" onSubmit={submit}>
        <TextField label={t('dashboard.settings.keyName')} placeholder="Production iOS" value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 80 }} autoFocus fullWidth helperText={t('dashboard.settings.keyNameHint')} />
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
    </SidePanel>
  );
}

/** Revoking is permanent. The last active key needs its name typed, because every app stops. */
function RevokeDialog({ sdkKey, isLast, pending, onClose, onConfirm }: {
  sdkKey?: SdkKey;
  isLast: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (key: SdkKey) => Promise<void>;
}) {
  const { language, t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const close = () => { if (pending) return; setTyped(''); setError(undefined); onClose(); };
  const blocked = isLast && typed.trim() !== sdkKey?.name;

  return (
    <Dialog open={Boolean(sdkKey)} onClose={close} maxWidth="xs" fullWidth>
      <DialogTitle>{t('dashboard.settings.revokeKeyQuestion').replace('{name}', sdkKey?.name ?? '')}</DialogTitle>
      <DialogContent>
        <Stack gap={1.5}>
          <Typography fontSize="var(--fs-13)">
            {language === 'de' ? 'App-Versionen, die diesen Schlüssel verwenden, senden sofort keine Ereignisse mehr und registrieren keine Geräte mehr. Dies kann nicht rückgängig gemacht werden.' : 'App versions using this key stop sending events and registering devices immediately. This cannot be undone.'}
          </Typography>
          {sdkKey?.lastUsedAt && <Typography fontSize="var(--fs-12)" color="text.secondary">{t('dashboard.settings.lastUsed').replace('{date}', date(sdkKey.lastUsedAt))}</Typography>}
          {isLast ? (
            <>
              <Alert severity="error">{t('dashboard.settings.onlyActiveKeyWarning')}</Alert>
              <Box>
                <Typography fontSize="var(--fs-13)" sx={{ mb: 0.75 }}>
                  {language === 'de' ? 'Gib ' : 'Type '}<Box component="b" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{sdkKey?.name}</Box>{language === 'de' ? ' zur Bestätigung ein.' : ' to confirm.'}
                </Typography>
                <TextField
                  fullWidth
                  label={t('dashboard.settings.keyName')}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoFocus
                  error={typed.length > 0 && typed.trim() !== sdkKey?.name}
                  helperText={typed.length > 0 && typed.trim() !== sdkKey?.name ? t('dashboard.settings.nameDoesNotMatch') : ' '}
                  inputProps={{ autoComplete: 'off', spellCheck: false }}
                />
              </Box>
            </>
          ) : (
            <Alert severity="info">{t('dashboard.settings.releasedAppsNotice')}</Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={pending}>{t('dashboard.settings.cancel')}</Button>
        <Button
          color="error"
          variant="contained"
          disabled={pending || blocked}
          onClick={async () => {
            setError(undefined);
            try { await onConfirm(sdkKey!); setTyped(''); } catch (cause) { setError(message(cause)); }
          }}
        >
          {pending ? (language === 'de' ? 'Wird widerrufen …' : 'Revoking…') : t('dashboard.settings.revokeKey')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
