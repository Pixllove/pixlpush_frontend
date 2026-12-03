'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import { TeamSection } from '@/components/dashboard/DashboardSections';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function TeamPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Team & Access"
      title={t('dashboard.team.title')}
      description={t('dashboard.team.description')}
    >
      <TeamSection />
    </DashboardFrame>
  );
}
