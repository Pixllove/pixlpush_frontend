'use client';

import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import DashboardFrame from '@/components/dashboard/DashboardFrame';
import ProjectSettingsCenter from '@/components/dashboard/ProjectSettingsCenter';
import { authApi } from '@/lib/auth/api';
import { setSelectedProject } from '@/lib/uiSlice';
import { peekConnection } from './connection';
import { rememberProjectId } from '@/hooks/projects/use-active-project';

type RestoreState = 'loading' | 'restoring' | 'ready' | 'error';

/** Restores the project captured before the full-page provider redirect, before dashboard queries mount. */
export default function SendingDomainCallbackGate() {
  const dispatch = useDispatch();
  const [state, setState] = useState<RestoreState>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const pending = peekConnection();
    if (!pending) {
      setState('ready');
      return;
    }

    let cancelled = false;
    setState('restoring');
    authApi.setActiveProject(pending.projectId).then(() => {
      if (cancelled) return;
      rememberProjectId(pending.projectId);
      dispatch(setSelectedProject(pending.projectId));
      setState('ready');
    }).catch(() => {
      if (!cancelled) setState('error');
    });
    return () => { cancelled = true; };
  }, [attempt, dispatch]);

  if (state === 'ready') {
    return <DashboardFrame requiresProject active="Project Settings" title="Project settings" description="Manage the active Project without changing other Projects in your Account.">
      <ProjectSettingsCenter initialTab="Domain" />
    </DashboardFrame>;
  }

  return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center', p: 3 }}>
    <Stack gap={2} alignItems="center" maxWidth={440}>
      {state === 'error' ? <>
        <Alert severity="error">PixlPush could not restore the project used to start this domain connection. Retry to return to the same project.</Alert>
        <Button variant="contained" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
      </> : <>
        <CircularProgress size={28} />
        <Typography color="text.secondary" role="status">Returning to the project that started the domain connection…</Typography>
      </>}
    </Stack>
  </Box>;
}
