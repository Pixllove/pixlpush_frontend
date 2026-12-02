'use client';

import { useState } from 'react';
import { Alert, Button, Card, Stack, TextField, Typography } from '@mui/material';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useEmailSettings } from '@/hooks/projects/use-project-settings';
import SendingDomainsPanel from './sending-domains/SendingDomainsPanel';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const CONFIG_ROLES = ['owner', 'admin', 'developer'];

function emailErrorMessage(error: unknown): string {
  const cause = error as Partial<ApiError> | undefined;
  if (cause?.code === 'EMAIL_TEST_FAILED') {
    return 'The email could not be sent because the sender or recipient is not ready for email delivery yet.';
  }
  if (cause?.code === 'EMAIL_SENDER_NOT_VERIFIED') {
    return 'Verify your sending domain before sending a test email.';
  }
  return cause?.message ?? 'Something went wrong. Please try again.';
}
/**
 * Complete email setup for the Project. PixlPush owns the transport and
 * feedback pipeline; Projects only choose and authenticate a sending domain.
 */
export default function EmailPanel() {
  const { language, t } = useTranslation();
  const { active } = useActiveProject();
  const { query, sendTest } = useEmailSettings(active?.id);
  const config = query.data;
  const canEdit = Boolean(active && CONFIG_ROLES.includes(active.role));
  const ready = config?.productionSendingEnabled === true;

  const [testTo, setTestTo] = useState('');
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  const run = async (action: () => Promise<string | void>) => {
    setError(undefined);
    setNotice(undefined);
    try { setNotice((await action()) || undefined); } catch (cause) { setError(emailErrorMessage(cause)); }
  };

  const sendTestEmail = (event: React.FormEvent) => {
    event.preventDefault();
    trackNamedWebsiteEvent('email_test_send_started');
    return run(async () => {
      try {
        const { to } = await sendTest.mutateAsync(testTo);
        trackNamedWebsiteEvent('email_test_send_succeeded');
        return `Test email sent to ${to}. Check that it arrived.`;
      } catch (cause) {
        trackNamedWebsiteEvent('email_test_send_failed', { error_category: analyticsErrorCategory(cause) });
        throw cause;
      }
    });
  };

  return (
    <Stack gap={2.5}>
      {query.isError && <Alert severity="error">{query.error.message}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}

      <SendingDomainsPanel />

      <Card className="saas-card">
        <Typography variant="h3">{t('dashboard.settings.emailDelivery')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
          {t('dashboard.settings.emailDeliveryDescription')}
        </Typography>
      </Card>

      <Card className="saas-card" component="form" onSubmit={sendTestEmail} aria-label={t('dashboard.settings.testEmail')}>
        <Typography variant="h3">{t('dashboard.settings.testEmail')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
          {ready ? t('dashboard.settings.testEmailDescription') : language === 'de' ? 'Verfügbar, sobald deine Domain- und PixlPush-Zustellprüfungen erfolgreich sind.' : 'Available once your domain and PixlPush delivery checks pass.'}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ mt: 2 }}>
          <TextField label={t('dashboard.settings.sendTo')} type="email" required fullWidth value={testTo} onChange={(e) => setTestTo(e.target.value)} disabled={!canEdit || !ready} />
          <Button type="submit" variant="contained" disabled={!canEdit || !ready || sendTest.isPending} sx={{ flexShrink: 0 }}>
            {sendTest.isPending ? (language === 'de' ? 'Wird gesendet …' : 'Sending…') : t('dashboard.settings.sendTestEmail')}
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
