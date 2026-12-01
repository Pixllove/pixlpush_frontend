import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import IndustryLandingPage, { type IndustryKey } from '@/components/website/IndustryLandingPage';
import { SiteShell } from '@/components/website/SiteShell';

const industries: IndustryKey[] = ['gaming', 'media', 'ecommerce', 'mobile', 'financial'];
const industryMetadata: Record<IndustryKey, { name: string; intro: string }> = {
  gaming: { name: 'Gaming', intro: 'Welcome new players, build habits around the moments they enjoy and bring lapsed players back with timely, behavior-based messaging.' },
  media: { name: 'News & Media', intro: 'Build direct relationships with readers and viewers through timely alerts, relevant editorial updates and journeys shaped by their interests.' },
  ecommerce: { name: 'eCommerce', intro: 'Connect browsing, cart and purchase behavior to helpful messages that recover intent, encourage a second order and grow customer value.' },
  mobile: { name: 'Mobile Apps', intro: 'Turn app activity into connected mobile push and email journeys that help people get started, discover more and keep using your product.' },
  financial: { name: 'Financial Services', intro: 'Support the customer lifecycle with clear onboarding, relevant product education and timely service messages across push and email.' },
};

export function generateStaticParams() {
  return industries.map((industry) => ({ industry }));
}

export async function generateMetadata({ params }: { params: Promise<{ industry: string }> }): Promise<Metadata> {
  const { industry } = await params;
  const content = industryMetadata[industry as IndustryKey];
  if (!content) return { title: 'Industry solutions | PixlPush' };
  return {
    title: `PixlPush for ${content.name} | Customer Engagement`,
    description: content.intro,
    alternates: { canonical: `/industries/${industry}` },
    openGraph: { title: `PixlPush for ${content.name}`, description: content.intro, url: `/industries/${industry}`, type: 'website' },
  };
}

export default async function IndustryPage({ params }: { params: Promise<{ industry: string }> }) {
  const { industry } = await params;
  if (!industries.includes(industry as IndustryKey)) notFound();
  return <SiteShell><IndustryLandingPage industry={industry as IndustryKey} /></SiteShell>;
}
