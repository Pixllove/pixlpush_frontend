'use client';

import NextLink from 'next/link';
import { useEffect } from 'react';
import { Box, Button, Card, CardContent, Container, Grid, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { SiteShell } from '@/components/website/SiteShell';
import { CTA } from '@/components/website/PageBlocks';
import type { PublishedBlog } from '@/lib/blog-api';
import { localizeBlog } from '@/lib/blog-localization';

export function BlogUnavailableMessage() {
  const { t } = useTranslation();
  return <Box sx={{ py: { xs: 6, md: 9 }, px: 3, textAlign: 'center', border: '1px solid rgba(255,255,255,.14)', borderRadius: 3, background: 'rgba(255,255,255,.035)' }}>
    <Typography component="h3" sx={{ color: '#fff', fontSize: 'var(--fs-24)', fontWeight: 700 }}>{t('site.blog.loadErrorTitle')}</Typography>
    <Typography sx={{ mt: 1, color: 'rgba(255,255,255,.62)' }}>{t('site.blog.loadErrorDescription')}</Typography>
  </Box>;
}

export function BlogPageContent({ articles }: { articles: PublishedBlog[] | null }) {
  const { language, t } = useTranslation();
  const posts = (articles ?? []).map((post) => localizeBlog(post, language));

  useEffect(() => {
    document.title = t('site.blog.pageTitle');
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('site.blog.pageDescription'));
  }, [language, t]);

  return <SiteShell>
    <Box sx={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', borderBottom: '1px solid rgba(255,255,255,.12)', background: 'radial-gradient(ellipse at 94% 18%, rgba(255,122,87,.2), transparent 30%), radial-gradient(ellipse at 4% 92%, rgba(120,62,204,.27), transparent 38%), linear-gradient(155deg,#180d27 0%,#241232 58%,#1b0e29 100%)' }}>
      <Container maxWidth="lg" sx={{ pt: { xs: 6.5, md: 8.5 }, pb: { xs: 6.5, md: 8 } }}>
        <Stack direction="row" alignItems="center" gap={1.2} sx={{ color: '#ffd36d', fontWeight: 800, letterSpacing: '.18em', fontSize: { xs: 'var(--fs-20)', md: 'var(--fs-24)' }, textTransform: 'uppercase' }}><AutoAwesomeRounded sx={{ fontSize: { xs: 22, md: 27 } }} /> {t('site.blog.journal')}</Stack>
        <Typography component="h1" sx={{ maxWidth: 1040, mt: 2.3, color: '#fff', fontSize: { xs: 'var(--fs-56)', md: 'var(--fs-80)' }, lineHeight: .96, letterSpacing: '-.065em', fontWeight: 800 }}>{t('site.blog.heroPrefix')} <Box component="span" sx={{ background: 'linear-gradient(90deg,#ffe27a 0%,#ffb347 48%,#ff8154 100%)', backgroundClip: 'text', WebkitBackgroundClip: 'text', color: 'transparent' }}>{t('site.blog.heroAccent')}</Box></Typography>

      </Container>
    </Box>

    <Box sx={{ position: 'relative', overflow: 'hidden', background: 'radial-gradient(ellipse at 80% 10%, rgba(151,99,185,.11), transparent 38%), linear-gradient(180deg,#20102f 0%,#241434 48%,#1b1028 100%)', borderBottom: '1px solid rgba(255,255,255,.1)' }}>
      <Container maxWidth="lg" sx={{ py: { xs: 7, md: 10 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'flex-end' }} justifyContent="space-between" gap={2} sx={{ mb: 3.5 }}>
          <Box><Typography sx={{ color: '#ffc45f', fontSize: 'var(--fs-12)', letterSpacing: '.15em', textTransform: 'uppercase', fontWeight: 700 }}>{t('site.blog.sectionEyebrow')}</Typography><Typography component="h2" sx={{ color: '#fff', mt: 1, fontSize: { xs: 'var(--fs-30)', md: 'var(--fs-40)' }, fontWeight: 700, letterSpacing: '-.03em' }}>{t('site.blog.sectionTitle')}</Typography></Box>
          <Typography sx={{ color: 'rgba(255,255,255,.54)', maxWidth: 360, lineHeight: 1.6 }}>{t('site.blog.sectionDescription')}</Typography>
        </Stack>
        {articles === null ? <BlogUnavailableMessage /> : posts.length === 0 ? <Box sx={{ py: { xs: 6, md: 9 }, px: 3, textAlign: 'center', border: '1px solid rgba(255,255,255,.14)', borderRadius: 3, background: 'rgba(255,255,255,.035)' }}>
          <Typography component="h3" sx={{ color: '#fff', fontSize: 'var(--fs-24)', fontWeight: 700 }}>{t('site.blog.emptyTitle')}</Typography>
          <Typography sx={{ mt: 1, color: 'rgba(255,255,255,.62)' }}>{t('site.blog.emptyDescription')}</Typography>
        </Box> : <Grid container spacing={2.5}>
          {posts.map((post, index) => <Grid item xs={12} sm={6} lg={4} key={post.id}>
            <Card component={NextLink} href={`/blog/${post.slug}`} prefetch sx={{ display: 'flex', flexDirection: 'column', height: '100%', textDecoration: 'none', border: '1px solid rgba(255,255,255,.15)', background: 'linear-gradient(155deg,rgba(255,255,255,.1),rgba(255,255,255,.045))', transition: 'transform .22s ease', '&:hover': { transform: 'translateY(-5px)' } }}>
                <Box sx={{ position: 'relative', height: 185, overflow: 'hidden', background: '#2d1e39' }}><Box component="img" src={post.thumbnailUrl} alt={`${post.title} thumbnail`} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform .4s ease', '.MuiCard-root:hover &': { transform: 'scale(1.045)' } }} /><Typography sx={{ position: 'absolute', top: 14, left: 14, color: '#fff', fontSize: 'var(--fs-11)', letterSpacing: '.14em', fontWeight: 700, textShadow: '0 1px 12px rgba(0,0,0,.55)' }}>{String(index + 1).padStart(2, '0')} / {String(posts.length).padStart(2, '0')}</Typography></Box>
              <CardContent sx={{ p: 3, display: 'flex', flexDirection: 'column', flex: 1 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}><Typography sx={{ color: '#ffc45f', fontSize: 'var(--fs-12)', fontWeight: 700 }}>{post.category || 'PixlPush'}</Typography><Typography sx={{ color: 'rgba(255,255,255,.44)', fontSize: 'var(--fs-12)' }}>{post.readTime || t('site.blog.guide')}</Typography></Stack>
                <Typography component="h3" sx={{ mt: 2, color: '#fff', fontSize: 'var(--fs-22)', lineHeight: 1.22, fontWeight: 700 }}>{post.title}</Typography>
                <Typography sx={{ mt: 1.3, color: 'rgba(255,255,255,.76)', lineHeight: 1.65 }}>{post.description}</Typography>
                <Button disableRipple endIcon={<ArrowOutwardRounded />} sx={{ alignSelf: 'flex-start', mt: 'auto', pt: 2.5, color: '#ffc45f', fontWeight: 700, '&:hover': { bgcolor: 'transparent' } }}>{t('site.blog.readGuide')}</Button>
              </CardContent>
            </Card>
          </Grid>)}
        </Grid>}
      </Container>
    </Box>
    <CTA title={t('site.blog.ctaTitle')} description={t('site.blog.ctaDescription')} />
  </SiteShell>;
}
