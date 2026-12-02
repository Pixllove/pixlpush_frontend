'use client';

import { ArrowForwardRounded, CodeRounded, DataObjectRounded, EventNoteRounded, LanguageRounded, LibraryBooksRounded, PhoneAndroidRounded, WebRounded, WebhookRounded } from '@mui/icons-material';
import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import DashboardFrame from '@/components/dashboard/DashboardFrame';
import { LinkButton } from '@/components/docs/links';
import { useTranslation } from '@/components/i18n/LanguageProvider';

type GuideKey = 'web' | 'wordpress' | 'php' | 'reactNative' | 'flutter' | 'webhook' | 'engagement' | 'paywall';

const steps: Array<{ key: GuideKey; href: string; Icon: typeof LanguageRounded; needsSdk?: boolean }> = [
  { key: 'web', href: '/dashboard/integrations/web/quickstart', Icon: LanguageRounded },
  { key: 'wordpress', href: '/dashboard/integrations/wordpress/quickstart', Icon: WebRounded },
  { key: 'php', href: '/dashboard/integrations/php/quickstart', Icon: DataObjectRounded },
  { key: 'reactNative', href: '/dashboard/integrations/react-native/quickstart', Icon: CodeRounded },
  { key: 'flutter', href: '/dashboard/integrations/flutter/quickstart', Icon: PhoneAndroidRounded },
  { key: 'webhook', href: '/dashboard/developer-docs/webhook', Icon: WebhookRounded },
  { key: 'engagement', href: '/dashboard/integrations/react-native/engagement-segment', Icon: EventNoteRounded, needsSdk: true },
  { key: 'paywall', href: '/dashboard/integrations/react-native/paywall-segment', Icon: LibraryBooksRounded, needsSdk: true },
];

export default function DeveloperDocsPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Developer documentation"
      title={t('dashboard.developerDocs.title')}
      description={t('dashboard.developerDocs.description')}
    >
      <Stack gap={2.5} sx={{ maxWidth: 920 }}>
        <Card className="saas-card">
          <CardContent sx={{ p: { xs: 2.5, md: 4 } }}>
            <Typography variant="h3">{t('dashboard.developerDocs.introTitle')}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-13)" sx={{ mt: 1, maxWidth: 720 }}>
              {t('dashboard.developerDocs.introDescription')}
            </Typography>
          </CardContent>
        </Card>
        <Stack gap={1.5}>
          {steps.map(({ key, href, Icon, needsSdk }) => {
            const prefix = `dashboard.developerDocs.cards.${key}`;
            const title = t(`${prefix}.title`);
            return (
              <Card className="saas-card" key={key}>
                <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} gap={2}>
                    <Box className="integration-icon"><Icon /></Box>
                    <Box sx={{ flex: 1 }}>
                      <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                        <Typography fontWeight={600}>{title}</Typography>
                        <Chip size="small" label={t(`${prefix}.step`)} />
                        {needsSdk && <Chip size="small" variant="outlined" label={t('dashboard.developerDocs.needsSdk')} />}
                      </Stack>
                      <Typography color="text.secondary" fontSize="var(--fs-13)" sx={{ mt: .5 }}>
                        {t(`${prefix}.description`)}
                      </Typography>
                    </Box>
                    <LinkButton href={href} endIcon={<ArrowForwardRounded />} sx={{ whiteSpace: 'nowrap', alignSelf: { xs: 'flex-start', sm: 'center' } }}>
                      {t('dashboard.developerDocs.openGuide')}
                    </LinkButton>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      </Stack>
    </DashboardFrame>
  );
}
