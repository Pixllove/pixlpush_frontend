import type { Metadata } from 'next';
import { SiteShell } from '@/components/website/SiteShell';
import ResourcesPageContent from '@/components/website/ResourcesPageContent';

export const metadata: Metadata = {
  title: 'PixlPush Resources | Retention and Lifecycle Ideas',
  description: 'Playbooks, product thinking and lifecycle inspiration for teams building digital products.',
  alternates: { canonical: '/resources' },
};

export default function ResourcesPage() {
  return <SiteShell><ResourcesPageContent /></SiteShell>;
}
