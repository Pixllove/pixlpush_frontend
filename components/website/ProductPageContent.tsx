'use client';

import Image from 'next/image';
import { Box, Button, Container, Grid, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CampaignRounded from '@mui/icons-material/CampaignRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import RouteRounded from '@mui/icons-material/RouteRounded';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const capabilityMeta = [
  { id: 'campaigns', index: '01', icon: CampaignRounded, tone: 'violet' },
  { id: 'audiences', index: '02', icon: GroupsRounded, tone: 'coral' },
  { id: 'journeys', index: '03', icon: RouteRounded, tone: 'blue' },
  { id: 'insights', index: '04', icon: InsightsRounded, tone: 'mint' },
] as const;

function ProductWorkspacePreview() {
  const { t } = useTranslation();
  return (
    <Box component="figure" className="prd-window" aria-label={t('site.product.hero.previewAria')}>
      <Image src="/assets/product-analytics-dashboard.webp?capture=sample-analytics" alt={t('site.product.hero.previewAlt')} width={1785} height={868} priority />
    </Box>
  );
}

export default function ProductPageContent() {
  const { language, t } = useTranslation();
  const capabilityItems = capabilityMeta.map((item, index) => ({
    ...item,
    title: t(`site.product.capabilities.items.${index}.title`),
    copy: t(`site.product.capabilities.items.${index}.copy`),
    detail: [0, 1, 2].map((detailIndex) => t(`site.product.capabilities.items.${index}.details.${detailIndex}`)),
  }));
  const workflow = [0, 1, 2, 3].map((index) => ({
    step: String(index + 1).padStart(2, '0'),
    title: t(`site.product.workflow.steps.${index}.title`),
    text: t(`site.product.workflow.steps.${index}.text`),
  }));
  const suggestions = [0, 1, 2].map((index) => ({
    title: t(`site.product.intelligence.suggestions.${index}.title`),
    text: t(`site.product.intelligence.suggestions.${index}.text`),
  }));

  return (
    <>
      <Box component="header" className={`prd-hero${language === 'de' ? ' is-german' : ''}`}>
        <Container maxWidth="lg" className="prd-hero-inner">
          <Box className="prd-hero-copy">
            <Typography className="prd-eyebrow"><span /> {t('site.product.hero.eyebrow')}</Typography>
            <Typography variant="h1">{t('site.product.hero.titlePrefix')} <em>{t('site.product.hero.titleAccent')}</em></Typography>
            <Typography className="prd-hero-description">{t('site.product.hero.description')}</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.2} className="prd-hero-actions">
              <Button href="/get-started" variant="contained" endIcon={<ArrowOutwardRounded />}>{t('site.product.hero.explore')}</Button>
              <Button href="#platform-capabilities" className="prd-hero-link">{t('site.product.hero.seeInside')} <span>↓</span></Button>
            </Stack>
            <Box className="prd-hero-assurance"><span /> {t('site.product.hero.assuranceEmail')} <i /> {t('site.product.hero.assurancePush')} <i /> {t('site.product.hero.assuranceJourneys')} <i /> {t('site.product.hero.assuranceAnalytics')}</Box>
          </Box>
          <ProductWorkspacePreview />
          <Box className="prd-hero-underlay"><span>{t('site.product.hero.underlayLeft')}</span><i /> {t('site.product.hero.underlayRight')}</Box>
        </Container>
      </Box>

      <Box component="section" className="prd-capabilities" id="platform-capabilities" aria-labelledby="prd-capabilities-title">
        <Container maxWidth="lg">
          <Box className="prd-section-intro">
            <Typography className="prd-eyebrow">{t('site.product.capabilities.eyebrow')}</Typography>
            <Typography id="prd-capabilities-title" variant="h2">{t('site.product.capabilities.title')}</Typography>
            <Typography>{t('site.product.capabilities.description')}</Typography>
          </Box>
          <Box className="prd-capability-list">
            {capabilityItems.map(({ id, index, title, copy, icon: Icon, detail, tone }) => (
              <Box component="article" className={`prd-capability prd-${tone}`} id={id} key={id}>
                <Box className="prd-cap-number">{index}</Box>
                <Box className="prd-cap-main"><Box className="prd-cap-title"><Box><Icon /></Box><Typography component="h3">{title}</Typography></Box><Typography className="prd-cap-copy">{copy}</Typography></Box>
                <Box className="prd-cap-detail">{detail.map((point) => <span key={point}><i>✓</i>{point}</span>)}</Box>
              </Box>
            ))}
          </Box>
        </Container>
      </Box>

      <Box component="section" className="prd-workflow" aria-labelledby="prd-workflow-title">
        <Container maxWidth="lg">
          <Box className="prd-workflow-head"><Box><Typography className="prd-eyebrow">{t('site.product.workflow.eyebrow')}</Typography><Typography id="prd-workflow-title" variant="h2">{t('site.product.workflow.title')}</Typography></Box><Typography>{t('site.product.workflow.description')}</Typography></Box>
          <Box className="prd-workflow-track">{workflow.map(({ step, title, text }, index) => <Box className="prd-workflow-step" key={step}><Box className="prd-step-marker"><span>{step}</span>{index < workflow.length - 1 && <i />}</Box><Typography component="h3">{title}</Typography><Typography>{text}</Typography></Box>)}</Box>
        </Container>
      </Box>

      <Box component="section" className="prd-intelligence">
        <Container maxWidth="lg"><Grid container spacing={{ xs: 4, md: 8 }} alignItems="center"><Grid item xs={12} md={6}><Box className="prd-intelligence-mark"><AutoAwesomeRounded /></Box><Typography className="prd-eyebrow">{t('site.product.intelligence.eyebrow')}</Typography><Typography variant="h2">{t('site.product.intelligence.title')}</Typography><Typography className="prd-intelligence-copy">{t('site.product.intelligence.copy')}</Typography><Button href="/how-it-works" endIcon={<ArrowOutwardRounded />}>{t('site.product.intelligence.cta')}</Button></Grid><Grid item xs={12} md={6}><Box className="prd-intel-panel"><Box className="prd-intel-panel-head"><span>{t('site.product.intelligence.panelLabel')}</span><i>{t('site.product.intelligence.ready')}</i></Box><Typography>{t('site.product.intelligence.panelIntro')}</Typography>{suggestions.map((suggestion, index) => <Box className="prd-intel-suggestion" key={suggestion.title}><span>{String(index + 1).padStart(2, '0')}</span><Box><b>{suggestion.title}</b><small>{suggestion.text}</small></Box><ArrowOutwardRounded /></Box>)}<small className="prd-intel-disclaimer">{t('site.product.intelligence.disclaimer')}</small></Box></Grid></Grid></Container>
      </Box>

      <Box component="section" className="prd-cta"><Container maxWidth="lg" className="prd-cta-inner"><Box><Typography>{t('site.product.cta.eyebrow')}</Typography><Typography variant="h2">{t('site.product.cta.title')}</Typography><span>{t('site.product.cta.description')}</span></Box><Button href="/get-started" variant="contained" endIcon={<ArrowOutwardRounded />}>{t('site.product.cta.button')}</Button><Box className="prd-cta-orbit" /></Container></Box>
    </>
  );
}
