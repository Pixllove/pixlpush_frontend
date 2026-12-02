'use client';

import { useEffect, useState } from 'react';
import { Button, Typography } from '@mui/material';
import { PixlPush, type PushPermission } from '@pixlpush/web/react';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** Browser notifications for this device. */
export default function NotificationsButton() {
  const { t } = useTranslation();
  const [permission, setPermission] = useState<PushPermission>('unsupported');
  useEffect(() => {
    setPermission(PixlPush.getPushPermission());
    return PixlPush.onPushPermissionChange(setPermission);
  }, []);

  if (permission === 'unsupported') return null; // e.g. iOS outside the Home Screen
  if (permission === 'granted') return <Typography variant="body2" color="text.secondary">{t('dashboard.notifications.browserNotificationsOn')}</Typography>;
  if (permission === 'denied') return <Typography variant="body2" color="text.secondary">{t('dashboard.notifications.browserNotificationsBlocked')}</Typography>;
  return <Button variant="outlined" onClick={async () => setPermission(await PixlPush.requestPushPermission())}>{t('dashboard.notifications.turnOnNotifications')}</Button>;
}
