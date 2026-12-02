import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WebhookIntegration from '@/components/integrations/WebhookIntegration';

const state = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
const action = () => ({ mutateAsync: vi.fn(), isPending: false });
vi.mock('@/hooks/projects/use-active-project', () => ({ useActiveProject: () => ({ active: { id: 'p1', name: 'P' } }) }));
vi.mock('@/hooks/auth/use-current-user', () => ({ useCurrentUser: () => ({ account: { id: 'a1' } }) }));
vi.mock('@/hooks/projects/use-project-settings', () => ({
  useIntegration: () => ({ query: { data: state.data, isLoading: false }, connect: action(), setSyncEnabled: action(), syncNow: action(), resyncAll: action(), disconnect: action() }),
}));
vi.mock('@/lib/projects/api', () => ({ dataSyncApi: { sources: vi.fn().mockResolvedValue([]) }, integrationsApi: { revealWebhookToken: vi.fn() } }));
vi.mock('@/components/dashboard/DataSyncMigrations', () => ({ default: () => null }));
vi.mock('@/components/integrations/WebhookPush', () => ({ default: () => null }));
vi.mock('@/components/integrations/WebhookMapping', () => ({ default: () => null, webhookSwitchSx: {} }));

const connected = (extra: Record<string, unknown>) => ({
  provider: 'webhook', name: 'Webhook', connected: true, authType: 'token', status: 'connected', accountLabel: 'api.example.com/events',
  syncEnabled: true, syncing: false, importing: false, fetching: false, applying: 0, lastSyncedAt: '2026-12-02T05:00:00Z', lastCheckedAt: '2026-12-02T05:00:00Z',
  nextSyncAt: '2026-12-02T05:02:00Z', serverUrl: 'https://api.example.com/events', pushUrl: 'https://x/events', lastError: null,
  counts: { created: 0, updated: 0, skipped: 0, pushed: 0 }, connectedAt: '2026-12-01T00:00:00Z', ...extra,
});
const renderIt = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WebhookIntegration />
    </QueryClientProvider>,
  );

describe('Webhook reachable-user limit', () => {
  beforeEach(() => { state.data = {}; });

  it('paused at the limit: warning with counts, upgrade action, one toast, no "Syncing" state', async () => {
    state.data = connected({ state: 'paused_limit', syncPaused: true, limitReached: true, pausedReason: 'reachable_limit', pausedAt: '2026-12-02T05:00:00Z', reachableUsers: 2000, reachableLimit: 2000 });
    const view = renderIt();
    expect(await screen.findByText('Webhook sync paused: reachable-user limit reached')).toBeInTheDocument();
    expect(screen.getAllByText(/2,000 of 2,000 reachable users/).length).toBeGreaterThan(0);
    expect(screen.getByText(/syncing resumes automatically where it stopped/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Upgrade plan' }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Webhook sync paused: plan limit reached')).toHaveLength(1); // the toast
    expect(screen.getByText('Next sync: paused until you upgrade')).toBeInTheDocument();
    expect(screen.queryByText(/Syncing…|Importing…/)).toBeNull();

    // A re-render for the same pause (polling) does not raise another toast.
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <WebhookIntegration />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText('Webhook sync paused: plan limit reached')).toHaveLength(1);
  });

  it('below the limit: no limit warning', async () => {
    state.data = connected({ state: 'completed', syncPaused: false, limitReached: false, reachableUsers: 10, reachableLimit: 2000 });
    renderIt();
    expect(await screen.findByText(/Last synced/)).toBeInTheDocument();
    expect(screen.queryByText(/reachable-user limit reached/)).toBeNull();
  });
});
