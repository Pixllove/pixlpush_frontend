'use client';

import { Box, Button, Container, Grid, Stack, Typography } from '@mui/material';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import FavoriteBorderRounded from '@mui/icons-material/FavoriteBorderRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import ShoppingBagOutlined from '@mui/icons-material/ShoppingBagOutlined';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { CTA } from '@/components/website/PageBlocks';

const groupMeta = [
  { id: 'activation', index: '01', color: 'lilac', icon: BoltRounded, caseCount: 2 },
  { id: 'engagement', index: '02', color: 'peach', icon: TrendingUpRounded, caseCount: 3 },
  { id: 'retention', index: '03', color: 'mint', icon: FavoriteBorderRounded, caseCount: 2 },
] as const;

function ChallengeCard({
  item,
  index,
  momentLabel,
  responseLabel,
}: {
  item: { title: string; when: string; action: string; tag: string };
  index: number;
  momentLabel: string;
  responseLabel: string;
}) {
  return (
    <Box component="article" className="uc-challenge-card" sx={{ animationDelay: `${index * 100}ms` }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
        <Typography className="uc-challenge-tag">{item.tag}</Typography>
        <ArrowOutwardRounded className="uc-challenge-arrow" />
      </Stack>
      <Typography component="h3" className="uc-challenge-title">{item.title}</Typography>
      <Box className="uc-challenge-detail">
        <Typography component="span">{momentLabel}</Typography>
        <Typography>{item.when}</Typography>
      </Box>
      <Box className="uc-challenge-detail uc-response">
        <Typography component="span">{responseLabel}</Typography>
        <Typography>{item.action}</Typography>
      </Box>
    </Box>
  );
}

export default function UseCasesPageContent() {
  const { t } = useTranslation();
  const groups = groupMeta.map((group, groupIndex) => ({
    ...group,
    label: t(`site.useCases.groups.${groupIndex}.label`),
    title: t(`site.useCases.groups.${groupIndex}.title`),
    intro: t(`site.useCases.groups.${groupIndex}.intro`),
    cases: Array.from({ length: group.caseCount }, (_, caseIndex) => ({
      title: t(`site.useCases.groups.${groupIndex}.cases.${caseIndex}.title`),
      when: t(`site.useCases.groups.${groupIndex}.cases.${caseIndex}.when`),
      action: t(`site.useCases.groups.${groupIndex}.cases.${caseIndex}.action`),
      tag: t(`site.useCases.groups.${groupIndex}.cases.${caseIndex}.tag`),
    })),
  }));
  const marqueeItems = [0, 1, 2, 3, 4].map((index) => t(`site.useCases.hero.marquee.${index}`));
  const marquee = [...marqueeItems, ...marqueeItems];

  return (
    <>
      <Box component="header" className="uc-intro-hero">
        <div className="uc-hero-wash" />
        <Container maxWidth="lg" className="uc-intro-inner">
          <Typography className="uc-intro-kicker">{t('site.useCases.hero.kicker')}</Typography>
          <Typography variant="h1" className="uc-intro-title">
            {t('site.useCases.hero.titlePrefix')} <span>{t('site.useCases.hero.titleAccent')}</span>
          </Typography>
          <Typography className="uc-intro-copy">{t('site.useCases.hero.description')}</Typography>
          <Stack direction="row" justifyContent="center" gap={1.2} flexWrap="wrap" className="uc-shortcuts">
            <Button href="#activation" startIcon={<BoltRounded />}>{t('site.useCases.hero.getUsersStarted')}</Button>
            <Button href="#engagement" startIcon={<ShoppingBagOutlined />}>{t('site.useCases.hero.recoverIntent')}</Button>
            <Button href="#retention" startIcon={<ReplayRounded />}>{t('site.useCases.hero.retainCustomers')}</Button>
          </Stack>
          <a className="uc-scroll-cue" href="#playbooks">
            {t('site.useCases.hero.explorePlaybooks')} <ArrowDownwardRounded />
          </a>
        </Container>
        <Box className="uc-marquee" aria-hidden="true"><div>{marquee.map((item, index) => <span key={`${item}-${index}`}>{item} <i /></span>)}</div></Box>
      </Box>

      <Box component="section" id="playbooks" className="uc-playbook-library" aria-labelledby="uc-library-title">
        <Container maxWidth="lg">
          <Box className="uc-library-heading">
            <Box>
              <Typography className="uc-library-eyebrow">{t('site.useCases.library.eyebrow')}</Typography>
              <Typography id="uc-library-title" variant="h2" className="uc-library-title">{t('site.useCases.library.title')}</Typography>
            </Box>
            <Typography className="uc-library-copy">{t('site.useCases.library.description')}</Typography>
          </Box>
          {groups.map(({ id, index, label, title, intro, color, icon: Icon, cases }) => (
            <Box component="section" id={id} key={id} className={`uc-challenge-group uc-group-${color}`} aria-labelledby={`${id}-title`}>
              <Box className="uc-group-heading">
                <Box className="uc-group-index">{index}</Box>
                <Box className="uc-group-heading-copy">
                  <Typography className="uc-group-label">{label}</Typography>
                  <Typography id={`${id}-title`} component="h3" className="uc-group-title">{title}</Typography>
                  <Typography className="uc-group-intro">{intro}</Typography>
                </Box>
                <Box className="uc-group-icon"><Icon /></Box>
              </Box>
              <Grid container spacing={1.5}>
                {cases.map((item, itemIndex) => (
                  <Grid item xs={12} md={cases.length === 2 ? 6 : 4} key={item.title}>
                    <ChallengeCard item={item} index={itemIndex} momentLabel={t('site.useCases.library.moment')} responseLabel={t('site.useCases.library.response')} />
                  </Grid>
                ))}
              </Grid>
            </Box>
          ))}
          <Box className="uc-library-footnote"><AutoAwesomeRounded /><Typography>{t('site.useCases.library.footnote')}</Typography></Box>
        </Container>
      </Box>

      <Box component="section" className="uc-usecase-cta" aria-label={t('site.useCases.cta.ariaLabel')}>
        <Container maxWidth="lg">
          <Grid container alignItems="center" spacing={3}>
            <Grid item xs={12} md={8}>
              <Typography className="uc-usecase-cta-kicker">{t('site.useCases.cta.kicker')}</Typography>
              <Typography className="uc-usecase-cta-title">{t('site.useCases.cta.title')}</Typography>
              <Typography className="uc-usecase-cta-copy">{t('site.useCases.cta.description')}</Typography>
            </Grid>
            <Grid item xs={12} md={4}>
              <Button href="/get-started" variant="contained" endIcon={<ArrowOutwardRounded />} className="uc-usecase-cta-button">{t('site.useCases.cta.button')}</Button>
            </Grid>
          </Grid>
        </Container>
      </Box>
      <CTA title={t('site.useCases.finalCta.title')} description={t('site.useCases.finalCta.description')} />
    </>
  );
}
