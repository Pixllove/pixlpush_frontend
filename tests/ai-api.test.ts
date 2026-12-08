import { beforeEach, describe, expect, it, vi } from 'vitest';

const authRequest = vi.fn((..._args: unknown[]) => Promise.resolve({}));
vi.mock('@/lib/auth/client', () => ({ authRequest: (...args: unknown[]) => authRequest(...args) }));

import { aiApi } from '@/lib/projects/ai';

describe('AI business-context API', () => {
  beforeEach(() => authRequest.mockClear());

  it('allows website analysis without App Store or Google Play links', async () => {
    await aiApi.analyzeBusinessContext('project-1', {
      kind: 'website',
      url: 'https://pixl-push.com',
      appStoreUrl: null,
      googlePlayUrl: '   ',
    });

    expect(authRequest).toHaveBeenCalledWith(
      '/project-1/ai/business-context/analyze',
      { kind: 'website', url: 'https://pixl-push.com' },
      '/api/projects',
      'POST',
    );
  });

  it('keeps non-empty optional store links when supplied', async () => {
    await aiApi.analyzeBusinessContext('project-1', {
      kind: 'website',
      url: 'https://pixl-push.com',
      appStoreUrl: '  https://apps.apple.com/app/id123  ',
      googlePlayUrl: 'https://play.google.com/store/apps/details?id=example',
    });

    expect(authRequest.mock.calls[0]?.[1]).toEqual({
      kind: 'website',
      url: 'https://pixl-push.com',
      appStoreUrl: 'https://apps.apple.com/app/id123',
      googlePlayUrl: 'https://play.google.com/store/apps/details?id=example',
    });
  });
});
