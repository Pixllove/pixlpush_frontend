'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { PixlPushProvider, usePixlPush } from '@pixlpush/web/react';
import { PixlPush } from '@pixlpush/web';
import pixlpushPackage from '@pixlpush/web/package.json';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { setPixlPushAnalyticsAllowed } from '@/lib/analytics/pixlpush';

const CONSENT_EVENT = 'cookieyes_consent_update';
const PixlPushAvailableContext = createContext(false);
const PixlPushConsentContext = createContext<Consent | null>(null);

export function usePixlPushAvailable() {
  return useContext(PixlPushAvailableContext);
}

export function usePixlPushConsent() {
  return useContext(PixlPushConsentContext);
}

type Consent = { analytics: boolean; email: boolean; push: boolean };

export default function PixlPushBootstrap({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<Consent | null>(null);
  const sdkKey = process.env.NEXT_PUBLIC_PIXLPUSH_SDK_KEY;
  const projectId = process.env.NEXT_PUBLIC_PIXLPUSH_PROJECT_ID;
  // Local setup uses a development SDK key and must send the first SDK
  // request so project onboarding can verify the integration. Firebase's
  // separate analytics debug flag must not disable the PixlPush SDK.
  const localDebugMode = process.env.NODE_ENV !== 'production';

  useEffect(() => {
    if (!localDebugMode) return;

    console.info('[PixlPush SDK] Web package loaded', {
      installed: true,
      package: '@pixlpush/web',
      packageVersion: pixlpushPackage.version,
      sdkKeyConfigured: Boolean(sdkKey?.trim()),
      sdkKeyLength: sdkKey?.trim().length ?? 0,
      projectIdConfigured: Boolean(projectId?.trim()),
      environment: process.env.NODE_ENV,
    });

    if (!sdkKey?.trim()) {
      console.error('[PixlPush SDK] SDK key is missing. Set NEXT_PUBLIC_PIXLPUSH_SDK_KEY and restart Next.js.');
    }
    if (!projectId?.trim()) {
      console.warn('[PixlPush SDK] Project ID is missing. Set NEXT_PUBLIC_PIXLPUSH_PROJECT_ID and restart Next.js.');
    }
  }, [localDebugMode, projectId, sdkKey]);

  useEffect(() => {
    const applyCookieConsent = (value?: unknown) => {
      const next = consentFromValue(value) ?? readCookieYesConsent();
      if (next) {
        setPixlPushAnalyticsAllowed(next.analytics || localDebugMode);
        if (PixlPush.getStatus().configured) void PixlPush.setConsent({ ...next, analytics: next.analytics || localDebugMode });
        setConsent(next);
      } else {
        setPixlPushAnalyticsAllowed(localDebugMode);
      }
    };
    applyCookieConsent();
    const onConsent = (event: Event) => applyCookieConsent((event as CustomEvent).detail);
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, [localDebugMode]);

  if (!sdkKey || (!consent?.analytics && !localDebugMode)) {
    return <PixlPushAvailableContext.Provider value={false}>{children}</PixlPushAvailableContext.Provider>;
  }

  const activeConsent = localDebugMode
    ? { analytics: true, email: false, push: false }
    : consent ?? { analytics: true, email: false, push: false };
  return (
    <PixlPushProvider config={{
      sdkKey,
      projectId,
      environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
      debug: process.env.NODE_ENV !== 'production',
      appName: 'PixlPush',
    }}>
      <PixlPushAvailableContext.Provider value>
        <PixlPushConsentContext.Provider value={activeConsent}>
          <PixlPushRuntime consent={activeConsent}>{children}</PixlPushRuntime>
        </PixlPushConsentContext.Provider>
      </PixlPushAvailableContext.Provider>
    </PixlPushProvider>
  );
}

function PixlPushRuntime({ children, consent }: { children: React.ReactNode; consent: Consent }) {
  const { account, isSuccess } = useCurrentUser();
  const pixlpush = usePixlPush();

  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;

    const unsubscribe = PixlPush.onError((error) => {
      const details = error && typeof error === 'object' ? error as Record<string, unknown> : {};
      console.error('[PixlPush SDK] Runtime error', {
        name: error instanceof Error ? error.name : undefined,
        message: error instanceof Error ? error.message : String(error),
        code: details.code,
        statusCode: details.statusCode,
        isTransient: details.isTransient,
      });
    });

    const logRuntimeStatus = () => {
      const status = PixlPush.getStatus();
      if (status.configured) {
        console.info('[PixlPush SDK] Runtime initialized', {
          configured: status.configured,
          sdkVersion: status.sdkVersion,
          environment: status.environment,
          queueSize: status.queueSize,
        });
        return true;
      }
      return false;
    };

    if (!logRuntimeStatus()) {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (logRuntimeStatus() || attempts >= 50) {
          window.clearInterval(timer);
          if (attempts >= 50 && !PixlPush.getStatus().configured) {
            console.error('[PixlPush SDK] Package is loaded, but SDK initialization did not complete within 5 seconds.');
          }
        }
      }, 100);
      return () => {
        window.clearInterval(timer);
        unsubscribe();
      };
    }

    return unsubscribe;
  }, []);

  useEffect(() => {
    void pixlpush.setConsent(consent);
  }, [consent.analytics, consent.email, consent.push, pixlpush]);

  useEffect(() => {
    if (!isSuccess) return;
    if (!account) {
      void pixlpush.reset();
      return;
    }

    void pixlpush.identify({
      externalUserId: account.id,
      ...(consent.email ? { email: account.email, name: account.name ?? undefined, emailConsent: true } : {}),
    });
  }, [account?.email, account?.id, account?.name, consent.email, isSuccess, pixlpush]);

  return <>{children}</>;
}

function readCookieYesConsent(): Consent | null {
  const raw = document.cookie.split('; ').find((item) => item.startsWith('cookieyes-consent='))?.split('=').slice(1).join('=');
  if (!raw) return null;
  try { return consentFromValue(JSON.parse(decodeURIComponent(raw))); } catch { return null; }
}

function consentFromValue(value: unknown): Consent | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const categories = (record.categories && typeof record.categories === 'object' ? record.categories : record) as Record<string, unknown>;
  const analytics = consentBoolean(categories.analytics);
  if (analytics === null) return null;
  const email = consentBoolean(categories.email_marketing ?? categories.marketing_email ?? categories.email ?? categories.marketing);
  const push = consentBoolean(categories.push);
  return { analytics, email: email === true, push: push === true };
}

function consentBoolean(value: unknown): boolean | null {
  if (value === true || value === 'yes' || value === 'accepted' || value === 'granted') return true;
  if (value === false || value === 'no' || value === 'rejected' || value === 'denied') return false;
  return null;
}
