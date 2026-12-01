import { PixlPush } from '@pixlpush/web';

let analyticsAllowed = false;

export function setPixlPushAnalyticsAllowed(allowed: boolean) {
  analyticsAllowed = allowed;
}

type PixlPushEvents = {
  signed_up: { method: 'email' | 'google' };
  login_completed: { method: 'email' | 'google' };
  onboarding_completed: { platform_count: number; channel_count: number };
  checkout_started: { plan: string; interval: string };
  subscription_started: { plan: string; interval: string };
};

/** Keep the product event contract small and avoid sending form or billing data. */
export function trackPixlPushEvent<Name extends keyof PixlPushEvents>(name: Name, properties: PixlPushEvents[Name]) {
  if (!analyticsAllowed || !process.env.NEXT_PUBLIC_PIXLPUSH_SDK_KEY || !PixlPush.getStatus().configured) return;
  void PixlPush.track(name, properties);
}

export function resetPixlPushIdentity() {
  if (!process.env.NEXT_PUBLIC_PIXLPUSH_SDK_KEY || !PixlPush.getStatus().configured) return Promise.resolve(false);
  return PixlPush.reset();
}

export function deletePixlPushIdentity() {
  if (!process.env.NEXT_PUBLIC_PIXLPUSH_SDK_KEY || !PixlPush.getStatus().configured) return Promise.resolve(false);
  return PixlPush.deleteUser();
}
