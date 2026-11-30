import { describe, expect, it } from 'vitest';
import { hasReadySendingDomain, onboardingCompletedSteps, onboardingPercentage, onboardingStepsOf } from '@/lib/onboarding';

describe('channel-derived onboarding steps', () => {
  const kinds = (platforms: Array<'web' | 'mobile'>, channels: string[]) =>
    onboardingStepsOf(platforms, channels).map((step) => step.kind);

  it.each([
    [['web'], ['web-push'], ['basics', 'products', 'channels', 'web-sdk']],
    [['web'], ['email'], ['basics', 'products', 'channels', 'domain']],
    [['web'], ['email', 'web-push'], ['basics', 'products', 'channels', 'domain', 'web-sdk']],
    [['mobile'], ['email'], ['basics', 'products', 'channels', 'domain']],
    [['mobile'], ['email', 'mobile-push'], ['basics', 'products', 'channels', 'domain', 'mobile-push', 'app-sdk']],
    [['mobile'], ['mobile-push'], ['basics', 'products', 'channels', 'mobile-push', 'app-sdk']],
    [['web', 'mobile'], ['email', 'web-push', 'mobile-push'], ['basics', 'products', 'channels', 'domain', 'mobile-push', 'app-sdk', 'web-sdk']],
  ])('maps %o + %o to the requested step order', (platforms, channels, expected) => {
    expect(kinds(platforms as Array<'web' | 'mobile'>, channels as string[])).toEqual(expected);
  });

  it('shows only the first three steps before channels are selected', () => {
    expect(onboardingStepsOf(['web', 'mobile'], []).map((step) => step.title)).toEqual([
      'Project basics',
      'Your products',
      'Channels',
    ]);
  });

  it('marks the domain step complete when a sending domain is already verified', () => {
    const state = {
      platforms: ['web'] as Array<'web' | 'mobile'>,
      channels: ['email'],
      completed: [1, 2, 3],
    };

    expect(hasReadySendingDomain([{ status: 'verified' }])).toBe(true);
    expect(onboardingCompletedSteps(state, false, true)).toEqual([1, 2, 3, 4]);
    expect(onboardingPercentage(state, false, true)).toBe(100);
  });

  it('does not treat a pending or failed domain as ready', () => {
    const state = {
      platforms: ['web'] as Array<'web' | 'mobile'>,
      channels: ['email'],
      completed: [1, 2, 3],
    };

    expect(hasReadySendingDomain([{ status: 'dns_pending' }, { status: 'verification_failed' }])).toBe(false);
    expect(onboardingCompletedSteps(state, false, false)).toEqual([1, 2, 3]);
    expect(onboardingPercentage(state, false, false)).toBe(75);
  });
});
