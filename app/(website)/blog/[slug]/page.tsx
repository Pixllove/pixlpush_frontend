import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Container } from '@mui/material';
import { SiteShell } from '@/components/website/SiteShell';
import { BlogArticleContent } from '@/components/website/BlogArticleContent';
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
    <BlogArticleContent article={article} />
  </SiteShell>;
}
