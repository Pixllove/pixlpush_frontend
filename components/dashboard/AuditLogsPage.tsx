'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import AuditLogsPanel from '@/components/dashboard/audit/AuditLogsPanel';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function AuditLogsPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Audit Logs"
      title={t('dashboard.auditLogs.title')}
      description={t('dashboard.auditLogs.description')}
    >
      <AuditLogsPanel />
    </DashboardFrame>
  );
}
