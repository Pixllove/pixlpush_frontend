import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ list: vi.fn(), deleteImported: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/dashboard/users' }));
vi.mock('react-redux', () => ({ useSelector: () => null, useDispatch: () => vi.fn() }));
vi.mock('@/hooks/projects/use-active-project', () => ({ useActiveProject: () => ({ active: { id: 'p1', name: 'P' } }) }));
vi.mock('@/lib/projects/api', async (original) => {
  const actual = await original<typeof import('@/lib/projects/api')>();
  const empty = { list: vi.fn().mockResolvedValue([]), listCatalog: vi.fn().mockResolvedValue([]) };
  return {
    ...actual,
    usersApi: { ...actual.usersApi, list: api.list, deleteImported: api.deleteImported },
    userStatsApi: { get: vi.fn().mockResolvedValue({ total: 4, reachable: 1, eventsToday: 0 }) },
    lifecycleSegmentsApi: empty,
    audienceGroupsApi: empty,
    eventsApi: empty,
  };
});

import { UsersSection } from '@/components/dashboard/DashboardSections';

const user = (id: string, sources: string[]) => ({
  id, externalUserId: id, email: null, name: null, country: null, lastActiveAt: null, lifecycleSegment: null,
  sources, deletable: sources.length === 1 && sources[0] === 'import',
});

const renderUsers = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UsersSection />
    </QueryClientProvider>,
  );

describe('Users table sources and imported-user deletion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.list.mockResolvedValue({
      users: [user('imp-1', ['import']), user('imp-2', ['import']), user('app-user', ['sdk', 'webhook']), user('both', ['sdk', 'import'])],
      nextCursor: null,
    });
    api.deleteImported.mockResolvedValue({ deleted: 2, skipped: 0 });
  });

  it('shows short source badges and a delete action only on import-only users, with no row checkboxes', async () => {
    renderUsers();
    const appRow = (await screen.findByText('app-user')).closest('tr')!;
    expect(within(appRow).getByText('SDK')).toBeInTheDocument();
    expect(within(appRow).getByText('Webhook')).toBeInTheDocument();
    expect(within(appRow).queryByRole('button', { name: /Delete/ })).toBeNull();

    const bothRow = screen.getByText('both').closest('tr')!;
    expect(within(bothRow).getByText('Import')).toBeInTheDocument();
    expect(within(bothRow).queryByRole('button', { name: /Delete/ })).toBeNull();

    expect(screen.getByText('imp-1').closest('tr')!.querySelector('button[aria-label="Delete imp-1"]')).not.toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('deletes one imported user after confirming and points to Previous imports for whole files', async () => {
    api.deleteImported.mockResolvedValue({ deleted: 1, skipped: 0 });
    renderUsers();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete imp-1' }));
    expect(screen.getByText('Delete imp-1?')).toBeInTheDocument();
    expect(screen.getByText(/Import users → Previous imports/)).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Delete/ }));
    await waitFor(() => expect(api.deleteImported).toHaveBeenCalledWith('p1', ['imp-1']));
    expect(await screen.findByText('imp-1 deleted.')).toBeInTheDocument();
  });
});
