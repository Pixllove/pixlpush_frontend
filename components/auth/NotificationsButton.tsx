'use client';

import { useEffect, useState } from 'react';
import { Button, Typography } from '@mui/material';
import { PixlPush, type PushPermission } from '@pixlpush/web/react';

/** Browser notifications for this device. */
export default function NotificationsButton() {
  const [permission, setPermission] = useState<PushPermission>('unsupported');
  useEffect(() => {
    setPermission(PixlPush.getPushPermission());
    return PixlPush.onPushPermissionChange(setPermission);
  }, []);

  if (permission === 'unsupported') return null; // e.g. iOS outside the Home Screen
  if (permission === 'granted') return <Typography variant="body2" color="text.secondary">Browser notifications are on.</Typography>;
  if (permission === 'denied') return <Typography variant="body2" color="text.secondary">Browser notifications are blocked. Allow them in your browser’s site settings.</Typography>;
  return <Button variant="outlined" onClick={async () => setPermission(await PixlPush.requestPushPermission())}>Turn on notifications</Button>;
}
