'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import IntegrationPanel from '@/components/dashboard/IntegrationPanel';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import type { IntegrationProvider } from '@/types/project';

export default function IntegrationPage({ provider }: { provider: IntegrationProvider }) {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Integrations"
      title={t(`dashboard.integrationDetail.${provider}.name`)}
      description={t(`dashboard.integrationDetail.${provider}.description`)}
    >
      <IntegrationPanel provider={provider} />
    </DashboardFrame>
  );
}
