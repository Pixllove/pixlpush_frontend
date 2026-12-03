'use client';

import { useEffect, useState } from 'react';
import { CloudUploadRounded } from '@mui/icons-material';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, TextField, Typography } from '@mui/material';
import { useApnsSettings } from '@/hooks/projects/use-project-settings';
import type { ApnsSettings } from '@/types/project';
import type { ApiError } from '@/types/auth';
import FileDropZone from './FileDropZone';
import { analyticsErrorCategory, trackNamedWebsiteEvent, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const APPLE_ID = /^[A-Z0-9]{10}$/;
const BUNDLE_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/** Apple names the download AuthKey_<KEYID>.p8, so the Key ID can be read off the file name. */
export const keyIdFromFileName = (name: string) => /AuthKey_([A-Z0-9]{10})\.p8$/i.exec(name)?.[1]?.toUpperCase();

/**
 * Connect or replace the direct APNs key (iOS apps without Firebase). Shared by
 * Push setup and onboarding. The backend checks the key with Apple before storing it.
 */
export default function ApnsConnectDialog({ open, onClose, projectId, existing, onConnected }: {
  open: boolean;
  onClose: () => void;
  projectId: string | undefined;
  existing?: ApnsSettings;
  onConnected?: () => void;
}) {
  const { language } = useTranslation();
  const de = language === 'de';
  const { upload } = useApnsSettings(projectId);
  const configured = existing?.status && existing.status !== 'not_configured';
  const [teamId, setTeamId] = useState('');
  const [keyId, setKeyId] = useState('');
  const [bundleId, setBundleId] = useState('');
  const [file, setFile] = useState<{ name: string; text: string }>();
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const closeDialog = () => {
    trackWebsiteEvent('apns_connection_cancelled', { source: 'apns_connect_dialog' });
    onClose();
  };

  // Opening starts from what is stored (ids only; the key never leaves the backend).
  useEffect(() => {
    if (!open) return;
    setTeamId(existing?.teamId ?? '');
    setKeyId(existing?.keyId ?? '');
    setBundleId(existing?.bundleId ?? '');
    setFile(undefined);
    setConfirm('');
    setError(undefined);
  }, [open, existing?.teamId, existing?.keyId, existing?.bundleId]);

  const pick = async (picked?: File) => {
    setError(undefined);
    if (!picked) {
      trackNamedWebsiteEvent('apns_key_selection_cancelled');
      return setFile(undefined);
    }
    const text = await picked.text();
    if (!text.includes('BEGIN PRIVATE KEY')) {
      trackNamedWebsiteEvent('apns_key_validation_failed', { error_category: 'validation' });
      setFile(undefined);
      return setError(de ? 'Dies ist kein APNs-Schlüssel. Lade die Datei AuthKey_XXXXXXXXXX.p8 aus Apple Developer → Keys hoch.' : 'This is not an APNs key. Upload the AuthKey_XXXXXXXXXX.p8 file from Apple Developer → Keys.');
    }
    trackNamedWebsiteEvent('apns_key_selected', { file_type: 'p8', validation: 'valid' });
    setFile({ name: picked.name, text });
    const fromName = keyIdFromFileName(picked.name);
    if (fromName) setKeyId(fromName);
  };

  const team = teamId.trim().toUpperCase();
  const key = keyId.trim().toUpperCase();
  const bundle = bundleId.trim();
  const isSwitch = Boolean(configured && existing?.bundleId && bundle && bundle !== existing.bundleId);
  const invalid = {
    team: team.length > 0 && !APPLE_ID.test(team),
    key: key.length > 0 && !APPLE_ID.test(key),
    bundle: bundle.length > 0 && !BUNDLE_ID.test(bundle),
  };
  const ready = APPLE_ID.test(team) && APPLE_ID.test(key) && BUNDLE_ID.test(bundle) && (Boolean(file) || Boolean(configured))
    && (!isSwitch || confirm.trim() === bundle);

  const submit = async () => {
    setError(undefined);
    trackWebsiteEvent('apns_connection_started', { source: 'apns_connect_dialog' });
    try {
      await upload.mutateAsync({
        teamId: team,
        keyId: key,
        bundleId: bundle,
        ...(file ? { privateKey: file.text } : {}),
        ...(isSwitch ? { confirmBundleId: confirm.trim() } : {}),
      });
      onConnected?.();
      trackWebsiteEvent('apns_connection_succeeded', { source: 'apns_connect_dialog' });
      onClose();
    } catch (cause) {
      trackWebsiteEvent('apns_connection_failed', { source: 'apns_connect_dialog', error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message ?? (de ? 'APNs konnte nicht verbunden werden. Bitte versuche es erneut.' : 'Could not connect APNs. Please try again.'));
    }
  };

  return (
    <Dialog open={open} onClose={closeDialog} maxWidth="sm" fullWidth>
      <DialogTitle>{configured ? (de ? 'APNs-Schlüssel ersetzen' : 'Replace APNs key') : (de ? 'Apple Push (APNs) verbinden' : 'Connect Apple Push (APNs)')}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ mt: 1 }}>
          <Alert severity="info">
            {de ? 'Für iOS-Apps, die Firebase nicht verwenden. Öffne ' : 'For iOS apps that do not use Firebase. In '}{' '}
            <Link href="https://developer.apple.com/account/resources/authkeys/list" target="_blank" rel="noreferrer">Apple Developer → Keys</Link>
            {' '}{de ? <>klicke auf +, wähle <b>Apple Push Notifications service (APNs)</b> aus und lade die .p8-Datei herunter (Apple erlaubt den Download nur einmal). Deine Team-ID findest du unter „Membership details“.</> : <>click +, tick <b>Apple Push Notifications service (APNs)</b>, and download the .p8 file (Apple lets you download it only once). Your Team ID is shown under Membership details.</>}
          </Alert>
          <FileDropZone accept=".p8" inputLabel={de ? 'APNs-Schlüsseldatei' : 'APNs key file'} fileName={file?.name} onFile={pick}
            label={configured ? (de ? 'Neue .p8-Datei ablegen (optional)' : 'Drop a new .p8 key (optional)') : (de ? 'Lege deine .p8-Datei hier ab' : 'Drop your .p8 key here')}
            hint={de ? 'Ziehe die Datei AuthKey_XXXXXXXXXX.p8 von Apple hierher oder klicke zum Durchsuchen.' : 'Drag the AuthKey_XXXXXXXXXX.p8 file from Apple, or click to browse.'} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField label="Key ID" value={keyId} onChange={(e) => setKeyId(e.target.value)} error={invalid.key}
              helperText={invalid.key ? (de ? '10 Buchstaben und Ziffern' : '10 letters and digits') : (de ? 'Aus dem Dateinamen übernommen' : 'Filled in from the file name')} inputProps={{ maxLength: 10 }} autoComplete="off" />
            <TextField label="Team ID" value={teamId} onChange={(e) => setTeamId(e.target.value)} error={invalid.team}
              helperText={invalid.team ? (de ? '10 Buchstaben und Ziffern' : '10 letters and digits') : 'Apple Developer → Membership'} inputProps={{ maxLength: 10 }} autoComplete="off" />
          </Box>
          <TextField label="Bundle ID" value={bundleId} onChange={(e) => setBundleId(e.target.value)} error={invalid.bundle}
            helperText={invalid.bundle ? (de ? 'Zum Beispiel com.company.app' : 'Like com.company.app') : (de ? 'Bundle-Identifier deiner iOS-App, z. B. com.company.app' : 'Your iOS app’s bundle identifier, e.g. com.company.app')} autoComplete="off" fullWidth />
          {isSwitch && (
            <>
              <Alert severity="warning">{de ? <>Dadurch wird Push von <b>{existing?.bundleId}</b> zu <b>{bundle}</b> verschoben. iPhones mit der alten App erhalten dann keine Push-Benachrichtigungen mehr.</> : <>This moves push from <b>{existing?.bundleId}</b> to <b>{bundle}</b>. iPhones with the old app stop receiving push.</>}</Alert>
              <TextField label={de ? `Gib „${bundle}“ zur Bestätigung ein` : `Type "${bundle}" to confirm`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" fullWidth />
            </>
          )}
          <Typography fontSize="var(--fs-12)" color="text.secondary">{de ? 'Android-Apps benötigen weiterhin Firebase. Verwende APNs nur für iOS-Apps ohne Firebase.' : 'Android apps still need Firebase. Use APNs only for iOS apps that do not include Firebase.'}</Typography>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog}>{de ? 'Abbrechen' : 'Cancel'}</Button>
        <Button variant="contained" disabled={!ready || upload.isPending} onClick={submit}>
          {upload.isPending ? (de ? 'Wird bei Apple geprüft …' : 'Checking with Apple…') : (de ? 'Prüfen und verbinden' : 'Validate and connect')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
