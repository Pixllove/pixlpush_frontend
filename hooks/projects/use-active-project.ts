'use client';

import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/lib/store';
import { setSelectedProject } from '@/lib/uiSlice';
import { useProjects } from './use-projects';
import type { Project } from '@/types/project';
import { authApi } from '@/lib/auth/api';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';

/**
 * Where to land after switching Project. A page about one record of the old Project (a user, a
 * segment, a form) does not exist in the new one, so go to its list.
 * Query strings (selected campaign, journey, tab) belong to the old Project too.
 * Returns null when the current page works as-is for any Project.
 */
export function pathAfterProjectSwitch(pathname: string, search: string): string | null {
  // /dashboard/users/<id>, /dashboard/users/segments/<id>, /dashboard/forms/<id>/edit …
  const record = pathname.match(/^\/dashboard\/(users|forms)\/.+$/);
  if (record) return `/dashboard/${record[1]}`;
  return search ? pathname : null;
}

const SELECTED_PROJECT_STORAGE_KEY = 'pixlpush:active-project-id';

function readRememberedProjectId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SELECTED_PROJECT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function rememberProjectId(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SELECTED_PROJECT_STORAGE_KEY, projectId);
  } catch {
    // Storage can be unavailable in private browsing; the server preference still works.
  }
}

/** The secondary label beside a Project name: its plan, e.g. "Pro". */
export function planLabel(project: Pick<Project, 'subscription'>): string {
  const plan = project.subscription?.plan;
  return plan ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)}` : 'Project';
}

/**
 * The Account's Projects and which one is active.
 *
 * Every consumer reads the selection from here, so the selector, the sidebar
 * card and the page headings can never disagree. Nothing is invented: with no
 * Projects there is no active one, and callers render their empty state.
 */
export function useActiveProject() {
  const dispatch = useDispatch();
  const selectedId = useSelector((state: RootState) => state.ui.selectedProject);
  const { data: projects, isPending, isError } = useProjects();
  const { data: currentUser, isPending: isCurrentUserPending } = useCurrentUser();
  const handledProjectLink = useRef<string | null>(null);

  // Restore the last selection before the list arrives, so switching pages
  // does not momentarily fall back to a different Project. A ?project= link
  // (e.g. from an access email) wins; an id without access falls back below.
  /**
   * Selecting the first Project when the remembered one is gone covers both a
   * first sign-in and a Project the Account has lost access to.
   */
  useEffect(() => {
    if (!projects?.length) return;
    const rememberedProjectId = readRememberedProjectId();
    // OAuth providers may add arbitrary query parameters to their return URL.
    // A callback must keep the project captured before leaving PixlPush.
    const isSendingDomainCallback = window.location.pathname.includes('/sending-domains/callback');
    const requestedProject = isSendingDomainCallback ? null : new URLSearchParams(window.location.search).get('project');
    if (requestedProject && projects.some((project) => project.id === requestedProject)) {
      if (handledProjectLink.current !== requestedProject) {
        handledProjectLink.current = requestedProject;
        if (requestedProject === selectedId) return;
        void authApi.setActiveProject(requestedProject).then(() => {
          rememberProjectId(requestedProject);
          dispatch(setSelectedProject(requestedProject));
        }).catch(() => undefined);
      }
      return;
    }
    if (selectedId && projects.some((project) => project.id === selectedId)) return;
    if (rememberedProjectId && projects.some((project) => project.id === rememberedProjectId)) {
      dispatch(setSelectedProject(rememberedProjectId));
      return;
    }
    // The projects request can finish before /me. Do not choose the first
    // project until the server has had a chance to return the saved selection.
    if (isCurrentUserPending) return;
    const preferred = currentUser?.activeProjectId && projects.some((project) => project.id === currentUser.activeProjectId)
      ? currentUser.activeProjectId
      : null;
    if (preferred && preferred !== selectedId) {
      rememberProjectId(preferred);
      dispatch(setSelectedProject(preferred));
    } else if (!projects.some((p) => p.id === selectedId)) {
      rememberProjectId(projects[0].id);
      dispatch(setSelectedProject(projects[0].id));
    }
  }, [projects, selectedId, currentUser?.activeProjectId, dispatch, isCurrentUserPending]);

  const selectProject = async (projectId: string, source = 'project_context'): Promise<void> => {
    const project = projects?.find((item) => item.id === projectId);
    if (!project) {
      trackNamedWebsiteEvent('project_selection_failed', { project_id: projectId, source, error_category: 'validation' });
      return;
    }
    const wasCurrent = projectId === selectedId;
    trackNamedWebsiteEvent('project_selection_started', { project_id: projectId, source, was_current: wasCurrent ? 'yes' : 'no' });
    try {
      await authApi.setActiveProject(projectId);
      rememberProjectId(projectId);
      dispatch(setSelectedProject(projectId));
      trackNamedWebsiteEvent('project_selection_succeeded', { project_id: projectId, source, was_current: wasCurrent ? 'yes' : 'no' });
    } catch (error) {
      trackNamedWebsiteEvent('project_selection_failed', { project_id: projectId, source, error_category: analyticsErrorCategory(error) });
      // Keep the previous selection when the server rejects or cannot save it.
    }
  };

  const active = projects?.find((p) => p.id === selectedId);

  return {
    projects: projects ?? [],
    active,
    /** True once loading is done and the Account genuinely has no Projects. */
    isEmpty: !isPending && !isError && projects?.length === 0,
    isPending,
    isError,
    selectProject,
  };
}
