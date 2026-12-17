import type { QueryClient } from '@tanstack/react-query';
import type { ApiError } from '@/types/auth';
import type { Project } from '@/types/project';
import { availableProjects } from './availability';

export const PROJECT_UNAVAILABLE_EVENT = 'pixlpush:project-unavailable';

export type ProjectUnavailableCode = 'PROJECT_NOT_FOUND' | 'PROJECT_DELETED';

export type ProjectUnavailableDetail = {
  projectId: string | null;
  code: ProjectUnavailableCode;
};

export function isProjectUnavailableError(error: unknown): error is ApiError & { code: ProjectUnavailableCode } {
  const candidate = error as Partial<ApiError> | null | undefined;
  return candidate?.status === 404 && (candidate.code === 'PROJECT_NOT_FOUND' || candidate.code === 'PROJECT_DELETED');
}

/** Extract a project id from the shared /api/projects/:id/... request shape. */
export function projectIdFromRequest(base: string | undefined, path: string): string | null {
  if (base !== '/api/projects') return null;
  const match = path.match(/^\/([^/?]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/** Remove stale data immediately, then force every project query to re-check access. */
export function invalidateUnavailableProjectQueries(queryClient: QueryClient, projectId: string | null): void {
  if (projectId) {
    queryClient.removeQueries({
      predicate: (query) => query.queryKey.some((part) => part === projectId),
    });
  }

  queryClient.setQueryData<Project[]>(['projects', 'list'], (current) => {
    if (!current) return current;
    return availableProjects(current).filter((project) => !projectId || project.id !== projectId);
  });
  void queryClient.invalidateQueries({ queryKey: ['projects'] });
}
