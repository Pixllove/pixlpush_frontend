'use client';

import DashboardFrame from '@/components/dashboard/DashboardFrame';
import OnboardingGuide from '@/components/onboarding/OnboardingGuide';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export default function OnboardingGuidePageContent() {
  const { language } = useTranslation();
  const de = language === 'de';
  return <DashboardFrame active="Onboarding Guide" title={de ? 'Einrichtungsleitfaden' : 'Onboarding Guide'} description={de ? 'Verfolge deine Einrichtung und setze sie mit Max fort, wann immer du bereit bist.' : 'Track your setup and pick up with Max whenever you’re ready.'}><OnboardingGuide /></DashboardFrame>;
}
