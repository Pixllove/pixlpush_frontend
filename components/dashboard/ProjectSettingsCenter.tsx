'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Box, Button, Card, Stack, Tab, Tabs, Typography } from '@mui/material';

import DangerZonePanel from './DangerZonePanel';
import EmailPanel from './EmailPanel';
import FirebasePanel from './FirebasePanel';
import ProjectDetailsPanel from './ProjectDetailsPanel';
import BusinessSetupPanel from './BusinessSetupPanel';
import SdkKeysPanel from './SdkKeysPanel';
import SettingsStatus from './SettingsStatus';
import { trackNamedWebsiteEvent, trackWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const tabs = ['Project', 'Business details', 'Push setup', 'Domain', 'SDK keys', 'Data & privacy', 'Danger zone'];

function ProjectPanel() {
  const { t } = useTranslation();
  return <Stack gap={2.5}>
    <Box>
      <Typography variant="h3">{t('dashboard.settings.project')}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.projectDescription')}</Typography>
    </Box>
    <ProjectDetailsPanel showHeading={false} showBusinessContext={false} />
  </Stack>;
}

function BusinessDetailsPanel() {
  const { t } = useTranslation();
  return <Stack gap={2.5}>
    <Box>
      <Typography variant="h3">{t('dashboard.settings.businessDetails')}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.businessDescription')}</Typography>
    </Box>
    <ProjectDetailsPanel showHeading={false} showProjectFields={false} />
    <BusinessSetupPanel />
  </Stack>;
}

// ponytail: static until the backend has privacy settings; wire it like EmailPanel then.
function PrivacyPanel() {
  const { t } = useTranslation();
  const rows = [['trackingEnabled', 'trackingDescription', 'enabled'], ['marketingConsent', 'marketingDescription', 'enabled'], ['locationData', 'locationDescription', 'disabled']] as const;
  return <Stack gap={2.5}><Box><Typography variant="h3">{t('dashboard.settings.dataPrivacy')}</Typography><Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.privacyDescription')}</Typography></Box><Card className="saas-card">{rows.map(([label, description, status]) => <Stack direction="row" alignItems="center" key={label} sx={{ py: 1.5, borderBottom: '1px solid #eeeaf3' }}><Box sx={{ flex: 1 }}><Typography fontWeight={600} fontSize="var(--fs-13)">{t(`dashboard.settings.${label}`)}</Typography><Typography color="text.secondary" fontSize="var(--fs-12)">{t(`dashboard.settings.${description}`)}</Typography></Box><SettingsStatus>{t(`dashboard.settings.${status}`)}</SettingsStatus></Stack>)}</Card></Stack>;
}

const panels: Record<string, (props: { onNavigate?: (tab: string) => void }) => JSX.Element> = {
  Project: ProjectPanel,
  'Business details': BusinessDetailsPanel,
  'Push setup': FirebasePanel,
  Domain: EmailPanel,
  'SDK keys': SdkKeysPanel,
  'Data & privacy': PrivacyPanel,
  'Danger zone': DangerZonePanel,
};

export default function ProjectSettingsCenter({ initialTab = 'Project' }: { initialTab?: string }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [tab, setTab] = useState(initialTab);
  const routes: Record<string, string> = {
    'Push setup': '/dashboard/settings/firebase',
    Domain: '/dashboard/settings/domain',
    'SDK keys': '/dashboard/settings/sdk-keys',
  };
  const routeTab = pathname.endsWith('/firebase') ? 'Push setup' : pathname.endsWith('/domain') ? 'Domain' : pathname.endsWith('/sdk-keys') ? 'SDK keys' : null;
  useEffect(() => {
    if (routeTab) setTab(routeTab);
  }, [routeTab]);
  const Panel = panels[tab] ?? ProjectDetailsPanel;
  const tabLabels: Record<string, string> = { Project: t('dashboard.settings.project'), 'Business details': t('dashboard.settings.businessDetails'), 'Push setup': t('dashboard.settings.pushSetup'), Domain: t('dashboard.settings.domain'), 'SDK keys': t('dashboard.settings.sdkKeys'), 'Data & privacy': t('dashboard.settings.dataPrivacy'), 'Danger zone': t('dashboard.settings.dangerZone') };
  return <Box className="settings-layout"><Tabs value={tab} onChange={(_, value) => { trackNamedWebsiteEvent('project_settings_tab_clicked', { tab_name: value }); trackWebsiteEvent('project_settings_tab_changed', { tab_name: value }); setTab(value); }}>{tabs.map((item) => routes[item] ? <Tab key={item} value={item} label={tabLabels[item]} component={Link} href={routes[item]} /> : <Tab key={item} value={item} label={tabLabels[item]} />)}</Tabs><Box className="settings-panel"><Panel onNavigate={setTab} /></Box></Box>;
}
