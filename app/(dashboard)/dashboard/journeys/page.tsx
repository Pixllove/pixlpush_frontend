import DashboardFrame from '@/components/dashboard/DashboardFrame';
import { JourneysSection } from '@/components/dashboard/DashboardSections';

export const metadata = { title: 'Journey-Automatisierungen — PixlPush' };
export default function JourneysPage() { return <DashboardFrame requiresProject active="Journey Automations" title="Journey Automations" description="Build behavior-aware journeys that keep users moving forward."><JourneysSection /></DashboardFrame>; }
