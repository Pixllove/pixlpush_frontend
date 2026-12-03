import { notFound } from 'next/navigation';
import IntegrationScreen from '@/components/dashboard/IntegrationPage';
import { CATALOG, isIntegration } from '@/components/integrations/catalog';

type Props = { params: { provider: string } };

/** Every integration's page (/dashboard/integrations/hubspot, /salesforce, /pipedrive, ...); unknown ids are a 404. */
export function generateMetadata({ params }: Props) {
  return { title: isIntegration(params.provider) ? `${CATALOG[params.provider].name} Integration — PixlPush` : 'Integrations — PixlPush' };
}

export function generateStaticParams() {
  return Object.keys(CATALOG).map((provider) => ({ provider }));
}

export default function IntegrationPage({ params }: Props) {
  if (!isIntegration(params.provider)) notFound();
  return <IntegrationScreen provider={params.provider} />;
}
