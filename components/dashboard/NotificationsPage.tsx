'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import NotificationWorkspace from '@/components/dashboard/NotificationWorkspace';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function NotificationsPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      active="Notifications"
      title={t('dashboard.notifications.title')}
      description={t('dashboard.notifications.description')}
    >
      <NotificationWorkspace />
    </DashboardFrame>
  );
}
