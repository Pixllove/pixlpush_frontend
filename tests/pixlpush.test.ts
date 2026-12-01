import { describe, expect, it } from 'vitest';
import { cookieYesAnalytics, hasSecretQuery, withoutStripeSecret } from '@/lib/analytics/pixlpush';

describe('PixlPush privacy guards', () => {
  it('holds the SDK back on one-time links', () => {
    expect(hasSecretQuery('?token=abc')).toBe(true);
    expect(hasSecretQuery('?redirect=%2Finvitations%2Faccept%3Ftoken%3Dabc')).toBe(true);
    expect(hasSecretQuery('?code=abc&state=x')).toBe(true);
    expect(hasSecretQuery('?tab=methods&checkout=success')).toBe(false);
  });
  it('drops only the Stripe secret', () => {
    expect(withoutStripeSecret('https://a.co/b?checkout=success&payment_intent_client_secret=x')).toBe('https://a.co/b?checkout=success');
  });
  it('reads CookieYes only after an answer', () => {
    expect(cookieYesAnalytics('a=1; cookieyes-consent=consentid:x,consent:no,action:,analytics:no')).toBeNull();
    expect(cookieYesAnalytics('cookieyes-consent=consentid:x,consent:yes,action:yes,analytics:yes')).toBe(true);
    expect(cookieYesAnalytics('cookieyes-consent=consentid%3Ax%2Caction%3Ayes%2Canalytics%3Ano')).toBe(false);
  });
});
