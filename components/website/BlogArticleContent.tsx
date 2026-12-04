'use client';

import NextLink from 'next/link';
import { useEffect } from 'react';
import { Box, Breadcrumbs, Button, Container, Link, Stack, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { CTA } from '@/components/website/PageBlocks';
import { localizeBlog } from '@/lib/blog-localization';
import type { PublishedBlog } from '@/lib/blog-api';

export function BlogArticleContent({ article }: { article: PublishedBlog }) {
  const { language } = useTranslation();
  const post = localizeBlog(article, language);
  const german = language === 'de';

  useEffect(() => {
    document.title = `${post.title} | PixlPush Blog`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', post.description);
  }, [post.title, post.description]);

  return <>
    <Box sx={{ py: { xs: 6, md: 8 }, borderBottom: '1px solid rgba(255,255,255,.1)', background: 'radial-gradient(ellipse at 75% 0%, rgba(255,145,65,.13), transparent 38%), linear-gradient(135deg,#1b1024,#241632)' }}>
      <Container maxWidth="md">
        <Breadcrumbs sx={{ mb: 4, color: 'rgba(255,255,255,.56)', '& a': { color: 'inherit', textDecoration: 'none' } }}><Link component={NextLink} href="/blog">Blog</Link><Typography color="inherit">{post.category || 'PixlPush'}</Typography></Breadcrumbs>
        <Typography variant="overline" sx={{ color: '#ffc85a', letterSpacing: '.14em', fontWeight: 700 }}>{post.category || 'PixlPush'}{post.readTime ? ` · ${post.readTime}` : ''}</Typography>
        <Typography component="h1" sx={{ mt: 1.5, color: '#fff', fontSize: { xs: 'var(--fs-40)', md: 'var(--fs-56)' }, lineHeight: 1.08, fontWeight: 750, letterSpacing: '-.035em' }}>{post.title}</Typography>
        <Typography sx={{ mt: 2.5, color: 'rgba(255,255,255,.72)', fontSize: 'var(--fs-18)', lineHeight: 1.7 }}>{post.description}</Typography>
      </Container>
    </Box>
    <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
      <Box component="img" src={post.thumbnailUrl} alt={post.title} sx={{ display: 'block', width: '100%', maxWidth: 960, height: { xs: 230, md: 470 }, objectFit: 'cover', borderRadius: 3, border: '1px solid rgba(255,255,255,.14)', mx: 'auto', mb: { xs: 5, md: 7 } }} />
      <Stack gap={4} sx={{ maxWidth: 780, mx: 'auto' }}>
        {post.content.map((block, index) => block.type === 'image' ? <Box component="figure" key={`image-${index}`} sx={{ m: 0 }}>
          <Box component="img" src={block.url} alt={block.alt || ''} loading="lazy" sx={{ display: 'block', width: '100%', maxHeight: 520, objectFit: 'cover', borderRadius: 3, border: '1px solid rgba(255,255,255,.14)' }} />
          {block.caption && <Typography component="figcaption" sx={{ mt: 1.2, color: 'rgba(255,255,255,.5)', fontSize: 'var(--fs-13)' }}>{block.caption}</Typography>}
        </Box> : <Typography key={`text-${index}`} component="p" sx={{ m: 0, color: 'rgba(255,255,255,.78)', fontSize: { xs: 'var(--fs-16)', md: 'var(--fs-18)' }, lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{block.text}</Typography>)}
        <Button component={NextLink} href="/blog" startIcon={<ArrowBackRounded />} sx={{ alignSelf: 'flex-start', color: '#ffc85a', fontWeight: 700 }}>{german ? 'Alle Blogbeiträge' : 'All blog guides'}</Button>
      </Stack>
    </Container>
    <CTA title={german ? 'Verwandle Erkenntnisse in bessere Customer Journeys.' : 'Turn useful insights into better journeys.'} description={german ? 'Verbinde Kampagnen, Zielgruppen und Lifecycle-Automatisierung mit PixlPush.' : 'Bring campaigns, audiences and lifecycle automation together with PixlPush.'} />
  </>;
}
