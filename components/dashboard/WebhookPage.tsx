'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import WebhookIntegration from '@/components/integrations/WebhookIntegration';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function WebhookPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Integrations"
      title={t('dashboard.integrationDetail.webhook.name')}
      description={t('dashboard.integrationDetail.webhook.description')}
    >
      <WebhookIntegration />
    </DashboardFrame>
  );
}
