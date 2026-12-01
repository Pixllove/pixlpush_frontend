import { PixlPush } from '@pixlpush/web';
import type { WebsiteAnalyticsEvents } from './events';

/** The product events PixlPush receives; their properties are typed in WebsiteAnalyticsEvents. */
const PIXLPUSH_EVENTS: ReadonlySet<keyof WebsiteAnalyticsEvents> = new Set<keyof WebsiteAnalyticsEvents>([
  'signed_up',
  'project_created',
  'onboarding_completed',
  'pricing_plan_selected',
  'paywall_viewed',
  'checkout_started',
  'subscription_started',
  'subscription_cancelled',
]);

export function trackPixlPushEvent<Name extends keyof WebsiteAnalyticsEvents>(name: Name, properties: WebsiteAnalyticsEvents[Name]) {
  if (PIXLPUSH_EVENTS.has(name)) void PixlPush.track(name, properties);
}

/** One-time links and OAuth returns, also when nested in ?redirect=. */
export function hasSecretQuery(search: string): boolean {
  let decoded = search;
  try { decoded = decodeURIComponent(search); } catch { /* malformed: test as is */ }
  return /[?&](\w*token|\w*secret|support_access|code)=/i.test(decoded);
}

/** Stripe's redirect return carries a client secret the app never reads. */
export function withoutStripeSecret(href: string): string {
  if (!href.includes('_client_secret=')) return href;
  const url = new URL(href);
  url.searchParams.delete('payment_intent_client_secret');
  url.searchParams.delete('setup_intent_client_secret');
  return url.href;
}

/** CookieYes' stored answer; null until the visitor has answered the banner. */
export function cookieYesAnalytics(cookies: string): boolean | null {
  let raw = cookies.split('; ').find((item) => item.startsWith('cookieyes-consent='))?.slice('cookieyes-consent='.length) ?? '';
  try { raw = decodeURIComponent(raw); } catch { /* stored unencoded */ }
  if (!/(^|,)action:yes/.test(raw)) return null;
  const answer = /(^|,)analytics:(yes|no)/.exec(raw)?.[2];
  return answer ? answer === 'yes' : null;
}
