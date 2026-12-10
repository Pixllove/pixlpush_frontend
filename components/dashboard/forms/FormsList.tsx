'use client';

import { TableProgress, pagingBodySx } from '../TablePaging';
import { sameProject } from '@/lib/query';
import { useState } from 'react';
import Link from 'next/link';
import { AddRounded, ContentCopyRounded, DeleteOutlineRounded, DynamicFormOutlined, EditOutlined, MoreVertRounded, VisibilityOutlined } from '@mui/icons-material';
import {
  Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem,
  Chip, Paper, Skeleton, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import DeleteConfirmDialog from '@/components/dashboard/DeleteConfirmDialog';
import EmptyState, { listEmpty } from '@/components/dashboard/EmptyState';
import SearchField from '@/components/dashboard/SearchField';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { deleteForm, duplicateForm, formsKeys, listForms, setFormStatus, type FormsSort } from '@/lib/forms';
import { publishProblems, type FormDraft, type FormKind, type FormStatus } from './model';
import { FormPreview } from './FormEditor';
import { FormThumbnail, StatusChip, useNotice, useSaveForm } from './shared';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useFormText } from './i18n';

const PAGE_SIZE = 10;

export const conversion = (form: FormDraft) => (form.stats.views ? `${((form.stats.subscribers / form.stats.views) * 100).toFixed(1)}%` : '—');
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function FormsList() {
  const { german, ft } = useFormText();
  const { active } = useActiveProject();
  const projectId = active?.id;
  const client = useQueryClient();
  const kind: FormKind = 'popup';
  const [sort, setSort] = useState<FormsSort>('newest');
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [page, setPage] = useState(0);
  const [notice, notify] = useNotice();
  const params = { type: kind, search: querySearch || undefined, sort, page: page + 1, limit: PAGE_SIZE };
  const forms = useQuery({ queryKey: formsKeys.list(projectId ?? '', params), queryFn: () => listForms(projectId!, params), enabled: Boolean(projectId), placeholderData: sameProject(projectId) });
  // Next page, search or sort: the current forms stay (dimmed) under a progress bar until the new ones arrive.
  const refreshing = forms.isFetching && !forms.isPending;
  const shown = forms.data?.items ?? [];
  const total = forms.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const reset = () => { setPage(0); setSelected(new Set()); };
  const allSelected = shown.length > 0 && shown.every((form) => selected.has(form.id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const removeSelected = useMutation({
    // No bulk endpoint: a page holds at most PAGE_SIZE forms, so one request each is fine.
    mutationFn: async () => (await Promise.allSettled([...selected].map((id) => deleteForm(id, projectId!)))).filter((result) => result.status === 'rejected').length,
    onSuccess: (failed) => {
      const deleted = selected.size - failed;
      trackNamedWebsiteEvent('forms_bulk_delete_succeeded', { deleted_count: deleted, failed_count: failed });
      setBulkDeleting(false);
      setSelected(new Set());
      void client.invalidateQueries({ queryKey: formsKeys.all });
      notify(failed ? `${deleted} ${german ? 'gelöscht, ' : 'deleted, '}${failed} ${german ? 'konnten nicht gelöscht werden. Erneut versuchen.' : 'could not be deleted. Try again.'}` : `${deleted} ${german ? 'Formular' : 'form'}${deleted === 1 ? '' : german ? 'e' : 's'} ${german ? 'gelöscht' : 'deleted'}`);
    },
  });

  return (
    <Box className="pp-forms">
      <Stack className="pp-forms-header" direction="row" justifyContent="flex-end">
        <Button className="pp-forms-create-button" component={Link} href="/dashboard/forms/create" variant="contained" startIcon={<AddRounded />}>{ft('Create form')}</Button>
      </Stack>

      <Paper className="pp-forms-panel">
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} justifyContent="flex-end" alignItems={{ sm: 'center' }} className="pp-forms-toolbar">
          <Stack direction="row" alignItems="center" gap={1} className={`pp-forms-bulk${selected.size ? ' is-active' : ''}`} sx={{ mr: { sm: 'auto' } }}>
            <Checkbox size="small" checked={allSelected} indeterminate={selected.size > 0 && !allSelected} disabled={shown.length === 0}
              onChange={() => { trackNamedWebsiteEvent('forms_select_all_changed', { state: allSelected ? 'cleared' : 'selected', form_count: shown.length }); setSelected(allSelected ? new Set() : new Set(shown.map((form) => form.id))); }} inputProps={{ 'aria-label': 'Select all forms on this page' }} />
            {selected.size === 0 ? <Typography fontSize="var(--fs-14)" color="text.secondary">{ft('Select all')}</Typography> : (
              <>
                <Typography fontSize="var(--fs-14)" fontWeight={600} role="status">{selected.size} {ft('selected')}</Typography>
                <Button size="small" variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={() => { trackNamedWebsiteEvent('forms_bulk_delete_started', { form_count: selected.size }); setBulkDeleting(true); }}>{ft('Delete')}</Button>
                <Button size="small" onClick={() => { trackNamedWebsiteEvent('forms_selection_cleared', { form_count: selected.size }); setSelected(new Set()); }}>{ft('Clear')}</Button>
              </>
            )}
          </Stack>
          <SearchField placeholder={ft('Search forms')} value={search} onChange={setSearch} onSearch={(value) => { setQuerySearch(value); reset(); }} sx={{ width: { xs: '100%', sm: 300 }, maxWidth: '100%' }} />
          <TextField select size="small" label={ft('Sort by')} value={sort} onChange={(event) => { setSort(event.target.value as FormsSort); reset(); }} sx={{ width: { xs: '100%', sm: 190 } }}>
            <MenuItem value="newest">{ft('Newest first')}</MenuItem><MenuItem value="oldest">{ft('Oldest first')}</MenuItem><MenuItem value="name">{ft('Name (A–Z)')}</MenuItem>
          </TextField>
        </Stack>

        {forms.isPending ? (
          <Stack gap={1} sx={{ p: 2 }}>{[0, 1, 2].map((row) => <Skeleton key={row} variant="rounded" height={150} />)}</Stack>
        ) : shown.length === 0 ? (
          <Box sx={{ py: 6 }}>
            <EmptyState {...listEmpty({
              icon: <DynamicFormOutlined />,
              noun: 'forms',
              error: forms.isError && (german ? 'Formulare konnten nicht geladen werden' : 'Forms could not be loaded'),
              onRetry: () => void forms.refetch(),
              search: querySearch,
              onClear: () => { setSearch(''); setQuerySearch(''); reset(); },
              description: ft('Create a pop-up to start collecting subscribers.'),
              create: { label: ft('Create form'), href: '/dashboard/forms/create' },
            })} />
          </Box>
        ) : (
          <Box sx={{ position: 'relative' }}>
          <TableProgress show={refreshing} />
          <Box component="ul" className="pp-forms-rows" aria-label={ft('Forms')} aria-busy={refreshing} sx={pagingBodySx(refreshing)}>
            {shown.map((form) => <FormRow key={form.id} form={form} projectId={projectId!} notify={notify} selected={selected.has(form.id)} onSelect={() => toggle(form.id)} onChanged={() => void client.invalidateQueries({ queryKey: formsKeys.all })} />)}
          </Box>
          </Box>
        )}

        {total > PAGE_SIZE && (
          <Stack direction="row" justifyContent="space-between" alignItems="center" className="pp-forms-footer">
            <Typography color="text.secondary" fontSize="var(--fs-13)">{page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total}</Typography>
            <Stack direction="row" gap={1}>
              <Button size="small" variant="outlined" disabled={refreshing || page === 0} onClick={() => { setPage(page - 1); setSelected(new Set()); }}>{ft('Previous')}</Button>
              <Button size="small" variant="outlined" disabled={refreshing || page >= pages - 1} onClick={() => { setPage(page + 1); setSelected(new Set()); }}>{ft('Next')}</Button>
            </Stack>
          </Stack>
        )}
      </Paper>
      <DeleteConfirmDialog open={bulkDeleting} loading={removeSelected.isPending} onClose={() => setBulkDeleting(false)} onConfirm={() => removeSelected.mutate()}
        title={german ? `${selected.size} ${selected.size === 1 ? 'Formular' : 'Formulare'} löschen?` : `Delete ${selected.size} form${selected.size === 1 ? '' : 's'}?`}
        description={shown.some((form) => selected.has(form.id) && form.status === 'active') ? (german ? 'Veröffentlichte Formulare werden sofort nicht mehr auf deiner Website angezeigt. Dies kann nicht rückgängig gemacht werden.' : 'Live forms stop showing on your site immediately. This cannot be undone.') : (german ? 'Dies kann nicht rückgängig gemacht werden.' : 'This cannot be undone.')} />
      {notice}
    </Box>
  );
}


function FormRow({ form, projectId, notify, onChanged, selected, onSelect }: { form: FormDraft; projectId: string; notify: (message: string) => void; onChanged: () => void; selected: boolean; onSelect: () => void }) {
  const { german, ft } = useFormText();
  const [previewing, setPreviewing] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(form.name);
  const save = useSaveForm(projectId);
  const changeStatus = useMutation({ mutationFn: (status: FormStatus) => setFormStatus(form.id, status, projectId), onSuccess: (_data, status) => { trackNamedWebsiteEvent('form_status_change_succeeded', { form_id: form.id, status }); onChanged(); }, onError: (error) => { trackNamedWebsiteEvent('form_status_change_failed', { form_id: form.id, error_category: analyticsErrorCategory(error) }); notify(error instanceof Error ? error.message : (german ? 'Der Formularstatus konnte nicht aktualisiert werden.' : 'Could not update form status.')); } });
  const duplicate = useMutation({ mutationFn: () => duplicateForm(form.id, projectId), onSuccess: () => { trackNamedWebsiteEvent('form_duplicate_succeeded', { form_id: form.id }); onChanged(); notify(ft('Form duplicated')); }, onError: (error) => trackNamedWebsiteEvent('form_duplicate_failed', { form_id: form.id, error_category: analyticsErrorCategory(error) }) });
  const remove = useMutation({ mutationFn: () => deleteForm(form.id, projectId), onSuccess: () => { trackNamedWebsiteEvent('form_delete_succeeded', { form_id: form.id }); setDeleting(false); onChanged(); notify(ft('Form deleted')); }, onError: (error) => trackNamedWebsiteEvent('form_delete_failed', { form_id: form.id, error_category: analyticsErrorCategory(error) }) });
  const problems = publishProblems(form);
  const live = form.status === 'active';
  const editHref = `/dashboard/forms/${form.id}/edit?step=${form.groups.length === 0 ? 'audience' : 'editor'}`;

  return (
    <Box component="li" className={`pp-forms-row${selected ? ' is-selected' : ''}`}>
      <Box className="pp-forms-row-thumb">
        <FormThumbnail draft={form} width="100%" height={136} scale={0.34} />
        <button type="button" className="pp-forms-row-preview" onClick={() => { trackNamedWebsiteEvent('form_preview_opened', { form_id: form.id }); setPreviewing(true); }} aria-label={`${ft('Preview')} ${form.name}`}><VisibilityOutlined /><span>{ft('Preview')}</span></button>
        <Checkbox size="small" className="pp-forms-row-check" checked={selected} onChange={onSelect} inputProps={{ 'aria-label': `Select ${form.name}` }} />
      </Box>
      <Box className="pp-forms-row-main">
        <Stack direction="row" gap={0.75} alignItems="center"><StatusChip status={form.status} />{form.heldByPixlPush && <Chip size="small" color="error" variant="outlined" label={ft('Paused by PixlPush')} />}</Stack>
        <Typography component={Link} href={`/dashboard/forms/${form.id}`} className="pp-forms-row-name" noWrap>{form.name}</Typography>
        <Typography className="pp-forms-row-date" color="text.secondary">
          {form.behaviour.modes.map((m) => ft(usageShort[m])).join(', ')} <span aria-hidden="true">·</span> {ft('Created')} {formatDate(form.createdAt)}
        </Typography>
        <Stack direction="row" gap={1} sx={{ mt: 1.5 }} alignItems="center" flexWrap="wrap">
          <Button size="small" variant="contained" disableElevation className="pp-forms-overview-button" component={Link} href={`/dashboard/forms/${form.id}`}>{ft('Overview')}</Button>
          <Button size="small" variant="outlined" component={Link} href={editHref}>{ft(form.status === 'draft' ? 'Continue editing' : 'Edit')}</Button>
          <Tooltip title={ft('More actions')}><IconButton aria-label={`${ft('More actions')} for ${form.name}`} aria-haspopup="menu" onClick={(event) => setAnchor(event.currentTarget)}><MoreVertRounded /></IconButton></Tooltip>
        </Stack>
      </Box>
      <Box className="pp-forms-row-stats">
        <Metric label={ft('Subscribers')} value={form.stats.subscribers.toLocaleString()} tone="accent" />
        <Metric label={ft('Views')} value={form.stats.views.toLocaleString()} tone="info" />
        <Metric label={ft('Conversion')} value={conversion(form)} tone="success" />
      </Box>
      <Tooltip title={form.heldByPixlPush ? 'PixlPush has paused this form. You can still edit it, but it can’t go live until our team releases it. Check your notifications for the reason.' : !live && problems.length ? problems[0] : live ? 'Pause form' : 'Make form live'}>
        <span className="pp-forms-row-switch">
          <Switch checked={live} disabled={form.heldByPixlPush || (!live && problems.length > 0) || changeStatus.isPending} inputProps={{ 'aria-label': `${form.name} ${ft('Form is live')}` }}
            onChange={(event) => changeStatus.mutate(event.target.checked ? 'active' : 'paused', { onSuccess: () => notify(event.target.checked ? 'Form is live' : 'Form paused') })} />
        </span>
      </Tooltip>

      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem component={Link} href={editHref}><ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon><ListItemText>{ft('Edit')}</ListItemText></MenuItem>
        <MenuItem onClick={() => { trackNamedWebsiteEvent('form_rename_started', { form_id: form.id }); setName(form.name); setRenaming(true); setAnchor(null); }}><ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon><ListItemText>{ft('Rename')}</ListItemText></MenuItem>
        <MenuItem disabled={form.heldByPixlPush} onClick={() => { duplicate.mutate(); setAnchor(null); }}><ListItemIcon><ContentCopyRounded fontSize="small" /></ListItemIcon><ListItemText>{ft('Duplicate')}</ListItemText></MenuItem>
        <Divider />
        <MenuItem onClick={() => { trackNamedWebsiteEvent('form_delete_started', { form_id: form.id }); setDeleting(true); setAnchor(null); }} className="pp-menu-danger"><ListItemIcon><DeleteOutlineRounded fontSize="small" /></ListItemIcon><ListItemText>{ft('Delete')}</ListItemText></MenuItem>
      </Menu>

      <Dialog open={renaming} onClose={() => setRenaming(false)} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={(event) => { event.preventDefault(); if (name.trim()) { trackNamedWebsiteEvent('form_rename_submitted', { form_id: form.id }); save.mutate({ ...form, name }, { onSuccess: () => { trackNamedWebsiteEvent('form_rename_succeeded', { form_id: form.id }); setRenaming(false); notify('Form renamed'); }, onError: (error) => trackNamedWebsiteEvent('form_rename_failed', { form_id: form.id, error_category: analyticsErrorCategory(error) }) }); } }}>
          <DialogTitle>{german ? 'Formular umbenennen' : 'Rename form'}</DialogTitle>
          <DialogContent><TextField autoFocus fullWidth label={ft('Form name')} value={name} onChange={(event) => setName(event.target.value)} error={!name.trim()} helperText={name.trim() ? undefined : (german ? 'Gib einen Namen ein.' : 'Enter a name.')} sx={{ mt: 1 }} /></DialogContent>
          <DialogActions><Button onClick={() => setRenaming(false)}>{ft('Cancel')}</Button><Button type="submit" variant="contained" disabled={!name.trim() || save.isPending}>{german ? 'Speichern' : 'Save'}</Button></DialogActions>
        </Box>
      </Dialog>
      <FormPreview draft={form} open={previewing} onClose={() => { trackNamedWebsiteEvent('form_preview_closed', { form_id: form.id }); setPreviewing(false); }} />
      <DeleteConfirmDialog open={deleting} loading={remove.isPending} onClose={() => { trackNamedWebsiteEvent('form_delete_cancelled', { form_id: form.id }); setDeleting(false); }} onConfirm={() => remove.mutate()} title={`${ft('Delete')} “${form.name}”?`} description={german ? (live ? 'Das Formular ist veröffentlicht und wird sofort nicht mehr auf deiner Website angezeigt. Dies kann nicht rückgängig gemacht werden.' : 'Dies kann nicht rückgängig gemacht werden.') : (live ? 'The form is live: it stops showing on your site immediately. This cannot be undone.' : 'This cannot be undone.')} />
    </Box>
  );
}

const usageShort = { click: 'Opens on click', auto: 'Pops up on its own', inline: 'Embedded' } as const;

function Metric({ label, value, tone }: { label: string; value: string; tone: 'accent' | 'info' | 'success' }) {
  return <Box className={`pp-forms-metric is-${tone}`}><Typography className="pp-forms-metric-label">{label}</Typography><Typography className="pp-forms-metric-value">{value}</Typography></Box>;
}
