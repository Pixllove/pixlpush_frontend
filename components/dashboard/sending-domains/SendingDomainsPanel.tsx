'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AddRounded, DeleteOutline } from '@mui/icons-material';
import {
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
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import DnsOutlined from '@mui/icons-material/DnsOutlined';
import EmptyState from '../EmptyState';
import { Toast } from '@/components/auth/AuthFeedback';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useEmailSettings } from '@/hooks/projects/use-project-settings';
import { projectKeys } from '@/lib/projects/api';
import { activateSendingDomain, checkDns, completeProviderConnection, deleteSendingDomain, listSendingDomains } from '@/lib/sending-domains/api';
import { domainErrorMessage, errorCode, isConnectionCode, messageForCode } from '@/lib/sending-domains/errors';
import type { SendingDomain } from '@/types/sending-domain';
import AddDomainDialog from './AddDomainDialog';
import { consumeCallbackParams, takeConnection } from './connection';
import DnsSetupDialog from './DnsSetupDialog';
import DomainAnalysisDialog from './DomainAnalysisDialog';
import DomainStatusBadge from './DomainStatusBadge';
import CustomDomainDialog from './CustomDomainDialog';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const MANAGE_ROLES = ['owner', 'admin'];
/** Statuses where the domain still needs a connection choice. */
const NEEDS_CONNECTION = ['not_configured', 'analyzing', 'provider_selection', 'connection_pending', 'connection_failed'];

type DialogState =
  | { kind: 'none' }
  | { kind: 'add' }
  | { kind: 'analyze'; domain: SendingDomain }
  | { kind: 'dns'; domainId: string }
  | { kind: 'custom'; domain: SendingDomain }
  | { kind: 'delete'; domain: SendingDomain };

type ToastState = { message: string; severity: 'success' | 'error' | 'info' } | null;

