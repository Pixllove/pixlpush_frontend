/**
 * placeholderData for paginated lists: while the next page, search or filter loads, keep showing the
 * previous rows, but only when the previous query was for the same project (and the same parent
 * record, e.g. a segment, when given), never rows that belong to something else.
 */
export const sameProject = (projectId: string | undefined, ...parents: (string | undefined)[]) =>
  <T,>(previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
    projectId && [projectId, ...parents].every((id) => id && previousQuery?.queryKey.includes(id)) ? previous : undefined;
