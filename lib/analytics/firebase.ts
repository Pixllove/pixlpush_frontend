'use client';

import {
  initializeAnalytics,
  isSupported,
  logEvent as firebaseLogEvent,
  setAnalyticsCollectionEnabled,
  setConsent,
  setUserId,
  type Analytics,
} from 'firebase/analytics';
import { firebaseApp } from '@/lib/auth/firebase';

export type FirebaseEventProperties = Record<string, string | number | boolean | null | undefined>;

let analyticsPromise: Promise<Analytics | null> | null = null;

function canUseBrowserAnalytics() {
  return typeof window !== 'undefined' && window.isSecureContext;
}

export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (!canUseBrowserAnalytics()) return Promise.resolve(null);
  analyticsPromise ??= isSupported()
    .then((supported) => (supported
      ? initializeAnalytics(firebaseApp(), { config: { send_page_view: false } })
      : null))
    .catch((error) => {
      if (process.env.NODE_ENV !== 'production') console.error('[Firebase Analytics] initialization failed', error);
      return null;
    });
  return analyticsPromise;
}

export function logFirebaseEvent(name: string, properties: FirebaseEventProperties = {}) {
  void getFirebaseAnalytics().then((analytics) => {
    if (!analytics) return;
    firebaseLogEvent(analytics, name, removeUndefined({
      ...properties,
      // Firebase DebugView requires debug-mode traffic. Keep this local-only
      // so production event payloads remain unchanged.
      ...(process.env.NODE_ENV !== 'production' ? { debug_mode: true } : {}),
    }));
  }).catch((error) => {
    if (process.env.NODE_ENV !== 'production') console.error('[Firebase Analytics] event failed', name, error);
  });
}

export function setFirebaseUserId(userId: string | null | undefined) {
  void getFirebaseAnalytics().then((analytics) => {
    if (analytics) void setUserId(analytics, userId ?? null);
  });
}

export function setFirebaseAnalyticsConsent(allowed: boolean) {
  // Set consent before creating Analytics so the automatic initial page event
  // cannot be collected before the visitor's choice is applied.
  setConsent({
    analytics_storage: allowed ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  void getFirebaseAnalytics().then((analytics) => {
    if (!analytics) return;
    void setAnalyticsCollectionEnabled(analytics, allowed);
  });
}

function removeUndefined(properties: FirebaseEventProperties) {
  return Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== undefined));
}
