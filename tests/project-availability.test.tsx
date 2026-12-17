import React from 'react';
import { Provider } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '@/lib/store';
import { clearSelectedProject, setSelectedProject } from '@/lib/uiSlice';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useProjects } from '@/hooks/projects/use-projects';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { authApi } from '@/lib/auth/api';
import { availableProjects } from '@/lib/projects/availability';
import { invalidateUnavailableProjectQueries, PROJECT_UNAVAILABLE_EVENT } from '@/lib/projects/unavailable';
import { authRequest } from '@/lib/auth/client';
import type { Project } from '@/types/project';

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => navigation }));
vi.mock('@/hooks/projects/use-projects', () => ({ useProjects: vi.fn() }));
vi.mock('@/hooks/auth/use-current-user', () => ({ useCurrentUser: vi.fn() }));
vi.mock('@/lib/auth/api', () => ({ authApi: { setActiveProject: vi.fn() } }));
vi.mock('@/lib/analytics/events', () => ({
  analyticsErrorCategory: () => 'unknown',
  trackNamedWebsiteEvent: vi.fn(),
}));

const projectsHook = vi.mocked(useProjects);
const currentUserHook = vi.mocked(useCurrentUser);
const setActiveProject = vi.mocked(authApi.setActiveProject);

function project(id: string, status: Project['status'] = 'active'): Project {
  return {
    id,
    name: id,
    slug: id,
    status,
    role: 'owner',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deactivatedAt: null,
    recoveryUntil: null,
    subscription: { plan: 'free', status: 'active' },
  };
}

function renderActiveProject(queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return {
    queryClient,
    ...renderHook(() => useActiveProject(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </Provider>
      ),
    }),
  };
}

beforeEach(() => {
  store.dispatch(clearSelectedProject());
  window.localStorage.clear();
  window.history.replaceState({}, '', '/dashboard');
  navigation.replace.mockReset();
  setActiveProject.mockReset();
  setActiveProject.mockResolvedValue({ activeProjectId: 'p2', project: { id: 'p2', name: 'p2', slug: 'p2', role: 'owner', status: 'active', suspensionReason: null, deactivatedAt: null, recoveryUntil: null } });
  currentUserHook.mockReturnValue({ data: { activeProjectId: null } as ReturnType<typeof useCurrentUser>['data'], isPending: false } as ReturnType<typeof useCurrentUser>);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('project availability', () => {
  it('filters deactivated and deleted projects while preserving available order', () => {
    expect(availableProjects([project('p1'), project('p2', 'deactivated'), project('p3', 'deleted'), project('p4', 'suspended')]).map((item) => item.id)).toEqual(['p1', 'p4']);
  });

  it('clears a deleted selected project and automatically selects the next available project', async () => {
    store.dispatch(setSelectedProject('deleted'));
    window.localStorage.setItem('pixlpush:active-project-id', 'deleted');
    projectsHook.mockReturnValue({ data: [project('replacement')], isPending: false, isError: false } as ReturnType<typeof useProjects>);

    const { result } = renderActiveProject();

    await waitFor(() => expect(result.current.active?.id).toBe('replacement'));
    expect(store.getState().ui.selectedProject).toBe('replacement');
    expect(window.localStorage.getItem('pixlpush:active-project-id')).toBe('replacement');
  });

  it('shows the no-project state after the selected project disappears and no replacement exists', async () => {
    store.dispatch(setSelectedProject('deleted'));
    window.localStorage.setItem('pixlpush:active-project-id', 'deleted');
    projectsHook.mockReturnValue({ data: [], isPending: false, isError: false } as unknown as ReturnType<typeof useProjects>);

    const { result } = renderActiveProject();

    await waitFor(() => expect(result.current.isEmpty).toBe(true));
    expect(store.getState().ui.selectedProject).toBeNull();
    expect(window.localStorage.getItem('pixlpush:active-project-id')).toBeNull();
  });

  it('does not open a direct project link for a deleted project', async () => {
    window.history.replaceState({}, '', '/dashboard/forms?project=deleted');
    projectsHook.mockReturnValue({ data: [project('replacement')], isPending: false, isError: false } as ReturnType<typeof useProjects>);

    const { result } = renderActiveProject();

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/dashboard'));
    expect(result.current.active?.id).toBe('replacement');
    expect(store.getState().ui.selectedProject).not.toBe('deleted');
  });

  it('redirects a direct link when the cached list is stale and selection returns PROJECT_DELETED', async () => {
    window.history.replaceState({}, '', '/dashboard/forms?project=deleted');
    projectsHook.mockReturnValue({ data: [project('deleted')], isPending: false, isError: false } as ReturnType<typeof useProjects>);
    setActiveProject.mockRejectedValue({ status: 404, code: 'PROJECT_DELETED', message: 'Project deleted' });

    const { result } = renderActiveProject();

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/dashboard'));
    expect(result.current.active).toBeUndefined();
    expect(store.getState().ui.selectedProject).toBeNull();
  });

  it('switches only to an available project and persists the new selection', async () => {
    store.dispatch(setSelectedProject('p1'));
    window.localStorage.setItem('pixlpush:active-project-id', 'p1');
    projectsHook.mockReturnValue({ data: [project('p1'), project('p2')], isPending: false, isError: false } as ReturnType<typeof useProjects>);

    const { result } = renderActiveProject();
    await waitFor(() => expect(result.current.active?.id).toBe('p1'));

    await act(async () => result.current.selectProject('p2'));
    expect(setActiveProject).toHaveBeenCalledWith('p2');
    expect(store.getState().ui.selectedProject).toBe('p2');
    expect(window.localStorage.getItem('pixlpush:active-project-id')).toBe('p2');
  });

  it('removes stale project data and invalidates the project query tree', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['projects', 'deleted', 'details'], { id: 'deleted', name: 'stale' });
    queryClient.setQueryData(['projects', 'list'], [project('deleted'), project('replacement'), project('hidden', 'deactivated')]);

    invalidateUnavailableProjectQueries(queryClient, 'deleted');

    expect(queryClient.getQueryData(['projects', 'deleted', 'details'])).toBeUndefined();
    expect(queryClient.getQueryData(['projects', 'list'])).toEqual([project('replacement')]);
    expect(queryClient.getQueryState(['projects', 'list'])?.isInvalidated).toBe(true);
  });

  it.each(['PROJECT_NOT_FOUND', 'PROJECT_DELETED'] as const)('emits a project-unavailable event for %s errors', async (code) => {
    const events: CustomEvent[] = [];
    const listener = (event: Event) => events.push(event as CustomEvent);
    window.addEventListener(PROJECT_UNAVAILABLE_EVENT, listener);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code, message: 'Project unavailable' } }), { status: 404, headers: { 'Content-Type': 'application/json' } })));

    await expect(authRequest('/deleted/overview', undefined, '/api/projects')).rejects.toMatchObject({ status: 404, code });
    expect(events[0]?.detail).toEqual({ projectId: 'deleted', code });
    window.removeEventListener(PROJECT_UNAVAILABLE_EVENT, listener);
  });
});
