import type { Metadata } from 'next';
import { SiteShell } from '@/components/website/SiteShell';
import UseCasesPageContent from '@/components/website/UseCasesPageContent';

export const metadata: Metadata = {
  title: 'Customer Engagement Use Cases | PixlPush',
  description: 'Explore customer engagement use cases for app, SaaS and digital product teams—from onboarding and feature adoption to re-engagement, subscription renewals and win-back journeys.',
  alternates: { canonical: '/use-cases' },
  openGraph: {
    title: 'Customer Engagement Use Cases | PixlPush',
    description: 'Find a practical starting point for onboarding, engagement, conversion and customer retention journeys.',
    url: '/use-cases',
    type: 'website',
  },
};

export default function UseCasesPage() {
  return <SiteShell><UseCasesPageContent /></SiteShell>;
}
