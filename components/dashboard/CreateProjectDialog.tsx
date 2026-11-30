'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useDispatch } from 'react-redux';
import { setSelectedProject } from '@/lib/uiSlice';
import { useCreateProject } from '@/hooks/projects/use-projects';
import { authApi } from '@/lib/auth/api';
import SubmitButton from '@/components/auth/SubmitButton';
import type { ApiError } from '@/types/auth';
import type { Project } from '@/types/project';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';

/**
 * Creates a Project and selects it. The caller becomes its owner, so the
 * new Project is immediately the one the dashboard is looking at.
 */
export default function CreateProjectDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (project: Project) => void }) {
  const dispatch = useDispatch();
  const createProject = useCreateProject();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) trackNamedWebsiteEvent('project_creation_dialog_opened');
  }, [open]);

  const close = () => {
    setName('');
    setError(undefined);
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(undefined);

    try {
      trackNamedWebsiteEvent('project_creation_submitted', { result: 'attempted' });
      const project = await createProject.mutateAsync({ name: name.trim() });
      // Switch to it straight away: creating a Project is how someone with none
      // gets started, so leaving the old selection would strand them.
      await authApi.setActiveProject(project.id);
      dispatch(setSelectedProject(project.id));
      trackNamedWebsiteEvent('project_creation_succeeded', { project_id: project.id, result: 'succeeded' });
      trackNamedWebsiteEvent('project_selection_succeeded', { project_id: project.id, source: 'project_creation', was_current: 'no' });
      close();
      onCreated?.(project);
    } catch (cause) {
      trackNamedWebsiteEvent('project_creation_failed', { result: 'failed', error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message ?? 'Could not create the project. Please try again.');
    }
  };

  return (
    <Dialog open={open} onClose={() => { if (!createProject.isPending) { trackNamedWebsiteEvent('project_creation_cancelled', { source: 'dialog_dismiss' }); close(); } }} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>Create project</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Project name"
              placeholder="e.g. Acme Mobile"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={createProject.isPending}
              fullWidth
              autoFocus
              helperText="Each Project has its own users, events, plan and billing."
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { trackNamedWebsiteEvent('project_creation_cancelled', { source: 'cancel_button' }); close(); }} disabled={createProject.isPending}>Cancel</Button>
          <SubmitButton
            type="submit"
            variant="contained"
            pending={createProject.isPending}
            disabled={!name.trim() || createProject.isPending}
          >
            Create project
          </SubmitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
