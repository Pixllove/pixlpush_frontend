import type { Metadata } from 'next';
import { BlogPageContent } from '@/components/website/BlogPageContent';
import { getPublishedBlogs } from '@/lib/blog-api';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Customer Engagement & Lifecycle Marketing Blog | PixlPush',
  description: 'Practical guides for customer engagement, lifecycle marketing, retention, and growth.',
};

export default async function BlogPage() {
  const articles = await getPublishedBlogs();
  return <BlogPageContent articles={articles} />;
}
