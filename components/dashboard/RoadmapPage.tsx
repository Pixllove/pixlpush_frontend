'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import RoadmapWorkspace from '@/components/dashboard/RoadmapWorkspace';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function RoadmapPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Ideas & Roadmap"
      title={t('dashboard.roadmap.title')}
      description={t('dashboard.roadmap.description')}
    >
      <RoadmapWorkspace />
    </DashboardFrame>
  );
}
