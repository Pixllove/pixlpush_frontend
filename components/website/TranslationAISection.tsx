'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';

const productViews = [
  {
    label: 'Push notifications',
    image: '/assets/translation-push.webp',
    alt: 'PixlPush push notification campaign translated for multiple languages',
    ratio: '2190 / 1460',
  },
  {
    label: 'Choose languages',
    image: '/assets/translation-languages-enhanced.png',
    alt: 'PixlPush campaign language selector for multilingual audience content',
    ratio: '1603 / 981',
  },
  {
    label: 'Email campaigns',
    image: '/assets/translation-email.webp',
    alt: 'PixlPush email campaign editor with AI translation controls',
    ratio: '2540 / 1526',
  },
];

const benefits = [
  ['Translate in one click', 'Create language versions for your email and push campaigns with AI.'],
  ['Reach users in the right language', 'Use each user’s localization to deliver the matching version automatically.'],
  ['Keep campaigns together', 'Manage one campaign across languages instead of duplicating work and creating more campaign chaos.'],
];

export default function TranslationAISection() {
  const [activeView, setActiveView] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const selectedView = productViews[activeView];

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
            <Typography className="translation-ai-eyebrow">AI-POWERED CAMPAIGN TRANSLATION</Typography>
            <Typography component="h2" id="translation-ai-title" className="translation-ai-title">
              One campaign. <span className="translation-ai-accent">Every</span> user’s language.
            </Typography>
            <Stack className="translation-ai-benefits" gap={2.1}>
              {benefits.map(([title, description]) => (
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
              Explore AI translation
            </Button>
          </Box>

          <Box className="translation-ai-showcase">
            <Stack direction="row" className="translation-ai-tabs" role="tablist" aria-label="Translation product screenshots">
              {productViews.map((view, index) => (
                <Box
                  key={view.label}
                  component="button"
                  type="button"
                  role="tab"
                  aria-selected={activeView === index}
                  className={`translation-ai-tab${activeView === index ? ' is-active' : ''}`}
                  onClick={() => { trackNamedWebsiteEvent('landing_translation_view_changed', { view_index: index }); setActiveView(index); }}
                >
                  {view.label}
                </Box>
              ))}
            </Stack>
            <Box className="translation-ai-screenshot" style={{ aspectRatio: selectedView.ratio }} role="tabpanel" aria-label={selectedView.label}>
              <Box className="translation-ai-image-frame">
                {productViews.map((view, index) => (
                  <Box
                    key={view.image}
                    component="img"
                    src={view.image}
                    alt={index === activeView ? view.alt : ''}
                    aria-hidden={index !== activeView}
                    className={index === activeView ? 'is-active' : ''}
                    draggable={false}
                  />
                ))}
              </Box>
            </Box>
            <Typography className="translation-ai-caption">A look inside PixlPush</Typography>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
