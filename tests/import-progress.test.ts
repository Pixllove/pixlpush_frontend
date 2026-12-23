import { describe, expect, it } from 'vitest';
import { measure, progressNumbers } from '@/components/integrations/ImportProgress';

const p = (over: Record<string, unknown>) => ({ protocolVersion: 2, phase: 'users', sourceUserTotal: 1_000, usersProcessed: 250, ...over }) as never;

describe('sync progress numbers', () => {
  it('shows exact synced, still-to-sync, speed and time left from the measured rate', () => {
    const r = progressNumbers(p({ usersPerMinute: 150 }), 'running', 0);
    expect(r).toMatchObject({ total: 1_000, synced: 250, remaining: 750, percent: 25, perMinute: 150, eta: 300 });
    expect(r.finishAt?.getTime()).toBe(300_000);
  });

  it('is the same for a customer without journeys and never shows a stale speed when not running', () => {
    expect(progressNumbers(p({ usersPerMinute: 150 }), 'waiting')).toMatchObject({ remaining: 750, perMinute: null, eta: null });
  });

  it('never reads 100% before the end, and reads exactly 100% when complete', () => {
    expect(progressNumbers(p({ usersProcessed: 999 }), 'running').percent).toBe(99.9);
    expect(progressNumbers(p({ phase: 'complete', usersProcessed: 990 }), 'running')).toMatchObject({ synced: 1_000, remaining: 0, percent: 100, eta: null });
  });

  it('a stalled import (count unchanged for 3 minutes) keeps showing the last measured speed and time left', () => {
    const r = progressNumbers(p({ usersPerMinute: 150, sampledAt: new Date(0).toISOString(), updatedAt: new Date(199_000).toISOString() }), 'running', 200_000);
    expect(r).toMatchObject({ stalled: true, remaining: 750, perMinute: 150, eta: 300 });
  });

  it('counts the users already in PixlPush exactly, even when the feed counter lags', () => {
    expect(progressNumbers(p({ usersProcessed: 100 }), 'running', 0, 400)).toMatchObject({ synced: 400, remaining: 600, percent: 40 });
  });

  it('measures speed and time left from the real synced count when the feed counter does not move', () => {
    const m = measure([{ t: 0, n: 100 }, { t: 30_000, n: 400 }, { t: 60_000, n: 700 }]);
    expect(m).toEqual({ perMinute: 600, lastMovedAt: 60_000 });
    const r = progressNumbers(p({ usersProcessed: 100, sampledAt: new Date(0).toISOString() }), 'running', 61_000, 700, m);
    expect(r).toMatchObject({ stalled: false, synced: 700, remaining: 300, perMinute: 600, eta: 30 });
  });

  it('a pass that only reads changes moves the bar by how far the feed has read', () => {
    const r = progressNumbers(p({ phase: 'complete', usersProcessed: 1_000, feedRate: 8, feedPercent: 62.5, estimatedSecondsRemaining: 300 }), 'running');
    expect(r).toMatchObject({ catchingUp: true, percent: 62.5, eta: 300 });
  });
});
