'use client';

import { useEffect, useState } from 'react';
import { ContentCopyRounded, VerifiedUserRounded } from '@mui/icons-material';
import { Alert, Box, Button, Card, Chip, Stack, Typography } from '@mui/material';
import { authRequest } from '@/lib/auth/client';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const SECRET_ROLES = ['owner', 'admin'];

const serverExample = `// On your server, never in the app:
import { createHmac } from 'node:crypto';
const userHash = createHmac('sha256', process.env.PIXLPUSH_IDENTITY_SECRET)
  .update(user.id)
  .digest('hex');
// Return userHash to the app with the login response, then:
// PixlPush.identify({ externalUserId: user.id, userHash })`;

/**
 * SDK identity verification (SA-005). The SDK key ships inside the app, so
 * without this anyone holding it could identify as any user. When on, the
 * customer's server signs each externalUserId and the SDK sends that hash.
 */
export default function IdentityVerificationCard({ projectId, role }: { projectId: string; role: string }) {
  const { t } = useTranslation();
  const path = `/${encodeURIComponent(projectId)}/sdk-keys/identity-verification`;
  const canChange = SECRET_ROLES.includes(role);
  const [enabled, setEnabled] = useState<boolean>();
  const [secret, setSecret] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    authRequest<{ enabled: boolean }>(path, undefined, '/api/projects')
      .then((data) => setEnabled(data.enabled))
      .catch((cause: ApiError) => setError(cause.message));
  }, [path]);

  const run = async (method: 'POST' | 'DELETE', confirmText: string) => {
    const action = method === 'POST' ? (enabled ? 'rotate_secret' : 'enable') : 'disable';
    if (!window.confirm(confirmText)) {
      trackNamedWebsiteEvent('identity_verification_cancelled', { action });
      return;
    }
    trackNamedWebsiteEvent('identity_verification_started', { action });
    setBusy(true);
    setError(undefined);
    try {
      const data = await authRequest<{ enabled: boolean; secret?: string }>(path, method === 'POST' ? {} : undefined, '/api/projects', method);
      setEnabled(data.enabled);
      setSecret(data.secret);
      setCopied(false);
      trackNamedWebsiteEvent('identity_verification_succeeded', { action, state: data.enabled ? 'enabled' : 'disabled' });
    } catch (cause) {
      trackNamedWebsiteEvent('identity_verification_failed', { action, error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      trackNamedWebsiteEvent('identity_verification_secret_copied', { result: 'succeeded' });
      setCopied(true);
    } catch {
      trackNamedWebsiteEvent('identity_verification_secret_copied', { result: 'failed' });
    }
  };

  return (
    <Card className="saas-card">
      <Stack direction="row" alignItems="center" gap={1} justifyContent="space-between" flexWrap="wrap">
        <Stack direction="row" alignItems="center" gap={1}>
          <VerifiedUserRounded fontSize="small" />
          <Typography variant="h3">{t('dashboard.settings.identityVerification')}</Typography>
        </Stack>
        {enabled !== undefined && <Chip size="small" color={enabled ? 'success' : 'default'} label={enabled ? t('dashboard.settings.on') : t('dashboard.settings.off')} />}
      </Stack>
      <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
        {t('dashboard.settings.identityDescription')}
      </Typography>

      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

      {secret && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          <Typography fontWeight={600}>{t('dashboard.settings.secretShownOnce')}</Typography>
          <Box component="code" sx={{ display: 'block', wordBreak: 'break-all', my: 1 }}>{secret}</Box>
          <Button size="small" startIcon={<ContentCopyRounded />} onClick={copy}>{copied ? t('dashboard.settings.copied') : t('dashboard.settings.copySecret')}</Button>
        </Alert>
      )}

      <Box component="pre" sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', overflowX: 'auto', fontSize: 'var(--fs-12)' }}>{serverExample}</Box>

      {canChange ? (
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ mt: 2 }}>
          <Button
            variant="contained"
            disabled={busy || enabled === undefined}
            onClick={() => run('POST', enabled
              ? 'Rotate the identity secret? Apps sending hashes made with the old secret fail until your server uses the new one.'
              : 'Turn on identity verification? Identify calls without a valid userHash will be rejected, so update your app and server first.')}
          >
            {enabled ? 'Rotate secret' : t('dashboard.settings.enableIdentity')}
          </Button>
          {enabled && (
            <Button color="error" disabled={busy} onClick={() => run('DELETE', 'Turn off identity verification? Anyone with the SDK key can then identify as any user.')}>
              {t('dashboard.settings.turnOffIdentity')}
            </Button>
          )}
        </Stack>
      ) : (
        <Alert severity="info" sx={{ mt: 2 }}>{t('dashboard.settings.onlyOwnersAdmins')}</Alert>
      )}
    </Card>
  );
}
