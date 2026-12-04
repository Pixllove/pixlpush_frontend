'use client';

import { formatUserDateTime } from '@/lib/timezone';
import { useEffect, useRef, useState } from 'react';
import NextLink from 'next/link';
import { ArrowBackRounded, CallMadeRounded, CallReceivedRounded, CheckCircleRounded, LockRounded, PauseCircleRounded } from '@mui/icons-material';
import { Alert, Box, Button, Card, Chip, CircularProgress, FormControlLabel, Grid, Link, Stack, Switch, Tab, Tabs, TextField, Typography } from '@mui/material';
import { integrationById, integrationStatus } from '@/components/integrations/registry';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useIntegration } from '@/hooks/projects/use-project-settings';
import { integrationsApi } from '@/lib/projects/api';
import SettingsStatus from './SettingsStatus';
import SidePanel from './SidePanel';
import type { ApiError } from '@/types/auth';
import type { IntegrationProvider } from '@/types/project';
import { analyticsErrorCategory, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const CONFIG_ROLES = ['owner', 'admin', 'developer'];

/** Same-origin channel the sign-in tab uses to hand the CRM's answer back to the tab that opened it. */
const OAUTH_CHANNEL = 'pixlpush-integration-oauth';
type OauthReturn = { provider: IntegrationProvider; code: string | null; state: string | null; denied: string | null; reason: string | null };

/** "just now", "3 minutes ago", "2 hours ago". */
function timeAgo(date: string | Date, language: 'en' | 'de') {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return language === 'de' ? 'gerade eben' : 'just now';
  const rtf = new Intl.RelativeTimeFormat(language === 'de' ? 'de-DE' : 'en-US', { numeric: 'auto' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  if (minutes < 24 * 60) return rtf.format(-Math.round(minutes / 60), 'hour');
  return formatUserDateTime(date);
}

/**
 * The page of every integration (HubSpot, Salesforce, Pipedrive, ...): connect
 * (sign-in or manual credentials) and two-way sync status for the active Project.
 * What differs per integration comes from components/integrations/registry.tsx.
 */
export default function IntegrationPanel({ provider }: { provider: IntegrationProvider }) {
  const crm = integrationById(provider);
  const { language, t } = useTranslation();
  const copy = (key: string, variables?: Record<string, string | number>) => t(`dashboard.integrationDetail.${provider}.${key}`, variables);
  const common = (key: string, variables?: Record<string, string | number>) => t(`dashboard.integrationDetail.common.${key}`, variables);
  const crmName = copy('name');
  const crmCategory = copy('category');
  const fields = crm.manual.fields.map((field) => ({
    ...field,
    label: copy(`fields.${field.key}.label`),
    placeholder: copy(`fields.${field.key}.placeholder`),
  }));
  const localizedNotes = crm.notes.map((_, index) => copy(`notes.${index}`));
  const localizedAuthLabels = (authType: string) => t(`dashboard.integrationDetail.${provider}.auth.${authType}`) === `dashboard.integrationDetail.${provider}.auth.${authType}`
    ? common('connectedFallback')
    : t(`dashboard.integrationDetail.${provider}.auth.${authType}`);
  const { active } = useActiveProject();
  const { query, connect, setSyncEnabled, syncNow, disconnect, oauthCallback } = useIntegration(active?.id, provider);
  const settings = query.data;
  const oauthAvailable = Boolean(settings?.oauthAvailable);
  /** Chosen tab; until the user picks one, sign-in when it is available, manual otherwise. */
  const [tab, setTab] = useState<'oauth' | 'manual'>();
  const manual = (tab ?? (oauthAvailable ? 'oauth' : 'manual')) === 'manual';
  const [redirecting, setRedirecting] = useState(false);
  /** Code from an install started in the CRM's marketplace, waiting for the user to pick the Project. */
  const [marketplaceCode, setMarketplaceCode] = useState<string>();
  const [form, setForm] = useState<Record<string, string>>({});
  const [replacing, setReplacing] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [error, setError] = useState<string>();
  const canEdit = Boolean(active && CONFIG_ROLES.includes(active.role));
  const syncing = Boolean(settings?.connected && settings.syncing && settings.syncEnabled);

  const run = async (action: () => Promise<unknown>) => {
    setError(undefined);
    try { await action(); } catch (cause) { setError((cause as ApiError).message); }
  };

  const { mutateAsync: finishOauth } = oauthCallback;
  const handleReturn = ({ code, state, denied, reason }: OauthReturn) => {
    if (denied) {
      // The CRM's own explanation (e.g. app not available in this org) beats a generic "not approved".
      const why = denied === 'access_denied' && !reason ? 'access was not approved.' : (reason ?? denied).replace(/\+/g, ' ');
      setError(`${crmName} was not connected: ${why}`);
      return;
    }
    if (code && state) void run(async () => {
      try {
        await finishOauth({ code, state });
        trackWebsiteEvent('integration_connection_succeeded', { provider, method: 'oauth' });
        setReplacing(false);
      } catch (cause) {
        trackWebsiteEvent('integration_connection_failed', { provider, method: 'oauth', error_category: analyticsErrorCategory(cause) });
        throw cause;
      }
    });
    else if (code) setMarketplaceCode(code);
  };

  // Back from the CRM's consent page: ?code&state (approved) or ?error (cancelled). Handled once.
  // If a PixlPush tab started the sign-in (see startOauth) it takes the result and this tab closes;
  // with no answer (popup was blocked, or the install started in the CRM's marketplace) it is finished here.
  const handledReturn = useRef(false);
  // Latest handler without re-running the effect: the return is handled once anyway.
  const handleReturnRef = useRef(handleReturn);
  handleReturnRef.current = handleReturn;
  useEffect(() => {
    if (!active?.id || handledReturn.current) return;
    const params = new URLSearchParams(window.location.search);
    const result: OauthReturn = { provider, code: params.get('code'), state: params.get('state'), denied: params.get('error'), reason: params.get('error_description') };
    if (!result.code && !result.denied) return;
    handledReturn.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    const channel = new BroadcastChannel(OAUTH_CHANNEL);
    const fallback = setTimeout(() => { channel.close(); handleReturnRef.current(result); }, 1500);
    channel.onmessage = (event) => {
      if (event.data?.ack !== provider) return;
      clearTimeout(fallback);
      channel.close();
      window.close();
    };
    channel.postMessage(result);
  }, [active?.id, provider]);

  // This tab waits for the sign-in result while the consent page is open in the other tab.
  const listener = useRef<BroadcastChannel>();
  useEffect(() => () => listener.current?.close(), []);
  const awaitReturn = () => {
    listener.current?.close();
    const channel = new BroadcastChannel(OAUTH_CHANNEL);
    listener.current = channel;
    channel.onmessage = (event) => {
      const result = event.data as OauthReturn;
      if (result?.provider !== provider) return;
      channel.postMessage({ ack: provider });
      channel.close();
      listener.current = undefined;
      window.focus();
      handleReturn(result);
    };
  };

  // Opens the consent page in a new tab. The tab must open synchronously on click (before the await)
  // or popup blockers stop it. After approval that tab hands the result back here and closes.
  const startOauth = () => {
    const tab = window.open('', '_blank');
    if (tab) {
      tab.opener = null;
      awaitReturn();
    }
    return run(async () => {
      trackWebsiteEvent('integration_connection_started', { provider, method: 'oauth' });
      setRedirecting(true);
      try {
        const { url } = await integrationsApi.oauthStart(active!.id, provider);
        trackWebsiteEvent('integration_connection_succeeded', { provider, method: 'oauth_redirect_started' });
        if (tab) tab.location.href = url;
        else window.location.assign(url); // popup blocked: fall back to same tab
      } catch (cause) {
        trackWebsiteEvent('integration_connection_failed', { provider, method: 'oauth', error_category: analyticsErrorCategory(cause) });
        tab?.close();
        listener.current?.close();
        throw cause;
      } finally {
        setRedirecting(false);
      }
    });
  };
  const reset = () => { setForm({}); setReplacing(false); };
  const submit = () => run(async () => {
    trackWebsiteEvent('integration_connection_started', { provider, method: 'manual' });
    try {
      await connect.mutateAsync(Object.fromEntries(fields.map((f) => [f.key, (form[f.key] ?? '').trim()])));
      trackWebsiteEvent('integration_connection_succeeded', { provider, method: 'manual' });
      reset();
    } catch (cause) {
      trackWebsiteEvent('integration_connection_failed', { provider, method: 'manual', error_category: analyticsErrorCategory(cause) });
      throw cause;
    }
  });
  const confirmDisconnect = () => run(async () => {
    try {
      await disconnect.mutateAsync();
      trackWebsiteEvent('integration_disconnection_succeeded', { provider });
      setDisconnectOpen(false);
    } catch (cause) {
      trackWebsiteEvent('integration_disconnection_failed', { provider, error_category: analyticsErrorCategory(cause) });
      throw cause;
    }
  });
  const syncNowAction = () => run(async () => {
    trackWebsiteEvent('integration_sync_started', { provider });
    try {
      await syncNow.mutateAsync();
      trackWebsiteEvent('integration_sync_succeeded', { provider });
    } catch (cause) {
      trackWebsiteEvent('integration_sync_failed', { provider, error_category: analyticsErrorCategory(cause) });
      throw cause;
    }
  });

  const busy = !canEdit || connect.isPending;
  const ready = fields.every((f) => (form[f.key] ?? '').trim().length >= f.minLength);
  const submitButton = (
    <Button type="submit" variant="contained" disabled={busy || !ready} sx={{ whiteSpace: 'nowrap', alignSelf: 'flex-start' }}>
      {connect.isPending ? common('checking') : common('connect')}
    </Button>
  );
  const inputs = fields.map((f) => (
    <TextField
      key={f.key}
      size="small"
      fullWidth
      type={f.secret ? 'password' : 'text'}
      label={f.label}
      placeholder={f.placeholder}
      value={form[f.key] ?? ''}
      onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
      disabled={busy}
      autoComplete="off"
    />
  ));
  const { Guide, help } = crm.manual;
  const manualForm = (
    <Guide pasteStep={(
      <Stack gap={1.25} component="form" onSubmit={(e) => { e.preventDefault(); if (ready) void submit(); }}>
        {fields.length === 1
          ? <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>{inputs}{submitButton}</Stack>
          : <>{inputs}{submitButton}</>}
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {common('encrypted', { subject: fields.length > 1 ? common('theseValues') : common('thisValue'), object: fields.length > 1 ? common('theseValues') : common('thisValue') })}
          {help && <>{' '}<Link href={help.href} target="_blank" rel="noopener noreferrer">{copy('help')}</Link></>}
        </Typography>
      </Stack>
    )} />
  );

  const connectCard = (
    <Card className="saas-card">
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography fontWeight={700} fontSize="var(--fs-14)">{settings?.connected ? common('reconnect', { name: crmName }) : common('connectWith', { name: crmName })}</Typography>
        {replacing && <Button onClick={reset}>{common('cancel')}</Button>}
      </Stack>
      {/* Both ways to connect, for every integration. */}
      <Tabs value={manual ? 'manual' : 'oauth'} onChange={(_, v) => setTab(v)} sx={{ mt: 1, mb: 2, borderBottom: '1px solid #eeeaf3' }}>
        <Tab value="oauth" label={common('signInWith', { name: crmName })} />
        <Tab value="manual" label={copy('manualTab')} />
      </Tabs>
      {!manual ? (
        <Stack gap={1.5} alignItems="flex-start">
          {!oauthAvailable && (
            <Alert severity="info" sx={{ width: '100%' }} action={<Button color="inherit" size="small" onClick={() => setTab('manual')}>{common('connectManually')}</Button>}>
              {common('signInUnavailable', { name: crmName })}
            </Alert>
          )}
          {settings?.oauthSetupUrl && crm.signIn.setup && (
            <Alert severity="info" sx={{ width: '100%' }} action={<Button color="inherit" size="small" href={settings.oauthSetupUrl} target="_blank" rel="noopener noreferrer">{common('install')}</Button>}>
              {copy('setup')}
            </Alert>
          )}
          <Typography color="text.secondary" fontSize="var(--fs-12)">{copy('signIn')}</Typography>
          <Button variant="contained" disabled={!oauthAvailable || !canEdit || redirecting || oauthCallback.isPending} onClick={startOauth}>
            {oauthCallback.isPending ? common('connecting') : redirecting ? common('opening', { name: crmName }) : common('connectWith', { name: crmName })}
          </Button>
        </Stack>
      ) : (
        <>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {copy('manualIntro')}
          </Typography>
          {manualForm}
        </>
      )}
    </Card>
  );

  const statusCard = settings?.connected && (
    <Card className="saas-card">
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'flex-start' }} gap={1.5}>
        <Box sx={{ flex: 1 }}>
          <Typography fontWeight={700} fontSize="var(--fs-14)">{common('connectedTo', { name: crmName })}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.25 }}>
            {copy('account', { label: settings.accountLabel })} · {localizedAuthLabels(settings.authType)}
          </Typography>
        </Box>
        <Button variant="outlined" disabled={!canEdit || !settings.syncEnabled || syncing || syncNow.isPending} onClick={syncNowAction}>{common('syncNow')}</Button>
      </Stack>

      <Stack direction="row" alignItems="center" gap={1.25} sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: syncing ? '#f4effc' : settings.syncEnabled ? '#eefaf3' : '#f5f4f7' }}>
        {syncing ? <CircularProgress size={18} thickness={5} /> : settings.syncEnabled ? <CheckCircleRounded sx={{ color: '#15965e', fontSize: 20 }} /> : <PauseCircleRounded sx={{ color: 'text.secondary', fontSize: 20 }} />}
        <Box>
          <Typography fontWeight={600} fontSize="var(--fs-13)">
            {syncing ? (settings.lastSyncedAt ? common('checkingChanges') : common('bringingIn', { name: crmName, people: copy('people') })) : settings.syncEnabled ? common('upToDate') : common('automaticPaused')}
          </Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {syncing
              ? (settings.lastSyncedAt ? common('syncTakesSeconds') : common('firstSync'))
              : settings.syncEnabled
                ? common('lastChecked', { time: settings.lastSyncedAt ? timeAgo(settings.lastSyncedAt, language) : common('justNow') })
                : common('turnOnSync', { name: crmName })}
          </Typography>
        </Box>
      </Stack>

      <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
        {[
          [copy('counts.imported'), copy('counts.importedHelp'), settings.counts.created],
          [copy('counts.sent'), copy('counts.sentHelp'), settings.counts.pushed],
          [common('profilesCompleted'), common('profileHelp', { name: crmName }), settings.counts.updated],
          [common('notImported'), common('notImportedHelp'), settings.counts.skipped],
        ].map(([label, help, value]) => (
          <Grid item xs={6} md={3} key={label as string}>
            <Box sx={{ p: 1.5, height: '100%', border: '1px solid #eeeaf3', borderRadius: 2 }}>
              <Typography fontWeight={700} fontSize="var(--fs-18)">{Number(value).toLocaleString()}</Typography>
              <Typography fontWeight={600} fontSize="var(--fs-12)">{label}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-11)">{help}</Typography>
            </Box>
          </Grid>
        ))}
      </Grid>
      <Typography color="text.secondary" fontSize="var(--fs-11)" sx={{ mt: 1 }}>{common('totalsSince', { name: crmName })}</Typography>
      {settings.lastError && <Alert severity="warning" sx={{ mt: 2 }}>{settings.lastError}</Alert>}

      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5} sx={{ mt: 2, pt: 2, borderTop: '1px solid #eeeaf3' }}>
        <FormControlLabel
          sx={{ ml: 0, gap: 1 }}
          control={<Switch checked={settings.syncEnabled} disabled={!canEdit || setSyncEnabled.isPending} onChange={(_, on) => run(() => setSyncEnabled.mutateAsync(on))} />}
          label={(
            <Box>
              <Typography fontSize="var(--fs-13)" fontWeight={600}>{common('automaticSync')}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-11)">{settings.syncEnabled ? common('onEveryTwoMinutes') : common('offNoSync')}</Typography>
            </Box>
          )}
        />
        <Stack direction="row" gap={1}>
          {!replacing && <Button variant="outlined" disabled={!canEdit} onClick={() => setReplacing(true)}>{oauthAvailable ? common('changeAccount') : common('replaceCredentials')}</Button>}
          <Button variant="outlined" color="error" disabled={!canEdit || disconnect.isPending} aria-haspopup="dialog" onClick={() => { setError(undefined); setDisconnectOpen(true); }}>{common('disconnect')}</Button>
        </Stack>
      </Stack>
    </Card>
  );

  const status = integrationStatus(settings);

  return (
    <Stack gap={2.5}>
      <Link component={NextLink} href="/dashboard/integrations" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 'var(--fs-13)', alignSelf: 'flex-start' }}>
        <ArrowBackRounded sx={{ fontSize: 16 }} /> {common('back')}
      </Link>

      <Card className="saas-card">
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} gap={2}>
          <crm.Logo size={48} />
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              <Typography fontWeight={700} fontSize="var(--fs-16)">{crmName}</Typography>
              <Chip size="small" label={crmCategory} className="neutral-chip" />
              {status ? <SettingsStatus tone={status.tone}>{status.label === 'Needs attention' ? t('dashboard.integrations.needsAttention') : status.label === 'Paused' ? t('dashboard.integrations.paused') : t('dashboard.integrations.connected')}</SettingsStatus> : <Chip size="small" variant="outlined" label={common('notConnected')} />}
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>{copy('intro')}</Typography>
          </Box>
        </Stack>
      </Card>

      {query.isError && <Alert severity="error">{query.error.message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(undefined)}>{error}</Alert>}
      {marketplaceCode && (
        <Alert
          severity="info"
          action={(
            <Stack direction="row" gap={1}>
              <Button color="inherit" onClick={() => setMarketplaceCode(undefined)} disabled={oauthCallback.isPending}>{common('cancel')}</Button>
              <Button
                variant="contained"
                disabled={!canEdit || oauthCallback.isPending}
                onClick={() => run(async () => { await finishOauth({ code: marketplaceCode }); setMarketplaceCode(undefined); setReplacing(false); })}
              >
                {oauthCallback.isPending ? common('connecting') : common('connect')}
              </Button>
            </Stack>
          )}
        >
          {common('finishInstall', { name: crmName, project: active?.name ?? '' })}
        </Alert>
      )}
      {!canEdit && active && <Alert severity="info">{common('permission', { name: crmName })}</Alert>}

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={8}>
          <Stack gap={2.5}>
            {query.isLoading && <Card className="saas-card"><Stack alignItems="center" sx={{ py: 3 }}><CircularProgress size={24} /></Stack></Card>}
            {statusCard}
            {settings && (!settings.connected || replacing) && connectCard}
          </Stack>
        </Grid>
        <Grid item xs={12} md={4}>
          <Stack gap={2.5}>
            <Card className="saas-card">
              <Typography fontWeight={700} fontSize="var(--fs-14)">{common('howSyncWorks')}</Typography>
              <Stack gap={1.5} sx={{ mt: 1.5 }}>
                <Stack direction="row" gap={1.25}>
                  <Box className="integration-icon" sx={{ width: 32, height: 32, flexShrink: 0 }}><CallReceivedRounded fontSize="small" /></Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)"><strong>{common('syncIn', { name: crmName })}</strong> {copy('inText')}</Typography>
                </Stack>
                <Stack direction="row" gap={1.25}>
                  <Box className="integration-icon" sx={{ width: 32, height: 32, flexShrink: 0 }}><CallMadeRounded fontSize="small" /></Box>
                  <Typography color="text.secondary" fontSize="var(--fs-12)"><strong>{common('syncOut', { name: crmName })}</strong> {copy('outText')}</Typography>
                </Stack>
              </Stack>
            </Card>
            <Card className="saas-card">
              <Typography fontWeight={700} fontSize="var(--fs-14)">{common('goodToKnow')}</Typography>
              <Box component="ul" sx={{ pl: 2.5, mb: 0, mt: 1, color: 'text.secondary', fontSize: 'var(--fs-12)', '& li': { mb: 0.5 } }}>
                {localizedNotes.map((note) => <li key={note}>{note}</li>)}
                <li>{common('newRecordsCount', { name: crmName })}</li>
                <li>{common('nothingDeleted')}</li>
              </Box>
            </Card>
            <Alert severity="info" icon={<LockRounded />}>{copy('security')}</Alert>
          </Stack>
        </Grid>
      </Grid>

      <SidePanel
        open={disconnectOpen}
        onClose={() => { if (!disconnect.isPending) setDisconnectOpen(false); }}
        eyebrow={common('integration', { name: crmName })}
        title={common('disconnectQuestion', { name: crmName })}
        label={common('confirmDisconnect', { name: crmName })}
        closeLabel={common('closeDisconnect')}
        footer={(
          <>
            <Button onClick={() => setDisconnectOpen(false)} disabled={disconnect.isPending}>{common('cancel')}</Button>
            <Button color="error" variant="contained" onClick={confirmDisconnect} disabled={disconnect.isPending}>
              {disconnect.isPending ? common('disconnecting') : common('disconnect')}
            </Button>
          </>
        )}
      >
        <Typography color="text.secondary" fontSize="var(--fs-13)">
          {common('disconnectDescription', { name: crmName })}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
      </SidePanel>
    </Stack>
  );
}
