'use client';

import { formatUserDateTime } from '@/lib/timezone';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { ProjectPlatform } from '@/types/project';
import { toggleProjectPlatform } from '@/lib/project-platforms';
import { Apple as AppleIcon, ExpandMoreRounded, CheckCircleRounded, CloudUploadRounded, LanguageRounded, PhoneIphoneRounded, ErrorOutlineRounded, LockRounded, RadioButtonUncheckedRounded } from '@mui/icons-material';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Divider, ButtonBase, Card, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useApnsSettings, useFirebaseSettings } from '@/hooks/projects/use-project-settings';
import ApnsConnectDialog from './ApnsConnectDialog';
import FileDropZone from './FileDropZone';
import { aiApi } from '@/lib/projects/ai';
import SettingsStatus from './SettingsStatus';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const CONFIG_ROLES = ['owner', 'admin', 'developer'];

/** Firebase / FCM connection of the active Project. Every Project has its own. */
export default function FirebasePanel() {
  const { language, t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { active } = useActiveProject();
  const { query, upload, verify, disconnect, platforms: savePlatforms } = useFirebaseSettings(active?.id);
  const config = query.data;
  const queryClient = useQueryClient();
  // Do not guess a platform while the first settings request is in flight.
  // A mobile default here made Firebase/APNs flash for website-only projects.
  const settingsLoaded = config !== undefined;
  const platforms: ProjectPlatform[] = config?.platforms ?? ['mobile'];
  // Choices stay a draft until saved, but the setup sections follow the draft
  // so selecting Mobile immediately reveals Firebase configuration.
  const [draft, setDraft] = useState<{ projectId: string; platforms: ProjectPlatform[] } | null>(null);
  const [saved, setSaved] = useState(false);
  // Keep unsaved choices scoped to their project when the workspace switches.
  const currentDraft = active?.id && draft?.projectId === active.id ? draft.platforms : null;
  const selection = currentDraft ?? platforms;
  const hasWeb = selection.includes('web');
  const hasMobile = selection.includes('mobile');
  const dirty = currentDraft !== null && [...currentDraft].sort().join() !== [...platforms].sort().join();
  const togglePlatform = (id: ProjectPlatform) => {
    setSaved(false);
    if (!active?.id) return;
    trackNamedWebsiteEvent('push_platform_selection_changed', { platform: id, state: selection.includes(id) ? 'disabled' : 'enabled' });
    setDraft((current) => ({
      projectId: active.id,
      platforms: toggleProjectPlatform(current?.projectId === active.id ? current.platforms : platforms, id),
    }));
  };
  const savePlatformChoice = async () => {
    if (!currentDraft?.length) return;
    setError(undefined);
    try {
      trackNamedWebsiteEvent('push_platform_settings_submitted', { platform_count: currentDraft.length });
      await savePlatforms.mutateAsync(currentDraft);
      // Onboarding progress and the setup banner depend on this choice too.
      await queryClient.invalidateQueries({ queryKey: ['projects', active?.id] });
      setDraft(null);
      setSaved(true);
      trackNamedWebsiteEvent('push_platform_settings_succeeded', { platform_count: currentDraft.length });
    } catch (cause) { trackNamedWebsiteEvent('push_platform_settings_failed', { error_category: analyticsErrorCategory(cause) }); setError((cause as ApiError).message); }
  };

  const [open, setOpen] = useState(false);
  const [apnsOpen, setApnsOpen] = useState(false);
  const apnsActions = useApnsSettings(active?.id);
  const apns = config?.apns;
  const apnsConfigured = Boolean(apns && apns.status !== 'not_configured');
  const apnsConnected = apns?.status === 'connected';
  const [file, setFile] = useState<{ name: string; text: string; projectId?: string }>();
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();

  const canEdit = Boolean(active && CONFIG_ROLES.includes(active.role));
  const connected = config?.status === 'connected';
  const configured = Boolean(config?.firebaseProjectId);
  // Switching Firebase projects invalidates stored tokens: typed confirmation.
  const isSwitch = configured && Boolean(file?.projectId) && file?.projectId !== config?.firebaseProjectId;
  const appName = active?.name ?? 'this Project';

  const close = () => { if (open) trackNamedWebsiteEvent('firebase_connection_cancelled', { source: 'firebase_settings_dialog' }); setOpen(false); setFile(undefined); setConfirm(''); setError(undefined); };

  const pick = async (picked?: File) => {
    setError(undefined);
    if (!picked) {
      trackNamedWebsiteEvent('firebase_service_account_selection_cancelled');
      return setFile(undefined);
    }
    const text = await picked.text();
    let projectId: string | undefined;
    // Preview only; the backend does the real validation.
    try {
      const parsed = JSON.parse(text);
      projectId = parsed.project_id;
      if (!projectId) {
        trackNamedWebsiteEvent('firebase_service_account_validation_failed', { error_category: 'configuration' });
        setError(parsed.project_info
          ? language === 'de' ? 'Dies ist google-services.json (App-Konfiguration). Lade stattdessen die Service-Account-Schlüssel-JSON hoch.' : 'This is google-services.json (app config). Upload the service account key JSON instead.'
          : language === 'de' ? 'Dies ist kein Service-Account-Schlüssel. Die Datei enthält keine project_id.' : 'This is not a service account key. It has no project_id.');
      } else trackNamedWebsiteEvent('firebase_service_account_selected', { file_type: 'json', validation: 'valid' });
    } catch {
      trackNamedWebsiteEvent('firebase_service_account_validation_failed', { error_category: 'validation' });
      setError(language === 'de' ? 'Diese Datei enthält kein gültiges JSON.' : 'This file is not valid JSON.');
    }
    setFile({ name: picked.name, text, projectId });
  };

  const submit = async () => {
    if (!file) return;
    setError(undefined);
    trackNamedWebsiteEvent('firebase_connection_started', { source: configured ? 'firebase_replace_dialog' : 'firebase_settings_dialog' });
    try {
      await upload.mutateAsync({ serviceAccount: file.text, confirmFirebaseProjectId: isSwitch ? confirm.trim() : undefined });
      const interactionId = searchParams.get('interactionId');
      if (interactionId && active?.id) {
        // The secure form is the only place allowed to handle the credential.
        // The chat interaction is advanced only from the backend-confirmed
        // onboarding state after the upload succeeds.
        await aiApi.reloadInteraction(active.id, { interactionId, requestKey: crypto.randomUUID() });
        await queryClient.invalidateQueries({ queryKey: ['projects', active.id, 'onboarding'] });
        router.push('/dashboard');
      }
      trackNamedWebsiteEvent('firebase_connection_succeeded', { source: configured ? 'firebase_replace_dialog' : 'firebase_settings_dialog' });
      setOpen(false);
      setFile(undefined);
      setConfirm('');
    } catch (cause) {
      trackNamedWebsiteEvent('firebase_connection_failed', { source: configured ? 'firebase_replace_dialog' : 'firebase_settings_dialog', error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message ?? (language === 'de' ? 'Firebase konnte nicht verbunden werden. Bitte versuche es erneut.' : 'Could not connect Firebase. Please try again.'));
    }
  };

  const run = async (mutation: { mutateAsync: () => Promise<unknown> }) => {
    setError(undefined);
    try { await mutation.mutateAsync(); } catch (cause) { setError((cause as ApiError).message); }
  };

  const mobileDevices = (config?.activeTokens ?? 0) + (apns?.activeDevices ?? 0);
  const checklist: Array<[string, string, boolean]> = [
    [language === 'de' ? 'Service-Account-JSON' : 'Service account JSON', configured ? language === 'de' ? 'Hochgeladen' : 'Uploaded' : language === 'de' ? 'Erforderlich' : 'Required', configured],
    [language === 'de' ? 'Firebase Cloud Messaging API' : 'Firebase Cloud Messaging API', connected ? language === 'de' ? 'Aktiviert' : 'Enabled' : config?.status === 'error' ? language === 'de' ? 'Prüfung fehlgeschlagen' : 'Check failed' : language === 'de' ? 'Warten' : 'Waiting', connected],
    [language === 'de' ? 'Firebase-Projekt-ID' : 'Firebase project ID', config?.firebaseProjectId ?? '—', configured],
    [language === 'de' ? 'Service-Account' : 'Service account', config?.clientEmail ?? '—', configured],
    [language === 'de' ? 'Token-Synchronisierung' : 'Token sync', config?.activeTokens ? `${config.activeTokens} ${language === 'de' ? 'aktive App-Geräte' : 'active app devices'}` : language === 'de' ? 'Warten auf das Mobile-SDK' : 'Waiting for the mobile SDK', Boolean(config?.activeTokens)],
    [language === 'de' ? 'Zuletzt geprüft' : 'Last checked', config?.validatedAt ? formatUserDateTime(config.validatedAt) : '—', Boolean(config?.validatedAt)],
  ];

  return (
    <Stack gap={2.5}>
      <Box>
        <Typography variant="h3">{t('dashboard.settings.pushSetup')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.pushDescription')}</Typography>
      </Box>

      {query.isError && <Alert severity="error" action={!settingsLoaded ? <Button color="inherit" size="small" data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('firebase_settings_retry_clicked'); void query.refetch(); }}>{t('dashboard.settings.retry')}</Button> : undefined}>{query.error.message}</Alert>}
      {error && !open && <Alert severity="error">{error}</Alert>}

      {query.isPending && <Card className="saas-card" aria-label={t('dashboard.settings.loadingPush')} aria-busy="true">
        <Skeleton width="32%" height={28} />
        <Skeleton width="58%" height={22} />
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ mt: 2 }}>
          <Skeleton variant="rounded" height={88} sx={{ flex: 1 }} />
          <Skeleton variant="rounded" height={88} sx={{ flex: 1 }} />
        </Stack>
      </Card>}

      {settingsLoaded && <Card className="saas-card">
        <Typography fontWeight={600}>{t('dashboard.settings.whatUses').replace('{app}', appName)}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>{t('dashboard.settings.selectPlatforms')}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ mt: 2 }}>
          {([['web', t('dashboard.settings.websitePlatform'), t('dashboard.settings.websitePlatformDescription'), LanguageRounded], ['mobile', t('dashboard.settings.mobileApp'), t('dashboard.settings.mobilePlatformDescription'), PhoneIphoneRounded]] as const).map(([id, title, detail, Icon]) => {
            const selected = selection.includes(id);
            return (
              <ButtonBase key={id} disabled={!canEdit || savePlatforms.isPending || !config || (selected && selection.length === 1)} onClick={() => togglePlatform(id)} role="checkbox" aria-checked={selected}
                sx={{ flex: 1, justifyContent: 'flex-start', textAlign: 'left', gap: 1.5, p: 1.75, borderRadius: 2, border: '1px solid', borderColor: selected ? 'primary.main' : 'divider', bgcolor: selected ? 'rgba(99,57,214,.06)' : 'transparent' }}>
                <Icon color={selected ? 'primary' : 'disabled'} />
                <Box sx={{ flex: 1 }}>
                  <Typography fontWeight={600} fontSize="var(--fs-13)">{title}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">{detail}</Typography>
                </Box>
                {selected ? <CheckCircleRounded color="primary" /> : <RadioButtonUncheckedRounded sx={{ color: '#b6aabf' }} />}
              </ButtonBase>
            );
          })}
        </Stack>
        {saved && !dirty && <Alert severity="success" sx={{ mt: 2 }} onClose={() => setSaved(false)}>{t('dashboard.settings.settingsSaved')}</Alert>}
        {dirty && (
          <Stack direction="row" gap={1} justifyContent="flex-end" alignItems="center" sx={{ mt: 2 }}>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mr: 'auto' }}>{t('dashboard.settings.unsavedChanges')}</Typography>
            <Button disabled={savePlatforms.isPending} data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('push_platform_settings_cancelled', { platform_count: currentDraft?.length ?? 0 }); setDraft(null); }}>{t('dashboard.settings.cancel')}</Button>
            <Button variant="contained" disabled={!currentDraft?.length || savePlatforms.isPending} onClick={savePlatformChoice}>{savePlatforms.isPending ? t('dashboard.settings.saving') : t('dashboard.settings.saveSettings')}</Button>
          </Stack>
        )}
      </Card>}

      {settingsLoaded && hasWeb && <Card className="settings-hero-card">
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
          <Box className="settings-large-icon"><LanguageRounded /></Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontWeight={600}>{t('dashboard.settings.websitePush')}</Typography>
              {config && <SettingsStatus tone={config.webPush?.activeBrowsers ? 'success' : 'neutral'}>{config.webPush?.activeBrowsers ? t('dashboard.settings.active') : config.webPush?.enabled ? t('dashboard.settings.ready') : t('dashboard.settings.waitingWebSdk')}</SettingsStatus>}
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .6 }}>
              {config?.webPush?.activeBrowsers
                ? `${config.webPush.activeBrowsers} ${language === 'de' ? 'registrierte Browser' : `subscribed browser${config.webPush.activeBrowsers === 1 ? '' : 's'}`}. ${language === 'de' ? 'Push-Kampagnen und Journeys erreichen sie automatisch.' : 'Push campaigns and journeys reach them automatically.'}`
                : language === 'de' ? 'Hier muss nichts konfiguriert werden. Installiere @pixlpush/web mit deinem SDK-Schlüssel, stelle pixlpush-sw.js auf deiner Website bereit und rufe PixlPush.requestPushPermission() über eine Schaltfläche auf.' : 'Nothing to configure here. Install @pixlpush/web with your SDK key, serve pixlpush-sw.js from your site, and call PixlPush.requestPushPermission() from a button.'}
            </Typography>
          </Box>
          <Button href="/dashboard/integrations/web/quickstart" variant="outlined" size="small" sx={{ whiteSpace: 'nowrap', alignSelf: { xs: 'flex-start', sm: 'center' } }}>{t('dashboard.settings.webSdk')}</Button>
        </Stack>
      </Card>}

      {settingsLoaded && hasMobile && <>
      {hasWeb && <Divider />}
      <Card className="settings-hero-card">
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
          <Box className="settings-large-icon"><PhoneIphoneRounded /></Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontWeight={600}>{t('dashboard.settings.mobileApps')}</Typography>
              {config && <SettingsStatus tone={mobileDevices ? 'success' : 'neutral'}>{mobileDevices ? t('dashboard.settings.active') : connected || apnsConnected ? t('dashboard.settings.ready') : t('dashboard.settings.waitingSetup')}</SettingsStatus>}
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .6 }}>
              {mobileDevices
                ? `${mobileDevices} ${language === 'de' ? 'App-Gerät' : `app device${mobileDevices === 1 ? '' : 's'}`} ${language === 'de' ? 'registriert. Push-Kampagnen und Journeys erreichen sie automatisch.' : 'registered. Push campaigns and journeys reach them automatically.'}`
                : language === 'de' ? 'Verbinde Firebase (Android und iOS) oder einen APNs-Schlüssel, wenn deine iOS-App Firebase nicht verwendet. Du kannst beides nutzen.' : 'Connect Firebase (Android and iOS), or an APNs key if your iOS app does not use Firebase. You can use both.'}
            </Typography>
          </Box>
          <Button href="/dashboard/integrations/react-native/quickstart" variant="outlined" size="small" sx={{ whiteSpace: 'nowrap', alignSelf: { xs: 'flex-start', sm: 'center' } }}>{t('dashboard.settings.mobileSdkGuide')}</Button>
        </Stack>
      </Card>

      <Card className="settings-hero-card">

        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
          <Box className="settings-large-icon"><CloudUploadRounded /></Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography fontWeight={600}>{t('dashboard.settings.firebase')}</Typography>
              {config && <SettingsStatus tone={connected ? 'success' : config.status === 'error' ? 'warning' : 'neutral'}>{connected ? t('dashboard.settings.connected') : config.status === 'error' ? t('dashboard.settings.error') : t('dashboard.settings.notConnected')}</SettingsStatus>}
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .6 }}>
              {query.isPending ? t('dashboard.settings.loading')
                : config?.status === 'error' ? config.lastError
                : configured ? `${language === 'de' ? 'Firebase-Projekt' : 'Firebase project'} ${config!.firebaseProjectId} · ${config!.clientEmail}${config!.validatedAt ? ` · ${language === 'de' ? 'Zuletzt geprüft' : 'Last checked'} ${formatUserDateTime(config!.validatedAt)}` : ''}`
                : language === 'de' ? 'Für Apps mit Firebase. Lade eine Service-Account-JSON-Datei hoch, um Push an Android und iOS zu senden.' : 'For apps that include Firebase. Upload a service-account JSON to send push to Android and iOS.'}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {configured && <Button variant="outlined" disabled={!canEdit || verify.isPending} onClick={async () => { trackNamedWebsiteEvent('firebase_verification_started', { source: 'firebase_settings' }); try { await verify.mutateAsync(); trackNamedWebsiteEvent('firebase_verification_succeeded', { source: 'firebase_settings' }); } catch (cause) { trackNamedWebsiteEvent('firebase_verification_failed', { source: 'firebase_settings', error_category: analyticsErrorCategory(cause) }); setError((cause as ApiError).message); } }}>{verify.isPending ? t('dashboard.settings.checking') : t('dashboard.settings.recheck')}</Button>}
            {configured && <Button color="error" variant="outlined" disabled={!canEdit || disconnect.isPending} onClick={async () => { trackNamedWebsiteEvent('firebase_disconnection_started', { source: 'firebase_settings' }); try { await disconnect.mutateAsync(); trackNamedWebsiteEvent('firebase_disconnection_succeeded', { source: 'firebase_settings' }); } catch (cause) { trackNamedWebsiteEvent('firebase_disconnection_failed', { source: 'firebase_settings', error_category: analyticsErrorCategory(cause) }); setError((cause as ApiError).message); } }}>{disconnect.isPending ? t('dashboard.settings.disconnecting') : t('dashboard.settings.disconnect')}</Button>}
            <Tooltip title={configured ? language === 'de' ? `${appName} in ein anderes Firebase-Projekt verschieben? Bestehende FCM-Token sind möglicherweise nicht mehr gültig.` : `Moving ${appName} to a different Firebase project? Existing FCM tokens may no longer be valid.` : ''}>
              <span><Button variant="contained" data-firebase-ignore="true" disabled={!canEdit} onClick={() => { trackNamedWebsiteEvent('firebase_connection_dialog_opened', { source: configured ? 'firebase_replace_button' : 'firebase_settings_button' }); setOpen(true); }}>{configured ? t('dashboard.settings.replaceCredentials') : t('dashboard.settings.connectFirebase')}</Button></span>
            </Tooltip>
          </Stack>
        </Stack>
        {configured && <StatusAccordion rows={checklist} warn={config?.status === 'error'} />}
      </Card>

      <Card className="settings-hero-card">
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
          <Box className="settings-large-icon"><AppleIcon /></Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              <Typography fontWeight={600}>Apple Push (iOS ohne Firebase)</Typography>
              {config && <SettingsStatus tone={apnsConnected ? 'success' : apns?.status === 'error' ? 'warning' : 'neutral'}>{apnsConnected ? t('dashboard.settings.connected') : apns?.status === 'error' ? t('dashboard.settings.error') : t('dashboard.settings.notConnected')}</SettingsStatus>}
            </Stack>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .6 }}>
              {apns?.status === 'error' ? apns.lastError
                : apnsConfigured ? `${apns!.bundleId} · ${language === 'de' ? 'Team' : 'Team'} ${apns!.teamId} · ${language === 'de' ? 'Schlüssel' : 'Key'} ${apns!.keyId} · ${apns!.activeDevices ?? 0} ${language === 'de' ? 'iOS-Geräte' : `iOS device${apns!.activeDevices === 1 ? '' : 's'}`}${apns!.validatedAt ? ` · ${language === 'de' ? 'Zuletzt geprüft' : 'Last checked'} ${formatUserDateTime(apns!.validatedAt)}` : ''}`
                : language === 'de' ? 'Nur für iOS-Apps ohne Firebase. Lade den APNs-Schlüssel (.p8) aus deinem Apple-Developer-Konto hoch.' : 'Only for iOS apps that do not include Firebase. Upload the APNs key (.p8) from your Apple Developer account.'}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {apnsConfigured && <Button variant="outlined" disabled={!canEdit || apnsActions.verify.isPending} onClick={async () => { trackNamedWebsiteEvent('apns_verification_started', { source: 'apns_settings' }); try { await apnsActions.verify.mutateAsync(); trackNamedWebsiteEvent('apns_verification_succeeded', { source: 'apns_settings' }); } catch (cause) { trackNamedWebsiteEvent('apns_verification_failed', { source: 'apns_settings', error_category: analyticsErrorCategory(cause) }); setError((cause as ApiError).message); } }}>{apnsActions.verify.isPending ? t('dashboard.settings.checking') : t('dashboard.settings.recheck')}</Button>}
            {apnsConfigured && <Button color="error" variant="outlined" disabled={!canEdit || apnsActions.disconnect.isPending} onClick={async () => { trackNamedWebsiteEvent('apns_disconnection_started', { source: 'apns_settings' }); try { await apnsActions.disconnect.mutateAsync(); trackNamedWebsiteEvent('apns_disconnection_succeeded', { source: 'apns_settings' }); } catch (cause) { trackNamedWebsiteEvent('apns_disconnection_failed', { source: 'apns_settings', error_category: analyticsErrorCategory(cause) }); setError((cause as ApiError).message); } }}>{t('dashboard.settings.disconnect')}</Button>}
            <Button variant={configured ? 'outlined' : 'contained'} data-firebase-ignore="true" disabled={!canEdit} onClick={() => { trackNamedWebsiteEvent('apns_connection_dialog_opened', { source: apnsConfigured ? 'apns_replace_button' : 'apns_settings_button' }); setApnsOpen(true); }}>{apnsConfigured ? t('dashboard.settings.replaceKey') : t('dashboard.settings.connectApns')}</Button>
          </Stack>
        </Stack>
        {apnsConfigured && <StatusAccordion warn={apns?.status === 'error'} rows={[
          [language === 'de' ? 'APNs-Schlüssel (.p8)' : 'APNs key (.p8)', language === 'de' ? 'Hochgeladen' : 'Uploaded', true],
          [language === 'de' ? 'Apple-Verbindung' : 'Apple connection', apnsConnected ? language === 'de' ? 'Verifiziert' : 'Verified' : apns?.status === 'error' ? language === 'de' ? 'Prüfung fehlgeschlagen' : 'Check failed' : language === 'de' ? 'Warten' : 'Waiting', apnsConnected],
          ['Bundle-ID', apns?.bundleId ?? '—', Boolean(apns?.bundleId)],
          ['Team-ID · Schlüssel-ID', apns?.teamId && apns?.keyId ? `${apns.teamId} · ${apns.keyId}` : '—', Boolean(apns?.teamId && apns?.keyId)],
          [language === 'de' ? 'Token-Synchronisierung' : 'Token sync', apns?.activeDevices ? `${apns.activeDevices} ${language === 'de' ? 'aktive iOS-Geräte' : `active iOS device${apns.activeDevices === 1 ? '' : 's'}`}` : language === 'de' ? 'Warten auf das iOS-SDK' : 'Waiting for the iOS SDK', Boolean(apns?.activeDevices)],
          [language === 'de' ? 'Zuletzt geprüft' : 'Last checked', apns?.validatedAt ? formatUserDateTime(apns.validatedAt) : '—', Boolean(apns?.validatedAt)],
        ]} />}
      </Card>
      {apnsConnected && !connected && <Alert severity="info">iOS-Push ist über APNs bereit. Android-Apps benötigen weiterhin Firebase.</Alert>}

      {!canEdit && active && <Alert severity="info">Nur Eigentümer, Administratoren und Entwickler können Push-Einstellungen ändern.</Alert>}
      <Alert severity="info" icon={<LockRounded />}>{t('dashboard.settings.credentialsNotice')}</Alert>



      </>}

      <ApnsConnectDialog open={apnsOpen} onClose={() => setApnsOpen(false)} projectId={active?.id} existing={apns} />

      <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
        <DialogTitle>{configured ? 'Firebase-Anmeldedaten ersetzen' : 'Firebase / FCM verbinden'}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ mt: 1 }}>
            <Alert severity="info">
              {language === 'de' ? <>Verwende ein Service-Konto, das nur Push senden kann. Öffne in der Google Cloud Console IAM &amp; Verwaltung → Dienstkonten → Dienstkonto erstellen, gib ihm nur die Rolle <b>Firebase Cloud Messaging API Admin</b>, wähle anschließend unter Schlüssel die Option Schlüssel hinzufügen → JSON und lade die Datei hier hoch. PixlPush prüft sie vor dem Speichern bei Google.</> : <>Use a service account that can only send push. In Google Cloud Console open IAM &amp; Admin → Service accounts → Create service account, give it only the role <b>Firebase Cloud Messaging API Admin</b>, then under Keys choose Add key → JSON and upload that file here. PixlPush checks it with Google before saving.</>}
            </Alert>
            <FileDropZone accept="application/json,.json" inputLabel="Firebase-Service-Account-Datei" fileName={file?.name} onFile={pick}
              label="Service-Account-JSON hier ablegen" hint="Ziehe die .json-Schlüsseldatei aus Google Cloud hierher oder klicke zum Auswählen." />
            {file?.projectId && <Typography fontSize="var(--fs-12)" color="text.secondary">Firebase-Projekt in dieser Datei: <b>{file.projectId}</b></Typography>}
            {isSwitch && (
              <>
                <Alert severity="warning">Dies verschiebt {appName} von <b>{config?.firebaseProjectId}</b> zu <b>{file?.projectId}</b>. Bestehende Geräte-Push-Token funktionieren möglicherweise erst wieder, wenn Nutzer die App erneut öffnen.</Alert>
                <TextField label={`Gib „${file?.projectId}“ zur Bestätigung ein`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" fullWidth />
              </>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>{t('dashboard.settings.cancel')}</Button>
          <Button variant="contained" disabled={!file?.projectId || upload.isPending || (isSwitch && confirm.trim() !== file?.projectId)} onClick={submit}>
            {upload.isPending ? t('dashboard.settings.validating') : t('dashboard.settings.validateConnect')}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

/** Collapsible connection status for a connected provider (Firebase / APNs). */
function StatusAccordion({ rows, warn }: { rows: Array<[string, string, boolean]>; warn?: boolean }) {
  const { t } = useTranslation();
  const done = rows.filter(([, , ok]) => ok).length;
  return (
    <Accordion disableGutters elevation={0} sx={{ mt: 2, border: '1px solid', borderColor: 'divider', borderRadius: '8px !important', '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreRounded />}>
        <Typography fontWeight={600} fontSize="var(--fs-13)" sx={{ flex: 1 }}>{t('dashboard.settings.connectionStatus')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mr: 1 }}>{done} / {rows.length} {t('dashboard.settings.ready').toLowerCase()}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack gap={1.4}>
          {rows.map(([label, value, ok]) => (
            <Stack direction="row" alignItems="center" key={label} gap={1}>
              {ok ? <CheckCircleRounded sx={{ color: '#15965e', fontSize: 19 }} /> : warn ? <ErrorOutlineRounded sx={{ color: '#ad6415', fontSize: 19 }} /> : <RadioButtonUncheckedRounded sx={{ color: '#b6aabf', fontSize: 19 }} />}
              <Typography fontSize="var(--fs-13)" sx={{ flex: 1 }}>{label}</Typography>
              <Typography fontSize="var(--fs-12)" color="text.secondary" sx={{ textAlign: 'right', wordBreak: 'break-all' }}>{value}</Typography>
            </Stack>
          ))}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
