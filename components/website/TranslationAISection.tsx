'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const productViews = [
  {
    labelKey: 'push',
    image: '/assets/translation-push.webp',
    germanImage: '/assets/translation-push-de.svg?v=2',
    altKey: 'pushAlt',
    ratio: '2190 / 1460',
  },
  {
    labelKey: 'languages',
    image: '/assets/translation-languages-enhanced.png',
    germanImage: '/assets/translation-languages-de.svg?v=2',
    altKey: 'languagesAlt',
    ratio: '1603 / 981',
  },
  {
    labelKey: 'email',
    image: '/assets/translation-email.webp',
    germanImage: '/assets/translation-email-de.svg?v=3',
    altKey: 'emailAlt',
    ratio: '2540 / 1526',
  },
];

export default function TranslationAISection() {
  const { language, t } = useTranslation();
  const [activeView, setActiveView] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const selectedView = productViews[activeView];
  const viewLabel = (key: string) => t(`site.home.translation.views.${key}`);
  const benefits = [0, 1, 2].map((index) => ({ title: t(`site.home.translation.benefits.${index}.title`), description: t(`site.home.translation.benefits.${index}.description`) }));

  useEffect(() => {
    let animationFrame = 0;
    const updateActiveView = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        const track = trackRef.current;
        if (!track) return;

        const trackTop = track.getBoundingClientRect().top + window.scrollY;
        const scrollableDistance = Math.max(1, track.offsetHeight - window.innerHeight);
        const progress = Math.min(1, Math.max(0, (window.scrollY - trackTop) / scrollableDistance));
        const nextView = Math.min(productViews.length - 1, Math.floor(progress * productViews.length));
        setActiveView((current) => current === nextView ? current : nextView);
      });
    };

    window.addEventListener('scroll', updateActiveView, { passive: true });
    window.addEventListener('resize', updateActiveView);
    updateActiveView();
    return () => {
      window.removeEventListener('scroll', updateActiveView);
      window.removeEventListener('resize', updateActiveView);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  return (
    <Box ref={trackRef} className="translation-ai-scroll-track">
      <Box component="section" className="translation-ai-section site-page-seam" aria-labelledby="translation-ai-title">
        <Container maxWidth="lg" className="translation-ai-container">
          <Box className="translation-ai-copy">
            <Typography className="translation-ai-eyebrow">{t('site.home.translation.eyebrow')}</Typography>
            <Typography component="h2" id="translation-ai-title" className="translation-ai-title">
              {t('site.home.translation.titlePrefix')} <span className="translation-ai-accent">{t('site.home.translation.titleAccent')}</span> {t('site.home.translation.titleSuffix')}
            </Typography>
            <Stack className="translation-ai-benefits" gap={2.1}>
              {benefits.map(({ title, description }) => (
                <Stack key={title} direction="row" gap={1.5} alignItems="flex-start" className="translation-ai-benefit">
                  <Box className="translation-ai-check">✓</Box>
                  <Box>
                    <Typography className="translation-ai-benefit-title">{title}</Typography>
                    <Typography className="translation-ai-benefit-description">{description}</Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
            <Button href="/product" variant="contained" className="translation-ai-cta" data-firebase-button="translation_product_cta" data-firebase-event="landing_cta_clicked" data-firebase-section="translation_ai" endIcon={<ArrowOutwardRounded />}>
              {t('site.home.translation.cta')}
            </Button>
          </Box>

          <Box className="translation-ai-showcase">
            <Stack direction="row" className="translation-ai-tabs" role="tablist" aria-label={t('site.home.translation.tabsAria')}>
              {productViews.map((view, index) => (
                <Box
                  key={view.labelKey}
                  component="button"
                  type="button"
                  role="tab"
                  aria-selected={activeView === index}
                  className={`translation-ai-tab${activeView === index ? ' is-active' : ''}`}
                  onClick={() => { trackNamedWebsiteEvent('landing_translation_view_changed', { view_index: index }); setActiveView(index); }}
                >
                  {viewLabel(view.labelKey)}
                </Box>
              ))}
            </Stack>
            <Box className="translation-ai-screenshot" style={{ aspectRatio: selectedView.ratio }} role="tabpanel" aria-label={viewLabel(selectedView.labelKey)}>
              <Box className="translation-ai-image-frame">
                {productViews.map((view, index) => (
                  <Box
                    key={view.image}
                    component="img"
                    src={language === 'de' ? view.germanImage : view.image}
                    alt={index === activeView ? viewLabel(view.altKey) : ''}
                    aria-hidden={index !== activeView}
                    className={index === activeView ? 'is-active' : ''}
                    draggable={false}
                  />
                ))}
              </Box>
            </Box>
            <Typography className="translation-ai-caption">{t('site.home.translation.caption')}</Typography>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
