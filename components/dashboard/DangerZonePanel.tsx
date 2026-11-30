'use client';

import { formatUserDateTime } from '@/lib/timezone';
import { useState } from 'react';
import { WarningAmberRounded } from '@mui/icons-material';
import { Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useProject, useProjectStatus } from '@/hooks/projects/use-projects';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';

/** Deactivate the active Project, or restore it during the recovery window. */
export default function DangerZonePanel() {
  const { active } = useActiveProject();
  const { data: project } = useProject(active?.id);
  const { deactivate, restore } = useProjectStatus(active?.id);

  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();

  // The backend enforces owner-only too; this just avoids a pointless 403.
  const isOwner = project?.role === 'owner';
  const deactivated = project?.status === 'deactivated';
  const recoveryOpen = Boolean(project?.recoveryUntil && new Date(project.recoveryUntil) > new Date());
  const name = project?.name ?? 'Project';

  const run = async (mutation: typeof deactivate) => {
    setError(undefined);
    const action = mutation === deactivate ? 'deactivation' : 'restoration';
    trackNamedWebsiteEvent(`project_${action}_submitted`, { project_id: active?.id });
    try {
      await mutation.mutateAsync();
      trackNamedWebsiteEvent(`project_${action}_succeeded`, { project_id: active?.id });
      setOpen(false);
      setConfirm('');
    } catch (cause) {
      trackNamedWebsiteEvent(`project_${action}_failed`, { project_id: active?.id, error_category: analyticsErrorCategory(cause) });
      setError((cause as ApiError).message ?? 'Something went wrong. Please try again.');
    }
  };

  const close = () => { if (open) trackNamedWebsiteEvent('project_deactivation_cancelled', { project_id: active?.id }); setOpen(false); setConfirm(''); setError(undefined); };

  return (
    <Stack gap={2.5}>
      <Box>
        <Typography variant="h3">Danger zone</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">Project deactivation is separate from subscription cancellation.</Typography>
      </Box>

      {error && !open && <Alert severity="error">{error}</Alert>}

      {deactivated ? (
        <Card className="danger-card">
          <WarningAmberRounded />
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={600}>{name} is deactivated</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
              {recoveryOpen
                ? `It can be restored until ${formatUserDateTime(project!.recoveryUntil!)}. Billing is unchanged.`
                : 'The recovery window has expired. Contact PixlPush support.'}
            </Typography>
          </Box>
          <Button variant="contained" data-firebase-ignore="true" disabled={!isOwner || !recoveryOpen || restore.isPending} onClick={() => { trackNamedWebsiteEvent('project_restore_clicked', { project_id: active?.id }); void run(restore); }}>
            {restore.isPending ? 'Restoring…' : 'Restore Project'}
          </Button>
        </Card>
      ) : (
        <Card className="danger-card">
          <WarningAmberRounded />
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={600}>Deactivate {name}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
              The Project enters a 14-day recovery window. After that, normal access cannot be restored. Deactivation does not cancel billing.
            </Typography>
            {project && !isOwner && <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>Only the Project owner can deactivate it.</Typography>}
          </Box>
          <Button color="error" variant="outlined" disabled={!isOwner} onClick={() => { trackNamedWebsiteEvent('project_deactivation_dialog_opened', { project_id: active?.id }); setOpen(true); }}>Deactivate Project</Button>
        </Card>
      )}

      <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
        <DialogTitle>Deactivate {name}?</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ mt: 1 }}>
            <Alert severity="warning">SDK ingestion stops immediately. You have 14 days to restore the Project. Billing is not cancelled.</Alert>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label={`Type "${name}" to confirm`}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button color="error" variant="contained" data-firebase-ignore="true" disabled={confirm !== name || deactivate.isPending} onClick={() => { trackNamedWebsiteEvent('project_deactivation_confirmed', { project_id: active?.id }); void run(deactivate); }}>
            {deactivate.isPending ? 'Deactivating…' : 'Deactivate Project'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
