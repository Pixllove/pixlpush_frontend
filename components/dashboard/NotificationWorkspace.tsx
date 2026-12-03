'use client';

import { useState } from 'react';
import { Box, Card } from '@mui/material';
import { NotificationsNoneRounded, SettingsOutlined } from '@mui/icons-material';
import NotificationPreferences from '@/components/auth/NotificationPreferences';
import NotificationInbox from '@/components/dashboard/NotificationInbox';
import SegmentedTabs from '@/components/dashboard/SegmentedTabs';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

type NotificationView = 'inbox' | 'settings';

export default function NotificationWorkspace() {
  const [view, setView] = useState<NotificationView>('inbox');
  const { t } = useTranslation();

  return (
    <Box className="notification-workspace">
      <Box className="notification-workspace-toolbar">
        <SegmentedTabs
          value={view}
          options={[
            { value: 'inbox', label: t('dashboard.notifications.inbox'), icon: <NotificationsNoneRounded fontSize="small" /> },
            { value: 'settings', label: t('dashboard.notifications.settings'), icon: <SettingsOutlined fontSize="small" /> },
          ]}
          onChange={(nextView) => { trackNamedWebsiteEvent('notification_view_changed', { view_name: nextView }); setView(nextView); }}
          ariaLabel={t('dashboard.notifications.viewLabel')}
          className="notification-workspace-tabs"
        />
      </Box>

      <Box
        className="notification-workspace-panel"
        key={view}
        role="tabpanel"
        aria-label={view === 'inbox' ? t('dashboard.notifications.inboxLabel') : t('dashboard.notifications.settings')}
      >
        {view === 'inbox' ? <NotificationInbox /> : (
          <Card className="notification-settings-page-card">
            <NotificationPreferences embedded />
          </Card>
        )}
      </Box>
    </Box>
  );
}
