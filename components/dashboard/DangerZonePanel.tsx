'use client';

import { formatUserDateTime } from '@/lib/timezone';
import { useState } from 'react';
import { WarningAmberRounded } from '@mui/icons-material';
import { Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { useProject, useProjectStatus } from '@/hooks/projects/use-projects';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** Deactivate the active Project, or restore it during the recovery window. */
export default function DangerZonePanel() {
  const { t } = useTranslation();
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
      setError((cause as ApiError).message ?? t('dashboard.settings.errors.generic'));
    }
  };

  const close = () => { if (open) trackNamedWebsiteEvent('project_deactivation_cancelled', { project_id: active?.id }); setOpen(false); setConfirm(''); setError(undefined); };

  return (
    <Stack gap={2.5}>
      <Box>
        <Typography variant="h3">{t('dashboard.settings.dangerZone')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.settings.dangerDescription')}</Typography>
      </Box>

      {error && !open && <Alert severity="error">{error}</Alert>}

      {deactivated ? (
        <Card className="danger-card">
          <WarningAmberRounded />
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={600}>{name} {t('dashboard.settings.deactivated').replace('{name} ', '')}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
              {recoveryOpen
                ? `${t('dashboard.settings.restoreUntil').replace('{date}', formatUserDateTime(project!.recoveryUntil!))}`
                : t('dashboard.settings.recoveryExpired')}
            </Typography>
          </Box>
          <Button variant="contained" data-firebase-ignore="true" disabled={!isOwner || !recoveryOpen || restore.isPending} onClick={() => { trackNamedWebsiteEvent('project_restore_clicked', { project_id: active?.id }); void run(restore); }}>
            {restore.isPending ? t('dashboard.settings.restoring') : t('dashboard.settings.restoreProject')}
          </Button>
        </Card>
      ) : (
        <Card className="danger-card">
          <WarningAmberRounded />
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={600}>{t('dashboard.settings.deactivate').replace('{name}', name)}</Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>
              {t('dashboard.settings.deactivateDescription')}
            </Typography>
            {project && !isOwner && <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>{t('dashboard.settings.ownerOnlyDeactivate')}</Typography>}
          </Box>
          <Button color="error" variant="outlined" disabled={!isOwner} onClick={() => { trackNamedWebsiteEvent('project_deactivation_dialog_opened', { project_id: active?.id }); setOpen(true); }}>{t('dashboard.settings.deactivateProject')}</Button>
        </Card>
      )}

      <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
        <DialogTitle>{t('dashboard.settings.deactivateQuestion').replace('{name}', name)}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ mt: 1 }}>
            <Alert severity="warning">{t('dashboard.settings.deactivateWarning')}</Alert>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label={t('dashboard.settings.typeToConfirm').replace('{name}', name)}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>{t('dashboard.settings.cancel')}</Button>
          <Button color="error" variant="contained" data-firebase-ignore="true" disabled={confirm !== name || deactivate.isPending} onClick={() => { trackNamedWebsiteEvent('project_deactivation_confirmed', { project_id: active?.id }); void run(deactivate); }}>
            {deactivate.isPending ? t('dashboard.settings.deactivating') : t('dashboard.settings.deactivateProject')}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
