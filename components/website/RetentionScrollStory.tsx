'use client';

import { useEffect, useState } from 'react';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import Image from 'next/image';
import { useTranslation } from '@/components/i18n/LanguageProvider';

function AnalysisVisual() {
  const { t } = useTranslation();
  return (
    <Box className="retention-scene retention-scene-analysis" aria-hidden="true">
      <Box className="retention-window analysis-window">
        <Box className="retention-window-bar"><i /><i /><i /><span>{t('site.home.retention.businessSnapshot')}</span></Box>
        <Box className="analysis-window-body">
          <Box className="analysis-profile"><Box component="img" src="/assets/agent-avatar-max-v4.webp" alt="" /><Box><b>{t('site.home.retention.businessContext')}</b><small>{t('site.home.retention.understood')}</small></Box><strong>{t('site.home.retention.ready')}</strong></Box>
          <Box className="analysis-metrics"><Box><small>{t('site.home.retention.activeUsers')}</small><b>18.4k</b><em>↑ 12.8%</em></Box><Box><small>{t('site.home.retention.atRiskUsers')}</small><b>2.3k</b><em className="metric-warn">{t('site.home.retention.needNudge')}</em></Box><Box><small>{t('site.home.retention.topSignal')}</small><b>{t('site.home.retention.trialStarted')}</b><em>{t('site.home.retention.highIntent')}</em></Box></Box>
          <Box className="analysis-insight"><span>✦</span><Box><b>{t('site.home.retention.growthFound')}</b><small>{t('site.home.retention.returnWeek')}</small></Box></Box>
        </Box>
      </Box>
      <Box className="retention-float-card analysis-float"><span className="retention-float-icon">✦</span><Box><b>Max</b><small>{t('site.home.retention.analysisComplete')}</small></Box><span className="retention-status-dot" /></Box>
      <Box className="retention-orbit orbit-analysis" />
    </Box>
  );
}

function JourneyVisual() {
  return (
    <Box className="retention-scene retention-scene-journey" aria-hidden="true">
      <Box className="retention-journey-art">
        <Image src="/assets/retention-journey-cartoon.webp" alt="" fill sizes="(max-width: 650px) 100vw, (max-width: 1200px) 50vw, 600px" style={{ objectFit: 'contain' }} />
      </Box>
    </Box>
  );
}

function ResultsVisual() {
  const { t } = useTranslation();
  return (
    <Box className="retention-scene retention-scene-results" aria-hidden="true">
      <Box className="results-window">
        <Box className="retention-window-bar"><i /><i /><i /><span>{t('site.home.retention.retentionPerformance')}</span></Box>
        <Box className="results-header"><Box><small>{t('site.home.retention.daySeven')}</small><b>+27%</b></Box><Box className="results-range">{t('site.home.retention.lastThirty')}⌄</Box></Box>
        <svg className="results-chart" viewBox="0 0 520 210" role="img" aria-label={t('site.home.retention.trendAria')}><defs><linearGradient id="retention-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#9a5be9" stopOpacity=".32"/><stop offset="1" stopColor="#9a5be9" stopOpacity="0"/></linearGradient></defs><path d="M12 174 C65 150 78 157 116 133 S178 147 219 105 S280 123 318 86 S390 105 422 56 S475 72 508 30 L508 198 L12 198Z" fill="url(#retention-fill)"/><path d="M12 174 C65 150 78 157 116 133 S178 147 219 105 S280 123 318 86 S390 105 422 56 S475 72 508 30" fill="none" stroke="#7432cc" strokeWidth="5" strokeLinecap="round"/><circle cx="508" cy="30" r="7" fill="#f36b3f"/></svg>
        <Box className="results-legend"><span><i />{t('site.home.retention.activatedUsers')}</span><strong>↑ {t('site.home.retention.improving')}</strong></Box>
      </Box>
      <Box className="retention-float-card results-float"><span className="results-check">✓</span><Box><b>{t('site.home.retention.journeyOptimized')}</b><small>{t('site.home.retention.firstValue')}</small></Box></Box>
      <Box className="retention-orbit orbit-results" />
    </Box>
  );
}

const visuals = [AnalysisVisual, JourneyVisual, ResultsVisual];

function VisualForStep({ index }: { index: number }) {
  const Visual = visuals[index];
  return <Visual />;
}

export default function RetentionScrollStory() {
  const { t } = useTranslation();
  const steps = [0, 1, 2].map((index) => ({
    eyebrow: t(`site.home.retention.steps.${index}.eyebrow`),
    title: t(`site.home.retention.steps.${index}.title`),
    body: t(`site.home.retention.steps.${index}.body`),
    action: t(`site.home.retention.steps.${index}.action`),
  }));
  const [active, setActive] = useState(0);

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-retention-step]'));
    if (!elements.length || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const index = Number((visible.target as HTMLElement).dataset.retentionStep);
      if (Number.isFinite(index)) setActive(index);
    }, { rootMargin: '-35% 0px -35% 0px', threshold: [0, 0.2, 0.45, 0.7] });

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <Box component="section" className="retention-story" aria-label={t('site.home.retention.ariaLabel')}>
      <Container maxWidth="lg" className="retention-story-container">
        <Box className="retention-story-visual">
          <Box className="retention-story-sticky">
            <Box className="retention-scenes">
              {visuals.map((Visual, index) => <Box key={index} className={`retention-scene-layer${active === index ? ' is-active' : ''}`}><Visual /></Box>)}
            </Box>
            <Stack direction="row" className="retention-story-progress" aria-hidden="true">
              {steps.map((step, index) => <Box key={step.eyebrow} className={`retention-story-progress-item${active === index ? ' is-active' : ''}`} />)}
            </Stack>
          </Box>
        </Box>
        <Box className="retention-story-copy">
          {steps.map((step, index) => (
            <Box key={step.eyebrow} component="article" data-retention-step={index} className={`retention-story-step${active === index ? ' is-active' : ''}`}>
              <Box className="retention-story-mobile-visual"><VisualForStep index={index} /></Box>
              <Typography className="retention-step-eyebrow">{step.eyebrow}</Typography>
              <Typography component="h2" className="retention-step-title">{step.title}</Typography>
              <Typography className="retention-step-body">{step.body}</Typography>
              <Button href={index === 0 ? '/product' : index === 1 ? '/how-it-works' : '/product'} data-firebase-button={`retention_step_${index + 1}`} data-firebase-event="landing_cta_clicked" data-firebase-section="retention_story" className="retention-step-link" endIcon={<ArrowForwardRounded />}>{step.action}</Button>
            </Box>
          ))}
        </Box>
      </Container>
    </Box>
  );
}
