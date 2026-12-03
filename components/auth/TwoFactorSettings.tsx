'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, TextField, Typography } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import SecurityRounded from '@mui/icons-material/SecurityRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { authApi, authKeys } from '@/lib/auth/api';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent, trackProfileAction } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

type DialogMode = 'enroll' | 'recovery' | 'disable' | 'regenerate' | null;
type LoadingAction = 'start' | 'confirm' | 'disable' | 'regenerate' | null;

const errorMessage = (error: unknown, t: (key: string) => string) => (error as ApiError)?.message ?? t('dashboard.account.somethingWentWrong');

export default function TwoFactorSettings() {
  const { t } = useTranslation();
  const { account } = useCurrentUser();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: [...authKeys.all, 'mfa-status'], queryFn: authApi.mfaStatus, enabled: Boolean(account), staleTime: 60_000 });
  const start = useMutation({ mutationFn: authApi.startMfaEnrollment });
  const confirm = useMutation({ mutationFn: authApi.confirmMfaEnrollment });
  const regenerate = useMutation({ mutationFn: authApi.regenerateMfaRecoveryCodes });
  const disable = useMutation({ mutationFn: authApi.disableMfa });
  const [mode, setMode] = useState<DialogMode>(null);
  const [enrollment, setEnrollment] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
  const enabled = status.data?.enabled ?? account?.twoFactorEnabled;
  const pending = Boolean(loadingAction) || start.isPending || confirm.isPending || regenerate.isPending || disable.isPending;

  useEffect(() => {
    if (status.isError) trackNamedWebsiteEvent('mfa_status_load_failed', { error_category: analyticsErrorCategory(status.error) });
  }, [status.isError, status.error]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: authKeys.all });
    await queryClient.invalidateQueries({ queryKey: [...authKeys.all, 'mfa-status'] });
  };

  const openEnrollment = async () => {
    setError(undefined);
    setMode('enroll');
    setLoadingAction('start');
    trackProfileAction('mfa_enrollment', 'started');
    trackNamedWebsiteEvent('mfa_enrollment_started');
    try {
      const data = await start.mutateAsync();
      setEnrollment({ secret: data.secret, qrCodeDataUrl: data.qrCodeDataUrl });
      trackProfileAction('mfa_enrollment', 'succeeded');
      trackNamedWebsiteEvent('mfa_enrollment_succeeded');
    } catch (reason) {
      trackProfileAction('mfa_enrollment', 'failed', { error_category: analyticsErrorCategory(reason) });
      trackNamedWebsiteEvent('mfa_enrollment_failed', { error_category: analyticsErrorCategory(reason) });
      setError(errorMessage(reason, t));
    } finally {
      setLoadingAction(null);
    }
  };

  const close = (cancelled = true) => {
    if (pending) return;
    if (cancelled && (mode === 'enroll' || mode === 'disable' || mode === 'regenerate')) {
      trackProfileAction(`mfa_${mode}`, 'cancelled');
      trackNamedWebsiteEvent(mode === 'enroll' ? 'mfa_enrollment_cancelled' : mode === 'disable' ? 'mfa_disable_cancelled' : 'mfa_recovery_regeneration_cancelled');
    }
    if (cancelled && mode === 'recovery') trackNamedWebsiteEvent('mfa_recovery_codes_dismissed');
    if (!cancelled && mode === 'recovery') trackNamedWebsiteEvent('mfa_recovery_codes_saved');
    setMode(null);
    setEnrollment(null);
    setRecoveryCodes([]);
    setCode('');
    setCurrentPassword('');
    setError(undefined);
    setCopied(false);
  };

  const confirmEnrollment = async () => {
    setError(undefined);
    setLoadingAction('confirm');
    trackProfileAction('mfa_enrollment_confirmation', 'started');
    trackNamedWebsiteEvent('mfa_confirmation_started');
    try {
      const result = await confirm.mutateAsync(code.trim());
      setRecoveryCodes(result.recoveryCodes);
      setMode('recovery');
      setCode('');
      await invalidate();
      trackProfileAction('mfa_enrollment_confirmation', 'succeeded');
      trackNamedWebsiteEvent('mfa_confirmation_succeeded');
    } catch (reason) {
      trackProfileAction('mfa_enrollment_confirmation', 'failed', { error_category: analyticsErrorCategory(reason) });
      trackNamedWebsiteEvent('mfa_confirmation_failed', { error_category: analyticsErrorCategory(reason) });
      setError(errorMessage(reason, t));
    } finally {
      setLoadingAction(null);
    }
  };

  const copyRecoveryCodes = async () => {
    try {
      await navigator.clipboard?.writeText(recoveryCodes.join('\n'));
      setCopied(true);
      trackProfileAction('copy_recovery_codes', 'succeeded');
      trackNamedWebsiteEvent('mfa_recovery_codes_copied', { result: 'succeeded' });
    } catch (reason) {
      trackProfileAction('copy_recovery_codes', 'failed', { error_category: analyticsErrorCategory(reason) });
      trackNamedWebsiteEvent('mfa_recovery_codes_copied', { result: 'failed' });
    }
  };

  const regenerateCodes = async () => {
    setError(undefined);
    setLoadingAction('regenerate');
    trackProfileAction('regenerate_recovery_codes', 'started');
    trackNamedWebsiteEvent('mfa_recovery_regeneration_started');
    try {
      const result = await regenerate.mutateAsync(account?.hasPassword ? currentPassword : undefined);
      setRecoveryCodes(result.recoveryCodes);
      setMode('recovery');
      setCurrentPassword('');
      trackProfileAction('regenerate_recovery_codes', 'succeeded');
      trackNamedWebsiteEvent('mfa_recovery_regeneration_succeeded');
    } catch (reason) {
      trackProfileAction('regenerate_recovery_codes', 'failed', { error_category: analyticsErrorCategory(reason) });
      trackNamedWebsiteEvent('mfa_recovery_regeneration_failed', { error_category: analyticsErrorCategory(reason) });
      setError(errorMessage(reason, t));
    } finally {
      setLoadingAction(null);
    }
  };

  const disableMfa = async () => {
    setError(undefined);
    setLoadingAction('disable');
    trackProfileAction('disable_mfa', 'started');
    trackNamedWebsiteEvent('mfa_disable_started');
    try {
      await disable.mutateAsync(account?.hasPassword ? currentPassword : undefined);
      await invalidate();
      setLoadingAction(null);
      close(false);
      trackProfileAction('disable_mfa', 'succeeded');
      trackNamedWebsiteEvent('mfa_disable_succeeded');
    } catch (reason) {
      trackProfileAction('disable_mfa', 'failed', { error_category: analyticsErrorCategory(reason) });
      trackNamedWebsiteEvent('mfa_disable_failed', { error_category: analyticsErrorCategory(reason) });
      setError(errorMessage(reason, t));
      setLoadingAction(null);
    }
  };

  const actionNeedsPassword = Boolean(account?.hasPassword);
  const actionBlocked = actionNeedsPassword && currentPassword.length === 0;
  const statusLabel = status.isPending ? t('dashboard.account.checking') : enabled ? t('dashboard.account.enabled') : t('dashboard.account.notEnabled');

  return (
    <section className="pp-profile-section">
      <div>
        <Typography variant="h3">{t('dashboard.account.twoFactor')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('dashboard.account.twoFactorDescription')}
        </Typography>
      </div>
      <Stack alignItems="flex-start" gap={1.25}>
        <Chip size="small" label={`2FA: ${statusLabel}`} color={enabled ? 'success' : 'default'} />
        {!enabled ? (
          <Button variant="outlined" data-firebase-button="set_up_authenticator" data-firebase-event="set_up_authenticator_clicked" data-firebase-section="profile" startIcon={loadingAction === 'start' ? <CircularProgress size={16} thickness={5} sx={{ color: 'inherit' }} /> : <SecurityRounded />} onClick={openEnrollment} disabled={pending || status.isPending}>
            {loadingAction === 'start' ? t('dashboard.account.preparing') : t('dashboard.account.setUpAuthenticator')}
          </Button>
        ) : (
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
            <Button variant="outlined" data-firebase-button="regenerate_recovery_codes" data-firebase-event="regenerate_recovery_codes_clicked" data-firebase-section="profile" onClick={() => { setError(undefined); setMode('regenerate'); trackNamedWebsiteEvent('mfa_recovery_regeneration_opened'); }} disabled={pending}>
              {t('dashboard.account.regenerateRecoveryCodes')}
            </Button>
            <Button
              color="error"
              variant="contained"
              data-firebase-button="turn_off_two_factor"
              data-firebase-event="turn_off_two_factor_clicked"
              data-firebase-section="profile"
              onClick={() => { setError(undefined); setMode('disable'); trackNamedWebsiteEvent('mfa_disable_dialog_opened'); }}
              disabled={pending}
              sx={{ color: '#fff', fontWeight: 600, boxShadow: 'none', '&:hover': { color: '#fff', boxShadow: 'none' } }}
            >
              {t('dashboard.account.turnOffTwoFactor')}
            </Button>
          </Stack>
        )}
        {!enabled && <Typography variant="caption" color="text.secondary">{t('dashboard.account.authenticatorApps')}</Typography>}
        {status.isError && <Alert severity="error">{t('dashboard.account.twoFactorStatusError')}</Alert>}
      </Stack>

      <Dialog open={mode !== null} onClose={() => close()} fullWidth maxWidth="sm" aria-labelledby="mfa-dialog-title">
        {mode === 'enroll' && (
          <>
            <DialogTitle id="mfa-dialog-title">{t('dashboard.account.setupAuthenticator')}</DialogTitle>
            <DialogContent dividers>
              <Stack gap={2}>
                <Typography color="text.secondary">{t('dashboard.account.scanQrCode')}</Typography>
                {start.isPending && <Typography role="status">{t('dashboard.account.preparingSecureSetup')}</Typography>}
                {enrollment && (
                  <>
                    <Box sx={{ alignSelf: 'center', p: 1, border: 1, borderColor: 'divider', borderRadius: 1, lineHeight: 0 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={enrollment.qrCodeDataUrl} alt={t('dashboard.account.qrCodeAlt')} width={240} height={240} />
                    </Box>
                    <TextField label={t('dashboard.account.setupKey')} value={enrollment.secret} InputProps={{ readOnly: true }} fullWidth helperText={t('dashboard.account.keepKeyPrivate')} />
                    <Divider />
                    <TextField label={t('dashboard.account.authenticatorCode')} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" inputMode="numeric" autoFocus fullWidth helperText={t('dashboard.account.enterSixDigitCode')} disabled={pending} />
                  </>
                )}
                {error && <Alert severity="error">{error}</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => close()} disabled={pending}>{t('dashboard.account.cancel')}</Button>
              <Button variant="contained" onClick={confirmEnrollment} disabled={!enrollment || code.trim().length < 6 || pending} startIcon={loadingAction === 'confirm' ? <CircularProgress size={16} thickness={5} sx={{ color: 'inherit' }} /> : undefined}>
                {loadingAction === 'confirm' ? t('dashboard.account.confirming') : t('dashboard.account.confirmSetup')}
              </Button>
            </DialogActions>
          </>
        )}

        {mode === 'recovery' && (
          <>
            <DialogTitle id="mfa-dialog-title">{t('dashboard.account.saveRecoveryCodes')}</DialogTitle>
            <DialogContent dividers>
              <Stack gap={2}>
                <Alert severity="warning" icon={<WarningAmberRounded />}>{t('dashboard.account.recoveryCodesWarning')}</Alert>
                <Box component="pre" sx={{ m: 0, p: 2, bgcolor: 'action.hover', borderRadius: 1, fontFamily: 'monospace', whiteSpace: 'pre-wrap', letterSpacing: 1 }}>{recoveryCodes.join('\n')}</Box>
                <Button variant="outlined" startIcon={<ContentCopyRounded />} onClick={copyRecoveryCodes}>{copied ? t('dashboard.account.copied') : t('dashboard.account.copyCodes')}</Button>
              </Stack>
            </DialogContent>
            <DialogActions><Button variant="contained" onClick={() => close(false)}>{t('dashboard.account.savedTheseCodes')}</Button></DialogActions>
          </>
        )}

        {(mode === 'disable' || mode === 'regenerate') && (
          <>
            <DialogTitle id="mfa-dialog-title">{mode === 'disable' ? t('dashboard.account.turnOffTwoFactorQuestion') : t('dashboard.account.regenerateRecoveryCodes')}</DialogTitle>
            <DialogContent dividers>
              <Stack gap={2}>
                <Typography color="text.secondary">{mode === 'disable' ? t('dashboard.account.turningOffTwoFactorDescription') : t('dashboard.account.recoveryCodesStopWorking')}</Typography>
                {actionNeedsPassword && <TextField label={t('dashboard.account.currentPassword')} type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" fullWidth autoFocus disabled={pending} />}
                {!actionNeedsPassword && <Alert severity="info">{t('dashboard.account.googleRecentAuthentication')}</Alert>}
                {error && <Alert severity="error">{error}</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => close()} disabled={pending}>{t('dashboard.account.cancel')}</Button>
              {mode === 'disable' ? (
                <Button color="error" variant="contained" onClick={disableMfa} disabled={actionBlocked || pending} startIcon={loadingAction === 'disable' ? <CircularProgress size={16} thickness={5} sx={{ color: 'inherit' }} /> : undefined}>
                  {loadingAction === 'disable' ? t('dashboard.account.turningOff') : t('dashboard.account.turnOffTwoFactor')}
                </Button>
              ) : (
                <Button variant="contained" onClick={regenerateCodes} disabled={actionBlocked || pending} startIcon={loadingAction === 'regenerate' ? <CircularProgress size={16} thickness={5} sx={{ color: 'inherit' }} /> : undefined}>
                  {loadingAction === 'regenerate' ? t('dashboard.account.generating') : t('dashboard.account.generateNewCodes')}
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </section>
  );
}
