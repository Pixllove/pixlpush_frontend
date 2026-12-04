'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowForwardRounded, CheckCircleRounded, OpenInNewRounded, ReplayRounded } from '@mui/icons-material';
import { Button, Chip, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { hasReadySendingDomain, initialOnboardingState, onboardingCompletedSteps, onboardingPercentage, onboardingStepsOf, pushReadyOf, type OnboardingState } from '@/lib/onboarding';
import { firebaseApi, onboardingApi } from '@/lib/projects/api';
import { listSendingDomains } from '@/lib/sending-domains/api';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { onboardingGuideCopyByKindDe, onboardingTitleByKindDe } from './onboardingStepConfig';

export default function OnboardingGuide() {
  const { language } = useTranslation();
  const router = useRouter();
  const de = language === 'de';
  const [state, setState] = useState<OnboardingState>(initialOnboardingState);
  const { active } = useActiveProject();
  const projectId = active?.id;
  const progress = useQuery({
    queryKey: ['projects', projectId, 'onboarding'],
    queryFn: () => onboardingApi.get(projectId!),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
  const firebase = useQuery({
    queryKey: ['projects', projectId, 'firebase'],
    queryFn: () => firebaseApi.get(projectId!),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
  const sendingDomains = useQuery({
    queryKey: ['projects', 'sending-domains', projectId],
    queryFn: () => listSendingDomains(projectId!),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
  useEffect(() => {
    if (!projectId) {
      setState(initialOnboardingState);
      return;
    }
    setState(progress.data
      ? { ...initialOnboardingState, ...progress.data, projectName: progress.data.projectName || active?.name || '' }
      : { ...initialOnboardingState, projectName: active?.name || '' });
  }, [active?.name, projectId, progress.data]);
  const hasProject = Boolean(projectId);
  const displayState = state;
  const activeSteps = onboardingStepsOf(displayState.platforms, displayState.channels).map(({ kind, title }, index) => ({
    step: [de ? onboardingTitleByKindDe[kind] : title, ...(de ? onboardingGuideCopyByKindDe[kind] : [
      kind === 'basics' ? 'Choose a clear name for this product workspace.' :
        kind === 'products' ? 'Add a website or app-store link for setup context.' :
          kind === 'channels' ? 'Select push, email, or in-app messaging for your team.' :
            kind === 'domain' ? 'Prepare a sending domain and review the DNS steps.' :
              kind === 'mobile-push' ? 'Connect Firebase, or an APNs key for iOS apps without Firebase, so your app can deliver push notifications.' :
                kind === 'app-sdk' ? 'Install the SDK in your app and send your first product signal.' : 'Add PixlPush to your website for events and Web Push.',
      kind === 'basics' ? 'Project name' : kind === 'products' ? 'Product link' : kind === 'channels' ? 'Channel preferences' : kind === 'domain' ? 'Email deliverability' : kind === 'mobile-push' ? 'Push delivery' : 'Product events',
    ])],
    kind,
    number: index + 1,
  }));
  const firebaseConnected = pushReadyOf(firebase.data);
  const sendingDomainReady = hasReadySendingDomain(sendingDomains.data);
  const completedSteps = hasProject
    ? new Set(onboardingCompletedSteps(displayState, firebaseConnected, sendingDomainReady))
    : new Set<number>();
  const complete = completedSteps.size;
  const percentage = hasProject ? onboardingPercentage(displayState, firebaseConnected, sendingDomainReady) : 0;

  return <div className="dashboard-onboarding">
    <Paper className="guide-welcome" elevation={0}>
      <div><Typography className="guide-eyebrow">{de ? 'DEINE EINRICHTUNG AUF EINEN BLICK' : 'YOUR SETUP, AT A GLANCE'}</Typography><Typography variant="h4" fontWeight={750}>{de ? 'Einrichtungsleitfaden' : 'Onboarding Guide'}</Typography><Typography color="text.secondary" sx={{ mt: 1 }}>{de ? 'Setze dort fort, wo du aufgehört hast. Dein Fortschritt wird in diesem Projekt gespeichert.' : 'Pick up where you left off. Your progress is saved to this project.'}</Typography></div>
      <Button href="/onboarding" variant="contained" endIcon={<ArrowForwardRounded />}>{displayState.deferredSteps.length ? (de ? 'Mit Max zurückkehren' : 'Resume deferred steps with Max') : displayState.completed.length ? (de ? 'Mit Max fortfahren' : 'Continue with Max') : (de ? 'Mit Max beginnen' : 'Start with Max')}</Button>
      <div className="guide-project-label"><span>{de ? 'PROJEKT' : 'PROJECT'}</span><strong>{displayState.projectName || (de ? 'Noch nicht benannt' : 'Not named yet')}</strong>{displayState.skipped && <Chip size="small" label={de ? 'Pausiert' : 'Paused'} />}</div>
    </Paper>
    <Paper className="guide-progress-card" elevation={0}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1} alignItems={{ sm: 'center' }}>
      <div><Typography variant="h6" fontWeight={700}>{de ? 'Einrichtungsfortschritt' : 'Setup progress'}</Typography><Typography color="text.secondary" variant="body2">{de ? `${complete} von ${activeSteps.length} Schritten abgeschlossen` : `${complete} of ${activeSteps.length} steps complete`}</Typography></div>
        <strong className="guide-percent">{percentage}%</strong>
      </Stack>
      <LinearProgress variant="determinate" value={percentage} className="onboarding-progress" />
      <div className="guide-timeline">{activeSteps.map(({ step: [title, detail, tag], kind, number }) => {
        const done = completedSteps.has(number);
        const deferred = displayState.deferredSteps.includes(kind);
        const openStep = () => router.push(`/onboarding?step=${number}`);
        return <article
          className={`guide-step is-clickable${done ? ' completed' : ''}${deferred ? ' deferred' : ''}`}
          key={title}
          role="link"
          tabIndex={0}
          aria-label={`${de ? 'Schritt öffnen' : 'Open step'} ${number}: ${title}`}
          onClick={openStep}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openStep();
            }
          }}
        >
          <div className="guide-step-icon">{done ? <CheckCircleRounded/> : <span>{number}</span>}</div>
          <div className="guide-step-copy"><div><Typography fontWeight={700}>{title}</Typography><Chip size="small" label={tag}/></div><Typography color="text.secondary" variant="body2">{detail}</Typography>{deferred && <small>{de ? 'Du kannst diesen Schritt später fortsetzen.' : 'You can resume this step later.'}</small>}{kind === 'basics' && displayState.projectName && <small>{de ? 'Aktueller Wert' : 'Current value'}: {displayState.projectName}</small>}{kind === 'products' && <small>{[displayState.websiteUrl, displayState.androidAppUrl, displayState.iosAppUrl].filter(Boolean).join(' · ') || (de ? 'Noch keine Links hinzugefügt' : 'No links added yet')}</small>}{kind === 'domain' && (displayState.domain || sendingDomainReady) && <small>{displayState.domain ? `${de ? 'Domain' : 'Domain'}: ${displayState.domain}` : (de ? 'Eine verifizierte Versanddomain ist bereit.' : 'A verified sending domain is ready to send.')}</small>}</div>
          <div className="guide-step-status">{kind === 'mobile-push' && firebaseConnected ? <Chip size="small" color="success" label={de ? 'Bereit' : 'Ready'}/> : done ? <Chip size="small" color="success" label={de ? 'Abgeschlossen' : 'Complete'}/> : deferred ? <Chip size="small" variant="outlined" label={de ? 'Zurückgestellt' : 'Deferred'}/> : <Chip size="small" variant="outlined" label={de ? 'Offen' : 'To do'}/>}</div>
        </article>;
      })}</div>
      <div className="guide-note"><ReplayRounded fontSize="small"/><span>{de ? 'Domain- und SDK-Schritte dienen als Anleitung. Firebase-Zugangsdaten werden sicher geprüft, wenn du sie über den Einrichtungsablauf verbindest.' : 'Domain and SDK steps are guidance. Firebase credentials are validated securely when you connect them from the onboarding flow.'}</span><Button size="small" href={displayState.platforms?.includes('web') ? '/dashboard/integrations/web/quickstart' : '/dashboard/integrations/react-native/quickstart'} endIcon={<OpenInNewRounded/>}>{de ? 'SDK-Leitfaden' : 'SDK guide'}</Button></div>
    </Paper>
  </div>;
}
