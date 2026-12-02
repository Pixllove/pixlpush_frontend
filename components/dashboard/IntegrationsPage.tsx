'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import IntegrationsHub from '@/components/integrations/IntegrationsHub';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function IntegrationsPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Integrations"
      title={t('dashboard.integrations.title')}
      description={t('dashboard.integrations.description')}
    >
      <IntegrationsHub />
    </DashboardFrame>
  );
}
