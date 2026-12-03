import type { Metadata } from 'next';
import { SiteShell } from '@/components/website/SiteShell';
import ProductPageContent from '@/components/website/ProductPageContent';

export const metadata: Metadata = {
  title: 'PixlPush Product | Customer Engagement Platform',
  description: 'Explore the PixlPush customer engagement platform for behavior-based audiences, email and push campaigns, automated journeys, localization and analytics.',
  alternates: { canonical: '/product' },
  openGraph: {
    title: 'The PixlPush Customer Engagement Platform',
    description: 'Bring customer signals, audiences, messaging journeys and performance insights together in PixlPush.',
    url: '/product',
    type: 'website',
  },
};

export default function ProductPage() {
  return <SiteShell><ProductPageContent /></SiteShell>;
}
