'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ContentCopyRounded, DeleteOutlineRounded, EditOutlined, VisibilityOutlined } from '@mui/icons-material';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { PopupRules, UsagePicker } from './FormWizard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import DeleteConfirmDialog from '@/components/dashboard/DeleteConfirmDialog';
import EmptyState from '@/components/dashboard/EmptyState';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { deleteForm, duplicateForm, formsKeys, getForm, getFormAnalytics, listGroups, saveForm, setFormStatus } from '@/lib/forms';
import { FormPreview } from './FormEditor';
import { conversion, formatDate } from './FormsList';
import { behaviourErrors, kindLabel, templates, type FormBehaviour, type FormDraft } from './model';
import { FormThumbnail, InstallPanel, StatusChip, StatusControl, useNotice } from './shared';
import { analyticsErrorCategory, trackWebsiteEvent } from '@/lib/analytics/events';
import { useFormText } from './i18n';
import { openingModeLabelList } from './openingModes';

export default function FormOverview({ id }: { id: string }) {
  const { german, ft } = useFormText();
  const { active } = useActiveProject();
  const projectId = active?.id;
  const router = useRouter();
  const client = useQueryClient();
  const form = useQuery({ queryKey: formsKeys.one(projectId ?? '', id), queryFn: () => getForm(id, projectId!), enabled: Boolean(projectId) });
  const analytics = useQuery({ queryKey: formsKeys.analytics(projectId ?? '', id, {}), queryFn: () => getFormAnalytics(id, projectId!), enabled: Boolean(projectId) });
  const groups = useQuery({ queryKey: formsKeys.groupsFor(projectId ?? ''), queryFn: () => listGroups(projectId!), enabled: Boolean(projectId) });
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, notify] = useNotice();
  const statusChange = useMutation({ mutationFn: (status: FormDraft['status']) => setFormStatus(id, status, projectId!), onSuccess: (saved) => { trackWebsiteEvent('form_action_succeeded', { action: 'status_changed' }); client.setQueryData(formsKeys.one(projectId!, id), saved); void client.invalidateQueries({ queryKey: formsKeys.all }); notify(saved.status === 'active' ? 'Form is live' : 'Form paused'); }, onError: (cause) => trackWebsiteEvent('form_action_failed', { action: 'status_changed', error_category: analyticsErrorCategory(cause) }) });
  const duplicate = useMutation({ mutationFn: () => duplicateForm(id, projectId!), onSuccess: (copy) => { trackWebsiteEvent('form_action_succeeded', { action: 'duplicated' }); void client.invalidateQueries({ queryKey: formsKeys.all }); router.push(`/dashboard/forms/${copy.id}`); }, onError: (cause) => trackWebsiteEvent('form_action_failed', { action: 'duplicated', error_category: analyticsErrorCategory(cause) }) });
  // "How it is used" edits save on their own, shortly after the last change, once nothing in them is invalid.
  const [behaviour, setBehaviour] = useState<FormBehaviour | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const saveBehaviour = useMutation({
    mutationFn: (next: FormBehaviour) => saveForm({ ...form.data!, behaviour: next }, projectId!),
    onSuccess: (saved) => { trackWebsiteEvent('form_action_succeeded', { action: 'behaviour_saved' }); client.setQueryData(formsKeys.one(projectId!, id), saved); void client.invalidateQueries({ queryKey: formsKeys.all }); notify('Changes saved'); },
    onError: (cause) => trackWebsiteEvent('form_action_failed', { action: 'behaviour_saved', error_category: analyticsErrorCategory(cause) }),
  });
  useEffect(() => () => clearTimeout(saveTimer.current), []);
  const changeBehaviour = (next: FormBehaviour) => {
    setBehaviour(next);
    clearTimeout(saveTimer.current);
    if (Object.keys(behaviourErrors(next)).length === 0) saveTimer.current = setTimeout(() => saveBehaviour.mutate(next), 700);
  };
  const remove = useMutation({ mutationFn: () => deleteForm(id, projectId!), onSuccess: () => { trackWebsiteEvent('form_action_succeeded', { action: 'deleted' }); void client.invalidateQueries({ queryKey: formsKeys.all }); router.push('/dashboard/forms'); }, onError: (cause) => trackWebsiteEvent('form_action_failed', { action: 'deleted', error_category: analyticsErrorCategory(cause) }) });

  if (form.isError) return <EmptyState tone="error" title={ft('This form could not be opened')} description={(form.error as Error).message} action={{ label: ft('Back to forms'), href: '/dashboard/forms' }} />;
  if (!form.data) return <Box className="pp-form-wizard"><Skeleton height={48} width={280} /><Skeleton variant="rounded" height={320} sx={{ mt: 2 }} /></Box>;
  const draft = behaviour ? { ...form.data, behaviour } : form.data;
  const groupNames = draft.groups.map((groupId) => groups.data?.find((group) => group.id === groupId)?.name).filter(Boolean).join(', ') || ft('None');
  const details: Array<[string, string]> = [
    [ft('Type'), german && kindLabel[draft.kind] === 'Pop-up' ? 'Pop-up' : kindLabel[draft.kind]],
    [ft('How it opens'), openingModeLabelList(draft.behaviour.modes).map(ft).join(', ')],
    [german ? 'Zielgruppen' : 'Groups', groupNames],
    [ft('Template'), templates.find((template) => template.id === draft.template)?.name ?? (german ? 'Benutzerdefiniert' : 'Custom')],
    [ft('Created'), formatDate(draft.createdAt)],
    [ft('Last updated'), formatDate(draft.updatedAt)],
  ];

  return (
    <Box className="pp-form-wizard">
      <Stack direction="row" alignItems="center" gap={0.75} className="pp-form-crumbs"><Link href="/dashboard/forms">{ft('Forms')}</Link><span aria-hidden>/</span><Typography component="span" noWrap>{draft.name}</Typography></Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={2} sx={{ mb: 2.5 }}>
        <Stack direction="row" alignItems="center" gap={1.5} sx={{ minWidth: 0 }}><Typography variant="h1" className="dashboard-title" noWrap>{draft.name}</Typography><StatusChip status={draft.status} /></Stack>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button variant="outlined" startIcon={<VisibilityOutlined />} onClick={() => setPreview(true)}>{ft('Preview')}</Button>
          <Button variant="outlined" startIcon={<ContentCopyRounded />} disabled={duplicate.isPending} onClick={() => duplicate.mutate()}>{ft('Duplicate')}</Button>
          <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={() => setDeleting(true)}>{ft('Delete')}</Button>
          <Button variant="contained" startIcon={<EditOutlined />} component={Link} href={`/dashboard/forms/${id}/edit?step=${draft.groups.length === 0 ? 'audience' : 'editor'}`}>{ft('Edit form')}</Button>
        </Stack>
      </Stack>

      <Box className="pp-form-overview-stats">
        {[[ft('Views'), (analytics.data?.allTime.views ?? draft.stats.views).toLocaleString()], [ft('Subscribers'), (analytics.data?.allTime.subscribers ?? draft.stats.subscribers).toLocaleString()], [ft('Conversion rate'), analytics.data ? `${analytics.data.allTime.conversionRate.toFixed(1)}%` : conversion(draft)]].map(([label, value]) => (
          <Paper key={label} className="pp-form-stat"><Typography className="pp-forms-metric-label">{label}</Typography><Typography className="pp-form-stat-value">{value}</Typography></Paper>
        ))}
      </Box>

      <Box className="pp-form-overview">
        <Stack gap={2}>
          <Paper className="pp-form-step-card">
            <Typography variant="h3" sx={{ mb: 1.5 }}>{ft('Status')}</Typography>
            <StatusControl draft={draft} onChange={(status) => statusChange.mutate(status)} busy={statusChange.isPending} error={statusChange.error instanceof Error ? statusChange.error.message : undefined} />
          </Paper>
          <Paper className="pp-form-step-card">
            <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={2} sx={{ mb: 0.5 }}>
              <Typography variant="h3">{ft('How it is used')}</Typography>
              <Typography variant="body2" color={saveBehaviour.isError ? 'error' : 'text.secondary'} aria-live="polite">
                {saveBehaviour.isPending ? ft('Saving…') : saveBehaviour.isError ? (german ? 'Speichern fehlgeschlagen. Ändere etwas, um es erneut zu versuchen.' : 'Could not save. Change anything to try again.') : ''}
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{german ? 'Wähle eine oder mehrere Optionen. Änderungen werden automatisch gespeichert und der Installationscode entsprechend aktualisiert.' : 'Pick one or more. Changes save on their own and the install code updates to match.'}</Typography>
            <UsagePicker value={draft.behaviour} onChange={changeBehaviour} />
            {draft.behaviour.modes.includes('auto') && (
              <Box sx={{ mt: 2.5 }}>
                <Typography fontWeight={600} sx={{ mb: 1 }}>{ft('Pop-up behaviour')}</Typography>
                <PopupRules value={draft.behaviour} onChange={changeBehaviour} />
              </Box>
            )}
          </Paper>
          <Paper className="pp-form-step-card">
            <Typography variant="h3" sx={{ mb: 1.5 }}>{ft('Install')}</Typography>
            <InstallPanel draft={draft} />
          </Paper>
        </Stack>
        <Stack gap={2}>
          <Paper className="pp-form-step-card">
            <Typography variant="h3" sx={{ mb: 1.5 }}>{ft('Preview')}</Typography>
            <div className="pp-form-template"><FormThumbnail draft={draft} width="100%" height={220} scale={0.5} /><button type="button" className="pp-form-template-hit" onClick={() => setPreview(true)} aria-label={ft('Open preview')} /></div>
          </Paper>
          <Paper className="pp-form-step-card">
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}><Typography variant="h3">{ft('Details')}</Typography><Button size="small" component={Link} href={`/dashboard/forms/${id}/edit?step=details`}>{ft('Edit')}</Button></Stack>
            <dl className="pp-form-dl">{details.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
          </Paper>
        </Stack>
      </Box>

      <FormPreview draft={draft} open={preview} onClose={() => setPreview(false)} />
      <DeleteConfirmDialog open={deleting} loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate()} title={`${ft('Delete')} “${draft.name}”?`} description={german ? 'Das Formular wird nicht mehr auf deiner Website angezeigt und seine Einstellungen werden entfernt. Dies kann nicht rückgängig gemacht werden.' : 'The form stops showing on your site and its settings are removed. This cannot be undone.'} />
      {notice}
    </Box>
  );
}
