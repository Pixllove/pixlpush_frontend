'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import AccountProfile from './AccountProfile';

export default function AccountProfilePage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      active="Profile"
      title={t('dashboard.account.title')}
      description={t('dashboard.account.description')}
    >
      <AccountProfile section="profile" />
    </DashboardFrame>
  );
}
