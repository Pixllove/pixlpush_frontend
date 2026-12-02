'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import ProjectSettingsCenter from '@/components/dashboard/ProjectSettingsCenter';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function ProjectSettingsPage({ initialTab }: { initialTab?: string }) {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Project Settings"
      title={t('dashboard.settings.title')}
      description={t('dashboard.settings.description')}
    >
      <ProjectSettingsCenter initialTab={initialTab} />
    </DashboardFrame>
  );
}
