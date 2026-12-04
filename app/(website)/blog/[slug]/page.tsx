import type { Metadata } from 'next';
import NextLink from 'next/link';
import { notFound } from 'next/navigation';
import { Box, Breadcrumbs, Button, Container, Link, Stack, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { SiteShell } from '@/components/website/SiteShell';
import { CTA } from '@/components/website/PageBlocks';
import { BlogUnavailableMessage } from '@/components/website/BlogPageContent';
import { getPublishedBlog } from '@/lib/blog-api';

type PageProps = { params: Promise<{ slug: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedBlog(slug);
  if (!article) return {};
  return {
    title: `${article.title} | PixlPush Blog`,
    description: article.description,
    alternates: { canonical: `/blog/${article.slug}` },
    openGraph: { title: article.title, description: article.description, images: [article.thumbnailUrl], type: 'article' },
  };
}

export default async function BlogArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const article = await getPublishedBlog(slug);
  if (article === undefined) notFound();
  if (article === null) return <SiteShell><Container maxWidth="lg" sx={{ py: { xs: 7, md: 10 } }}><BlogUnavailableMessage /></Container></SiteShell>;

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    image: [article.thumbnailUrl, ...article.content.filter((block) => block.type === 'image').map((block) => block.url)],
    datePublished: article.publishedAt || undefined,
    author: { '@type': 'Organization', name: 'PixlPush' },
    publisher: { '@type': 'Organization', name: 'PixlPush' },
    mainEntityOfPage: `/blog/${article.slug}`,
  };

  return <SiteShell>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    <Box sx={{ py: { xs: 6, md: 8 }, borderBottom: '1px solid rgba(255,255,255,.1)', background: 'radial-gradient(ellipse at 75% 0%, rgba(255,145,65,.13), transparent 38%), linear-gradient(135deg,#1b1024,#241632)' }}>
      <Container maxWidth="md">
        <Breadcrumbs sx={{ mb: 4, color: 'rgba(255,255,255,.56)', '& a': { color: 'inherit', textDecoration: 'none' } }}><Link component={NextLink} href="/blog">Blog</Link><Typography color="inherit">{article.category || 'PixlPush'}</Typography></Breadcrumbs>
        <Typography variant="overline" sx={{ color: '#ffc85a', letterSpacing: '.14em', fontWeight: 700 }}>{article.category || 'PixlPush'}{article.readTime ? ` · ${article.readTime}` : ''}</Typography>
        <Typography component="h1" sx={{ mt: 1.5, color: '#fff', fontSize: { xs: 'var(--fs-40)', md: 'var(--fs-56)' }, lineHeight: 1.08, fontWeight: 750, letterSpacing: '-.035em' }}>{article.title}</Typography>
        <Typography sx={{ mt: 2.5, color: 'rgba(255,255,255,.72)', fontSize: 'var(--fs-18)', lineHeight: 1.7 }}>{article.description}</Typography>
      </Container>
    </Box>
    <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
      <Box component="img" src={article.thumbnailUrl} alt={`${article.title} thumbnail`} sx={{ display: 'block', width: '100%', maxWidth: 960, height: { xs: 230, md: 470 }, objectFit: 'cover', borderRadius: 3, border: '1px solid rgba(255,255,255,.14)', mx: 'auto', mb: { xs: 5, md: 7 } }} />
      <Stack gap={4} sx={{ maxWidth: 780, mx: 'auto' }}>
        {article.content.map((block, index) => block.type === 'image' ? <Box component="figure" key={`image-${index}`} sx={{ m: 0 }}>
          <Box component="img" src={block.url} alt={block.alt || ''} loading="lazy" sx={{ display: 'block', width: '100%', maxHeight: 520, objectFit: 'cover', borderRadius: 3, border: '1px solid rgba(255,255,255,.14)' }} />
          {block.caption && <Typography component="figcaption" sx={{ mt: 1.2, color: 'rgba(255,255,255,.5)', fontSize: 'var(--fs-13)' }}>{block.caption}</Typography>}
        </Box> : <Typography key={`text-${index}`} component="p" sx={{ m: 0, color: 'rgba(255,255,255,.78)', fontSize: { xs: 'var(--fs-16)', md: 'var(--fs-18)' }, lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{block.text}</Typography>)}
        <Button component={NextLink} href="/blog" startIcon={<ArrowBackRounded />} sx={{ alignSelf: 'flex-start', color: '#ffc85a', fontWeight: 700 }}>All blog guides</Button>
      </Stack>
    </Container>
    <CTA title="Turn useful insights into better journeys." description="Bring campaigns, audiences and lifecycle automation together with PixlPush." />
  </SiteShell>;
}
