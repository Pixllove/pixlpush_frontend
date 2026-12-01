'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Card, Stack, Typography } from '@mui/material';
import { usePixlPush } from '@pixlpush/web/react';
import { usePixlPushAvailable, usePixlPushConsent } from './PixlPushBootstrap';

type Permission = 'granted' | 'denied' | 'default' | 'unsupported';

export default function PixlPushNotificationSettings() {
  const available = usePixlPushAvailable();
  if (!available) return null;
  return <PixlPushNotificationSettingsContent />;
}

function PixlPushNotificationSettingsContent() {
  const pixlpush = usePixlPush();
  const consent = usePixlPushConsent();
  const [permission, setPermission] = useState<Permission>('default');

  useEffect(() => {
    setPermission(pixlpush.getPushPermission());
    return pixlpush.onPushPermissionChange(setPermission);
  }, [pixlpush]);

  const request = async () => {
    await pixlpush.setConsent({ analytics: true, email: consent?.email ?? false, push: true });
    const next = await pixlpush.requestPushPermission();
    setPermission(next);
  };

  return (
    <Card variant="outlined" sx={{ p: 2.5 }}>
      <Stack gap={1.5} alignItems="flex-start">
        <div>
          <Typography variant="h3" fontSize="var(--fs-18)">Browser notifications</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Turn on PixlPush notifications for this browser. Your browser will ask for permission.
          </Typography>
        </div>
        {permission === 'granted' ? <Alert severity="success">Notifications are enabled for this browser.</Alert>
          : permission === 'denied' ? <Alert severity="info">Notifications are blocked. Change this site’s permission in your browser settings.</Alert>
            : permission === 'unsupported' ? <Alert severity="info">This browser does not support web push notifications.</Alert>
              : <Button variant="contained" onClick={request}>Turn on notifications</Button>}
      </Stack>
    </Card>
  );
}
