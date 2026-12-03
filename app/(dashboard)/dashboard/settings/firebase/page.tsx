import ProjectSettingsPage from '@/components/dashboard/ProjectSettingsPage';

export const metadata = { title: 'Firebase / FCM Settings — PixlPush' };

export default function FirebaseSettingsPage() {
  return <ProjectSettingsPage initialTab="Push setup" />;
}
