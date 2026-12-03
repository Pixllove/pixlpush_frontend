'use client';

import { Box, Container, Typography } from '@mui/material';
import { PageHero, SectionIntro } from '@/components/website/SiteShell';
import { CTA } from '@/components/website/PageBlocks';
import { ResourceCards } from '@/components/website/ResourceCards';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function ResourcesPageContent() {
  const { t } = useTranslation();

  return (
    <>
      <PageHero
        eyebrow={t('site.resources.hero.eyebrow')}
        title={t('site.resources.hero.title')}
        description={t('site.resources.hero.description')}
      />
      <Container maxWidth="lg" sx={{ py: { xs: 9, md: 14 } }}>
        <SectionIntro eyebrow={t('site.resources.room.eyebrow')} title={t('site.resources.room.title')} />
        <ResourceCards />
      </Container>
      <Box sx={{ bgcolor: '#241536', color: '#fff', py: 10 }}>
        <Container maxWidth="md">
          <Typography variant="h3" textAlign="center">{t('site.resources.cta')}</Typography>
        </Container>
      </Box>
      <CTA />
    </>
  );
}