/** Sending domains of the active Project (several per Project). */
export default function SendingDomainsPanel() {
  const { t, language } = useTranslation();
  const { active } = useActiveProject();
  const projectId = active?.id;
  const canManage = Boolean(active && MANAGE_ROLES.includes(active.role));
  const queryClient = useQueryClient();
  const listKey = ['projects', 'sending-domains', projectId];
  const [callbackRefreshDomainId, setCallbackRefreshDomainId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: listKey,
    queryFn: () => listSendingDomains(projectId!),
    enabled: Boolean(projectId),
    // OAuth providers can finish their DNS write asynchronously. Refresh only
    // this callback's domain while the backend still reports connection_pending.
    refetchInterval: callbackRefreshDomainId ? 3_000 : false,
  });

  useEffect(() => {
    if (!callbackRefreshDomainId) return;
    const domain = list.data?.find((item) => item.id === callbackRefreshDomainId);
    if (domain && domain.providerStatus !== 'connection_pending') setCallbackRefreshDomainId(null);
  }, [callbackRefreshDomainId, list.data]);

  useEffect(() => {
    if (!callbackRefreshDomainId) return;
    const timeout = window.setTimeout(() => setCallbackRefreshDomainId(null), 60_000);
    return () => window.clearTimeout(timeout);
  }, [callbackRefreshDomainId]);

  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [toast, setToast] = useState<ToastState>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // The Project sends from one domain at a time: the one its sender address is on.
  const activeDomain = useEmailSettings(projectId).query.data?.sendingDomain ?? null;

  // The sender can change with any domain action (the first verified domain becomes it), so both reload.
  const reload = () => {
    if (projectId) void queryClient.invalidateQueries({ queryKey: projectKeys.setting(projectId, 'email') });
    return queryClient.invalidateQueries({ queryKey: ['projects', 'sending-domains', projectId] });
  };

  // Back from the provider: finish the connection once, for this Project only.
  const handledCallback = useRef(false);
  useEffect(() => {
    if (!projectId || handledCallback.current) return;
    const params = consumeCallbackParams();
    if (!params) return;
    handledCallback.current = true;
    const pending = takeConnection();
    if (!pending || pending.projectId !== projectId) {
      setToast({ message: domainErrorMessage({ code: 'PROVIDER_STATE_INVALID' }), severity: 'error' });
      return;
    }
    completeProviderConnection(projectId, pending.domainId, pending.provider, params)
      .then((domain) => {
        queryClient.setQueryData<SendingDomain[]>(listKey, (current = []) => {
          const exists = current.some((item) => item.id === domain.id);
          return exists ? current.map((item) => item.id === domain.id ? domain : item) : [domain, ...current];
        });
        queryClient.setQueryData(['projects', 'sending-domains', projectId, domain.id], domain);
        setCallbackRefreshDomainId(domain.providerStatus === 'connection_pending' ? domain.id : null);
        setToast({ message: `${domain.domain} is connected. We are checking the DNS records now.`, severity: 'success' });
        setDialog({ kind: 'dns', domainId: domain.id });
      })
      .catch((e) =>
        setToast({ message: domainErrorMessage(e), severity: errorCode(e) === 'PROVIDER_CONNECTION_CANCELLED' ? 'info' : 'error' }),
      )
      .finally(reload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, queryClient]);

  const checkStatus = async (domain: SendingDomain) => {
    trackNamedWebsiteEvent('sending_domain_check_started', { status: domain.status });
    setRowBusy(domain.id);
    try {
      const updated = await checkDns(projectId!, domain.id);
      trackNamedWebsiteEvent('sending_domain_check_succeeded', { result: updated.status === 'verified' ? 'verified' : 'checked' });
      setToast(
        updated.status === 'verified'
          ? { message: `${updated.domain}: Domain authenticated and ready to send.`, severity: 'success' }
          : isConnectionCode(updated.lastError)
            ? { message: `${updated.domain}: ${messageForCode(updated.lastError)}`, severity: 'info' }
            : { message: `${updated.domain}: DNS checked. Open the records for details.`, severity: 'info' },
      );
    } catch (e) {
      trackNamedWebsiteEvent('sending_domain_check_failed', { error_category: analyticsErrorCategory(e) });
      setToast({ message: domainErrorMessage(e), severity: 'error' });
    } finally {
      setRowBusy(null);
      reload();
    }
  };

  const sendFrom = async (domain: SendingDomain) => {
    trackNamedWebsiteEvent('sending_domain_activation_started', { status: domain.status });
    setRowBusy(domain.id);
    try {
      await activateSendingDomain(projectId!, domain.id);
      trackNamedWebsiteEvent('sending_domain_activation_succeeded');
      setToast({ message: `Email is now sent from ${domain.senderEmail ?? domain.domain}.`, severity: 'success' });
    } catch (e) {
      trackNamedWebsiteEvent('sending_domain_activation_failed', { error_category: analyticsErrorCategory(e) });
      setToast({ message: domainErrorMessage(e), severity: 'error' });
    } finally {
      setRowBusy(null);
      reload();
    }
  };

  const resolve = (domain: SendingDomain) =>
    setDialog(NEEDS_CONNECTION.includes(domain.status) || !domain.dnsRecords.length ? { kind: 'analyze', domain } : { kind: 'dns', domainId: domain.id });

  const confirmDelete = async (domain: SendingDomain) => {
    trackNamedWebsiteEvent('sending_domain_remove_started', { status: domain.status });
    setRowBusy(domain.id);
    setDeleteError(null);
    try {
      await deleteSendingDomain(projectId!, domain.id);
      trackNamedWebsiteEvent('sending_domain_remove_succeeded');
      setDialog({ kind: 'none' });
      setToast({ message: `${domain.domain} was removed.`, severity: 'success' });
    } catch (e) {
      trackNamedWebsiteEvent('sending_domain_remove_failed', { error_category: analyticsErrorCategory(e) });
      setDeleteError(domainErrorMessage(e));
    } finally {
      setRowBusy(null);
      reload();
    }
  };

  // Shaped like the page it stands in for, so nothing jumps when the Project arrives.
  if (!projectId) return <Stack gap={2.5}><Skeleton variant="rounded" height={44} /><Skeleton variant="rounded" height={172} /></Stack>;

  return (
    <Stack gap={2.5}>
      {!canManage && <Alert severity="info">Nur Projekteigentümer und Administratoren können Versanddomains hinzufügen oder ändern.</Alert>}

      {Array.isArray(list.data) && list.data.some((d) => d.status === 'verification_failed' && isConnectionCode(d.lastError)) && (
        <Alert severity="warning">
            Deine DNS-Einträge sind korrekt, aber die PixlPush-E-Mail-Zustellung ist noch nicht bereit. Bitte versuche es später erneut.
        </Alert>
      )}

      <Card className="saas-card" sx={{ p: 0, overflow: 'hidden' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1.5} sx={{ p: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box>
            <Typography variant="h3">{t('dashboard.settings.sendingDomains')}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.sendingDomainsDescription')}</Typography>
          </Box>
          {canManage && <Button variant="contained" startIcon={<AddRounded />} onClick={() => { trackNamedWebsiteEvent('sending_domain_add_dialog_opened'); setDialog({ kind: 'add' }); }} sx={{ alignSelf: 'flex-start' }}>{t('dashboard.settings.addDomain')}</Button>}
        </Stack>

        {list.isPending && <Box sx={{ p: 2 }} role="status" aria-label={t('dashboard.settings.loading')}>
          {[0, 1, 2].map((i) => <Skeleton key={i} height={40} />)}
        </Box>}

        {list.isError && <Box sx={{ p: 2 }}><Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { trackNamedWebsiteEvent('sending_domains_retry_clicked'); void list.refetch(); }}>{t('dashboard.settings.retry')}</Button>}>{domainErrorMessage(list.error)}</Alert></Box>}

        {list.data && list.data.length === 0 && <Box sx={{ p: 2 }}><EmptyState size="compact" icon={<DnsOutlined />} title={t('dashboard.settings.noSendingDomains')} description={t('dashboard.settings.noSendingDomainsDescription')} action={canManage ? { label: t('dashboard.settings.addDomain'), onClick: () => { trackNamedWebsiteEvent('sending_domain_add_dialog_opened'); setDialog({ kind: 'add' }); } } : undefined} /></Box>}

        {list.data && list.data.length > 0 && <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ tableLayout: 'fixed', minWidth: 980 }}>
            <TableHead><TableRow><TableCell sx={{ width: '24%', color: 'text.secondary', fontSize: "var(--fs-12)" }}>Domain</TableCell><TableCell sx={{ width: '24%', color: 'text.secondary', fontSize: "var(--fs-12)" }}>{t('dashboard.settings.domainStatus')}</TableCell><TableCell sx={{ width: '24%', color: 'text.secondary', fontSize: "var(--fs-12)" }}>{t('dashboard.settings.action')}</TableCell><TableCell sx={{ width: '24%', color: 'text.secondary', fontSize: "var(--fs-12)" }}>{t('dashboard.settings.domainAlignment')}</TableCell><TableCell sx={{ width: 56 }} align="right" /></TableRow></TableHead>
            <TableBody>
              {list.data.map((domain) => <TableRow key={domain.id} data-testid={`domain-row-${domain.domain}`}>
                <TableCell sx={{ verticalAlign: 'middle' }}><Typography fontWeight={600} color="text.secondary" noWrap>{domain.domain}</Typography></TableCell>
                <TableCell sx={{ verticalAlign: 'middle' }}><Stack direction="row" gap={0.5} flexWrap="wrap"><DomainStatusBadge status={domain.status} lastError={domain.lastError} />{domain.providerStatus === 'connected' && domain.status !== 'verified' && <Chip size="small" color="success" variant="outlined" label={language === 'de' ? 'Provider verbunden' : 'Provider connected'} />}{domain.status === 'verified' && domain.domain === activeDomain && <Chip size="small" variant="outlined" label={t('dashboard.settings.sendingFromDomain')} />}</Stack></TableCell>
                <TableCell sx={{ verticalAlign: 'middle' }}><Stack direction="row" gap={0.5} flexWrap="wrap" alignItems="center">{rowBusy === domain.id && <CircularProgress size={18} />}{canManage && domain.dnsRecords.length > 0 && <Button variant="contained" disableElevation sx={{ px: 1.2, minWidth: 0, mr: 1, backgroundColor: 'action.hover', color: 'primary.main', '&:hover': { backgroundColor: 'action.selected' } }} size="small" onClick={() => void checkStatus(domain)} disabled={rowBusy !== null}>{t('dashboard.settings.checkStatus')}</Button>}{canManage && domain.status === 'verified' && domain.domain !== activeDomain && <Button variant="contained" disableElevation sx={{ px: 1.2, minWidth: 0, mr: 1, backgroundColor: 'action.hover', color: 'primary.main', '&:hover': { backgroundColor: 'action.selected' } }} size="small" onClick={() => void sendFrom(domain)} disabled={rowBusy !== null}>{t('dashboard.settings.useForSending')}</Button>}{canManage && domain.status !== 'verified' && domain.dnsRecords.length === 0 && <Button variant="contained" disableElevation sx={{ px: 1.2, minWidth: 0, mr: 1, backgroundColor: 'action.hover', color: 'primary.main', '&:hover': { backgroundColor: 'action.selected' } }} size="small" onClick={() => { trackNamedWebsiteEvent('sending_domain_resolution_started', { status: domain.status }); resolve(domain); }} disabled={rowBusy !== null}>{t('dashboard.settings.resolve')}</Button>}{domain.dnsRecords.length > 0 && <Button variant="contained" disableElevation sx={{ px: 1.2, minWidth: 0, mr: 1, backgroundColor: 'action.hover', color: 'primary.main', '&:hover': { backgroundColor: 'action.selected' } }} size="small" onClick={() => { trackNamedWebsiteEvent('sending_domain_dns_opened'); setDialog({ kind: 'dns', domainId: domain.id }); }}>{t('dashboard.settings.viewDnsRecords')}</Button>}</Stack></TableCell>
                <TableCell sx={{ verticalAlign: 'middle' }}><Button variant="contained" disableElevation size="small" disabled={!canManage} onClick={() => { trackNamedWebsiteEvent('sending_domain_custom_dialog_opened'); setDialog({ kind: 'custom', domain }); }} sx={{ whiteSpace: 'nowrap', px: 1.2, minWidth: 0, backgroundColor: 'action.hover', color: 'text.secondary', '&:hover': { backgroundColor: 'action.selected' } }}>{t('dashboard.settings.addCustomDomain')}</Button></TableCell>
                <TableCell align="right">{canManage && <IconButton aria-label={t('dashboard.settings.remove')} color="error" onClick={() => { trackNamedWebsiteEvent('sending_domain_remove_dialog_opened'); setDeleteError(null); setDialog({ kind: 'delete', domain }); }} disabled={rowBusy !== null} size="small"><DeleteOutline fontSize="small" /></IconButton>}</TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
        </Box>}
      </Card>

      <AddDomainDialog
        open={dialog.kind === 'add'}
        projectId={projectId}
        onClose={() => setDialog({ kind: 'none' })}
        onCreated={(domain) => {
          reload();
          setDialog({ kind: 'analyze', domain });
        }}
      />

      {dialog.kind === 'analyze' && (
        <DomainAnalysisDialog
          projectId={projectId}
          domain={dialog.domain}
          onClose={() => setDialog({ kind: 'none' })}
          onChanged={reload}
          onManual={(domain) => setDialog({ kind: 'dns', domainId: domain.id })}
        />
      )}

      {dialog.kind === 'dns' && (
        <DnsSetupDialog
          projectId={projectId}
          domainId={dialog.domainId}
          onClose={() => setDialog({ kind: 'none' })}
          onChanged={reload}
          onRetryAutomatic={(domain) => setDialog({ kind: 'analyze', domain })}
        />
      )}

      {dialog.kind === 'custom' && (
        <CustomDomainDialog
          open
          domain={dialog.domain.domain}
          onClose={() => setDialog({ kind: 'none' })}
          onAdd={() => {
            setDialog({ kind: 'none' });
            setToast({ message: 'Custom domain alignment needs its provider API connection before it can be saved.', severity: 'info' });
          }}
        />
      )}

      {dialog.kind === 'delete' && (
        <Dialog open onClose={rowBusy ? undefined : () => setDialog({ kind: 'none' })}>
          <DialogTitle>{t('dashboard.settings.remove')} {dialog.domain.domain}?</DialogTitle>
          <DialogContent>
            {deleteError && <Alert severity="error" sx={{ mb: 1.5 }}>{deleteError}</Alert>}
            <Typography>Von dieser Domain kann erst wieder gesendet werden, wenn du sie erneut hinzufügst und authentifizierst.</Typography>
          </DialogContent>
          <DialogActions>
            <Button data-firebase-ignore="true" onClick={() => { if (dialog.kind === 'delete') trackNamedWebsiteEvent('sending_domain_remove_cancelled'); setDialog({ kind: 'none' }); }} disabled={rowBusy !== null}>{t('dashboard.settings.cancel')}</Button>
            <Button color="error" variant="contained" onClick={() => confirmDelete(dialog.domain)} disabled={rowBusy !== null}>{t('dashboard.settings.remove')} Domain</Button>
          </DialogActions>
        </Dialog>
      )}

      <Toast message={toast?.message ?? null} severity={toast?.severity} onClose={() => setToast(null)} />
    </Stack>
  );
}
