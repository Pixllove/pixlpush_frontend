type ProjectWithStatus = { status?: string | null; deletedAt?: string | null; isDeleted?: boolean };

/** Projects in these states must not be used as the active customer context. */
export function isProjectAvailable(project: ProjectWithStatus | null | undefined): boolean {
  return Boolean(project)
    && project?.status !== 'deactivated'
    && project?.status !== 'deleted'
    && !project?.deletedAt
    && project?.isDeleted !== true;
}

/** Keep the filtering at the boundary so every project list uses the same rule. */
export function availableProjects<T extends ProjectWithStatus>(projects: readonly T[] | null | undefined): T[] {
  return (projects ?? []).filter(isProjectAvailable);
}
