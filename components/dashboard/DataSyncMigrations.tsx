'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Skeleton, Stack, Step, StepLabel, Stepper, TextField, Typography } from '@mui/material';
import EmptyState from '@/components/dashboard/EmptyState';
import { dataSyncApi, journeysApi, type SyncMigrationRun, type SyncOverduePolicy, type SyncSourceComparison } from '@/lib/projects/api';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const STEPS = ['Stage', 'Drain', 'Source stopped', 'Compare', 'Approve', 'Live'];
const OVERDUE: Record<SyncOverduePolicy, string> = {
  catch_up: 'Send late, spread over time',
  skip: 'Skip messages that are too old',
  exit: 'Remove users who are too old',
};
const errorText = (error: unknown) => (error as { message?: string })?.message ?? 'Something went wrong. Please try again.';
const pretty = (value: unknown) => JSON.stringify(value, null, 2);

const activeStep = (run: SyncMigrationRun) => {
  if (run.status === 'cutover') return 6;
  if (run.status === 'draft') return 0;
  if (!run.drainConfirmedAt) return 1;
  if (!run.sourceHoldAt) return 2;
  if (!run.comparedAt || new Date(run.comparedAt) < new Date(run.sourceHoldAt)) return 3;
  return 4;
};

const parseStepCounts = (value: string) => Object.fromEntries(value.split(',').map((item) => item.trim()).filter(Boolean).map((item) => {
  const [key, count] = item.split('=').map((part) => part.trim());
  if (!key || !/^\d+$/.test(count ?? '')) throw new Error(`Use step=count. Could not read "${item}".`);
  return [key, Number(count)];
}));

type Action = { kind: 'drain' | 'hold' | 'compare' | 'request' | 'approve' | 'rollback'; run: SyncMigrationRun };

export default function DataSyncMigrations({ projectId, accountId, canEdit, canControl }: { projectId: string; accountId?: string; canEdit: boolean; canControl: boolean }) {
  const de = useTranslation().language === 'de';
  const tx = (en: string, german: string) => de ? german : en;
  const client = useQueryClient();
  const queryKey = ['projects', projectId, 'data-sync', 'migrations'];
  // The one-press "Switch journeys to PixlPush" run is driven by its own card on the Webhook page, never by hand here.
  const runsQuery = useQuery({ queryKey, queryFn: async () => (await dataSyncApi.migrations(projectId)).filter((run) => run.name !== 'Switch journeys to PixlPush'), refetchInterval: (query) => (query.state.data?.some((run) => run.status === 'draining') ? 15_000 : false) });
  const journeysQuery = useQuery({ queryKey: ['projects', projectId, 'migration-journeys'], queryFn: () => journeysApi.list(projectId, { limit: 100 }) });
  const journeyName = (id: string) => journeysQuery.data?.items.find((journey) => journey.id === id)?.name ?? id.slice(0, 8);
  const [name, setName] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [journeyIds, setJourneyIds] = useState<string[]>([]);
  const [editing, setEditing] = useState('');
  const [stagedText, setStagedText] = useState('');
  const [participantsRun, setParticipantsRun] = useState('');
  const [participantsText, setParticipantsText] = useState('[]');
  const [action, setAction] = useState<Action>();
  const [watermark, setWatermark] = useState('');
  const [stopped, setStopped] = useState(false);
  const [migrated, setMigrated] = useState(true);
  const [counts, setCounts] = useState<Record<string, { steps: string; active: string; stepCounts: string; sentMessages: string }>>({});
  const [importProblems, setImportProblems] = useState<string[]>([]);
  const [policy, setPolicy] = useState<SyncOverduePolicy>('catch_up');
  const [maxHours, setMaxHours] = useState('24');
  const [catchUp, setCatchUp] = useState('60');
  const [selfApproved, setSelfApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = () => client.invalidateQueries({ queryKey });
  const run = async (work: () => Promise<unknown>, done?: string, actionName?: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    if (actionName) trackNamedWebsiteEvent('data_sync_action_started', { action: actionName });
    try {
      await work();
      if (done) setNotice(done);
      if (actionName) trackNamedWebsiteEvent('data_sync_action_succeeded', { action: actionName });
      await refresh();
    } catch (cause) {
      if (actionName) trackNamedWebsiteEvent('data_sync_action_failed', { action: actionName, error_category: analyticsErrorCategory(cause) });
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const open = (kind: Action['kind'], target: SyncMigrationRun) => {
    trackNamedWebsiteEvent('data_sync_action_opened', { action: kind });
    setAction({ kind, run: target });
    setDialogError('');
    setWatermark('');
    setStopped(false);
    setSelfApproved(false);
    if (kind === 'compare') setCounts(Object.fromEntries(target.journeyIds.map((id) => [id, { steps: '', active: '0', stepCounts: '', sentMessages: '' }])));
  };

  const submit = async () => {
    if (!action) return;
    const actionName = action.kind;
    trackNamedWebsiteEvent('data_sync_action_started', { action: actionName });
    setBusy(true);
    setDialogError('');
    try {
      const id = action.run.id;
      if (action.kind === 'drain') await dataSyncApi.drainMigration(projectId, id);
      if (action.kind === 'hold') await dataSyncApi.confirmSourceHold(projectId, id, watermark.trim());
      if (action.kind === 'compare') {
        const journeys = Object.fromEntries(Object.entries(counts).map(([journeyId, value]) => [journeyId, { steps: Number(value.steps), active: Number(value.active || 0), stepCounts: parseStepCounts(value.stepCounts), ...(migrated && value.sentMessages ? { sentMessages: Number(value.sentMessages) } : {}) }]));
        const result = await dataSyncApi.compareMigration(projectId, id, { participantsMigrated: migrated, journeys });
        if (!result.matched) {
          trackNamedWebsiteEvent('data_sync_action_failed', { action: actionName, error_category: 'validation' });
          await refresh();
          setDialogError(`Counts do not match: ${result.differences.map((item) => `${journeyName(item.journeyId)} ${item.field} (source ${item.source}, PixlPush ${item.pixlpush})`).join('; ') || 'a journey is missing.'}`);
          return;
        }
      }
      if (action.kind === 'request') await dataSyncApi.requestCutover(projectId, id, { overduePolicy: policy, overdueMaxHours: Number(maxHours), catchUpMinutes: Number(catchUp) });
      if (action.kind === 'approve') await dataSyncApi.cutoverMigration(projectId, id, selfApproved);
      if (action.kind === 'rollback') await dataSyncApi.rollbackMigration(projectId, id);
      setAction(undefined);
      trackNamedWebsiteEvent('data_sync_action_succeeded', { action: actionName });
      await refresh();
    } catch (cause) {
      trackNamedWebsiteEvent('data_sync_action_failed', { action: actionName, error_category: analyticsErrorCategory(cause) });
      setDialogError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const validCounts = Object.values(counts).every((value) => /^\d+$/.test(value.steps) && (!migrated || (/^\d+$/.test(value.active) && /^\d*$/.test(value.sentMessages))));
  const validPolicy = /^\d+$/.test(maxHours) && Number(maxHours) >= 1 && Number(maxHours) <= 720 && /^\d+$/.test(catchUp) && Number(catchUp) >= 1 && Number(catchUp) <= 1440;
  const canSubmit = !busy && (action?.kind === 'hold' ? (!watermark.trim() || stopped) : action?.kind === 'compare' ? validCounts : action?.kind === 'request' ? validPolicy : true);
  const ownRequest = action?.kind === 'approve' && action.run.cutoverRequestedById === accountId;
  const titles: Record<Action['kind'], string> = {
    drain: tx('Start draining?', 'Entleerung starten?'),
    hold: tx('Confirm the source has stopped', 'Bestätige, dass die Quelle gestoppt wurde'),
    compare: tx('Compare source counts', 'Quellmengen vergleichen'),
    request: tx('Request cutover', 'Umstellung anfordern'),
    approve: tx('Approve cutover', 'Umstellung genehmigen'),
    rollback: tx('Roll back this migration?', 'Diese Migration zurücksetzen?'),
  };

  return (
    <Stack gap={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}

      {canControl && (
        <Card className="saas-card">
          <Stack gap={1.5}>
            <Typography variant="subtitle1">{tx('Create a staged migration', 'Eine vorbereitete Migration erstellen')}</Typography>
            <Alert severity="info">
              {tx('Choose an existing PixlPush journey first. This migration maps participants and supported step outcomes to its existing steps; it does not import source message or campaign content, create in-app steps, or preserve source completion, pause, or exit states. Imported participants stay staged. No message is sent until an approved cutover is completed and the journey is explicitly resumed.', 'Wähle zuerst eine bestehende PixlPush-Journey aus. Diese Migration ordnet Teilnehmer und unterstützte Schrittergebnisse den vorhandenen Schritten zu. Inhalte von Quellnachrichten oder Kampagnen werden nicht importiert, In-App-Schritte nicht erstellt und Abschluss-, Pausen- oder Austrittsstatus der Quelle nicht übernommen. Importierte Teilnehmer bleiben vorbereitet. Es wird keine Nachricht gesendet, bis eine genehmigte Umstellung abgeschlossen und die Journey ausdrücklich fortgesetzt wurde.')}
            </Alert>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
              <TextField size="small" label={tx('Run name', 'Name des Laufs')} value={name} onChange={(event) => setName(event.target.value)} inputProps={{ maxLength: 100 }} />
              <TextField size="small" label={tx('Current source system', 'Aktuelles Quellsystem')} value={sourceName} onChange={(event) => setSourceName(event.target.value)} inputProps={{ maxLength: 100 }} />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              {(journeysQuery.data?.items ?? []).map((journey) => (
                <FormControlLabel key={journey.id} label={`${journey.name} · ${journey.status}`} control={<Checkbox checked={journeyIds.includes(journey.id)} onChange={(event) => setJourneyIds((ids) => event.target.checked ? [...ids, journey.id] : ids.filter((id) => id !== journey.id))} />} />
              ))}
            </Box>
            {journeysQuery.isSuccess && !journeysQuery.data.items.length && <Typography variant="body2" color="text.secondary">{tx('Create a journey before starting a migration.', 'Erstelle eine Journey, bevor du eine Migration startest.')}</Typography>}
            <Button variant="contained" sx={{ alignSelf: 'flex-start' }} disabled={busy || !name.trim() || !journeyIds.length} onClick={() => void run(async () => {
              await dataSyncApi.createMigration(projectId, { name: name.trim(), sourceName: sourceName.trim() || 'External source', journeyIds });
              setName(''); setSourceName(''); setJourneyIds([]);
            }, tx('Staged run created.', 'Vorbereiteter Lauf erstellt.'), 'create_migration')}>{tx('Create staged run', 'Vorbereiteten Lauf erstellen')}</Button>
          </Stack>
        </Card>
      )}

      {runsQuery.isLoading ? <Card className="saas-card"><Skeleton height={96} /></Card> : runsQuery.isError ? <Alert severity="error">{errorText(runsQuery.error)}</Alert> : !runsQuery.data?.length ? (
        <Card className="saas-card"><EmptyState size="compact" title={tx('No migration runs yet', 'Noch keine Migrationsläufe')} description={tx('Create a staged run when you are ready to move a journey.', 'Erstelle einen vorbereiteten Lauf, wenn du eine Journey verschieben möchtest.')} /></Card>
      ) : runsQuery.data.map((item) => {
        const step = activeStep(item);
        const report = item.validationReport as { valid?: boolean; errors?: { message?: string; code?: string }[]; warnings?: { message?: string }[] } | null;
        const comparison = item.comparisonReport as SyncSourceComparison | null;
        const requested = Boolean(item.cutoverRequestedAt);
        const staging = item.status === 'draft' || item.status === 'draining';
        return (
          <Card key={item.id} className="saas-card">
            <Stack gap={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1}>
                <Box>
                  <Stack direction="row" gap={1} alignItems="center"><Typography variant="subtitle1">{item.name}</Typography><Chip size="small" label={de ? ({ draft: 'Entwurf', draining: 'Wird entleert', cutover: 'Umgestellt', rolled_back: 'Zurückgesetzt' } as Record<string, string>)[item.status] ?? item.status : item.status.replace('_', ' ')} color={item.status === 'cutover' ? 'success' : item.status === 'rolled_back' ? 'default' : 'warning'} /></Stack>
                  <Typography variant="caption" color="text.secondary">{item.sourceName} · {item.journeyIds.map(journeyName).join(', ')}</Typography>
                </Box>
                <Stack direction="row" gap={0.75} flexWrap="wrap">
                  {canEdit && item.status === 'draft' && <Button size="small" disabled={busy} onClick={() => void run(() => dataSyncApi.validateMigration(projectId, item.id), tx('Validation refreshed.', 'Validierung aktualisiert.'), 'validate_migration')}>{tx('Validate', 'Validieren')}</Button>}
                  {canControl && item.status === 'draft' && <Button size="small" variant="contained" disabled={busy} onClick={() => open('drain', item)}>{tx('Start drain', 'Entleerung starten')}</Button>}
                  {canControl && item.status === 'draining' && !item.drainConfirmedAt && <Button size="small" variant="contained" disabled={busy} onClick={() => void run(() => dataSyncApi.confirmMigrationDrain(projectId, item.id), tx('PixlPush sends have drained.', 'PixlPush-Versendungen wurden entleert.'), 'confirm_drain')}>{tx('Confirm drained', 'Entleerung bestätigen')}</Button>}
                  {canControl && step === 2 && <Button size="small" variant="contained" onClick={() => open('hold', item)}>{tx('Confirm source stopped', 'Quellenstopp bestätigen')}</Button>}
                  {canEdit && item.status === 'draining' && item.sourceHoldAt && <Button size="small" variant={step === 3 ? 'contained' : 'outlined'} onClick={() => open('compare', item)}>{tx('Compare counts', 'Mengen vergleichen')}</Button>}
                  {canControl && step === 4 && !requested && <Button size="small" variant="contained" onClick={() => open('request', item)}>{tx('Request cutover', 'Umstellung anfordern')}</Button>}
                  {canControl && step === 4 && requested && <Button size="small" variant="contained" onClick={() => open('approve', item)}>{tx('Review and approve', 'Prüfen und genehmigen')}</Button>}
                  {canControl && item.status === 'cutover' && <Button size="small" color="error" onClick={() => open('rollback', item)}>{tx('Roll back', 'Zurücksetzen')}</Button>}
                </Stack>
              </Stack>

              {item.status !== 'rolled_back' && <Stepper activeStep={step} alternativeLabel>{STEPS.map((label) => <Step key={label}><StepLabel>{de ? ({ Stage: 'Vorbereiten', Drain: 'Entleeren', 'Source stopped': 'Quelle gestoppt', Compare: 'Vergleichen', Approve: 'Genehmigen', Live: 'Live' } as Record<string, string>)[label] : label}</StepLabel></Step>)}</Stepper>}
              {report?.errors?.length ? <Alert severity="error">{report.errors.map((entry) => entry.message ?? entry.code).join(' ')}</Alert> : report?.warnings?.length && item.status === 'draft' ? <Alert severity="warning">{report.warnings.map((entry) => entry.message).join(' ')}</Alert> : null}
              {comparison?.matched === false && <Alert severity="error">{tx('Source counts do not match. Import the final changes, then compare again.', 'Die Quellmengen stimmen nicht überein. Importiere die letzten Änderungen und vergleiche erneut.')}</Alert>}
              {requested && item.status === 'draining' && <Alert severity="info">{tx('Cutover requested. ', 'Umstellung angefordert. ')}{item.cutoverRequestedById === accountId ? tx('Another owner or admin should approve it.', 'Ein anderer Eigentümer oder Administrator sollte sie genehmigen.') : tx('Review and approve when ready.', 'Prüfe und genehmige sie, sobald du bereit bist.')}</Alert>}
              {item.status === 'cutover' && <Alert severity="success">{tx('PixlPush owns sending. Resume each journey from Journey Automations when you are ready.', 'PixlPush übernimmt den Versand. Setze jede Journey unter Journey-Automatisierungen fort, sobald du bereit bist.')}</Alert>}

              {canControl && staging && (
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button size="small" variant="contained" disabled={busy} onClick={() => void run(async () => {
                    const result = await dataSyncApi.stageFromImport(projectId, item.id);
                    setNotice(tx(`${result.staged} users continue at their current step · ${result.finished} already finished · ${result.duplicates} already added`, `${result.staged} Nutzer setzen am aktuellen Schritt fort · ${result.finished} bereits fertig · ${result.duplicates} bereits hinzugefügt`));
                  }, undefined, 'stage_from_import')}>{tx('Add users from the import', 'Nutzer aus dem Import übernehmen')}</Button>
                  <Button size="small" onClick={() => setParticipantsRun(participantsRun === item.id ? '' : item.id)}>{tx('Import participants (JSON)', 'Teilnehmer importieren (JSON)')}</Button>
                  {canEdit && item.status === 'draft' && <Button size="small" onClick={() => { setEditing(editing === item.id ? '' : item.id); setStagedText(pretty(item.stagedDefinitions)); }}>{tx('Edit definitions', 'Definitionen bearbeiten')}</Button>}
                </Stack>
              )}
              {participantsRun === item.id && (
                <Stack gap={1}>
                  <TextField multiline minRows={4} label={tx('Participants JSON', 'Teilnehmer-JSON')} value={participantsText} onChange={(event) => setParticipantsText(event.target.value)} helperText={tx('Each user must already exist in this project by externalUserId. Supported: journeyId, externalKey, resumeAtStepKey, enteredAt, nextRunAt, entryNumber, and completedSteps (stepKey, status, sentAt, openedAt, clickedAt, sourceMessageId). Source completed/exited/paused status and message content are not imported.', 'Jeder Benutzer muss in diesem Projekt bereits über externalUserId existieren. Unterstützt werden journeyId, externalKey, resumeAtStepKey, enteredAt, nextRunAt, entryNumber und completedSteps (stepKey, status, sentAt, openedAt, clickedAt, sourceMessageId). Abgeschlossene, beendete oder pausierte Quellstatus sowie Nachrichteninhalte werden nicht importiert.')} InputProps={{ sx: { fontFamily: 'var(--pp-mono)', fontSize: 'var(--fs-12)' } }} />
                  {importProblems.length > 0 && <Alert severity="error" onClose={() => setImportProblems([])}>{importProblems.map((problem) => <Typography key={problem} variant="body2">{problem}</Typography>)}</Alert>}
                  <Button size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => void run(async () => {
                    setImportProblems([]);
                    const rows = JSON.parse(participantsText) as Parameters<typeof dataSyncApi.importMigrationParticipants>[2];
                    if (!Array.isArray(rows)) throw new Error('Participants must be a JSON array.');
                    let staged = 0; let messages = 0; let unknown = 0; let duplicates = 0; let rejectedCount = 0;
                    const problems: string[] = [];
                    for (let offset = 0; offset < rows.length; offset += 500) {
                      const result = await dataSyncApi.importMigrationParticipants(projectId, item.id, rows.slice(offset, offset + 500));
                      staged += result.staged; messages += result.messages; unknown += result.unknownUsers; duplicates += result.duplicates; rejectedCount += result.rejectedCount;
                      for (const problem of result.rejected) if (problems.length < 5) problems.push(`Row ${offset + problem.index + 1}: ${problem.message}`);
                    }
                    setImportProblems(rejectedCount ? [`${rejectedCount} rows need fixing.`, ...problems] : []);
                    setNotice(`${staged} staged · ${messages} sent messages recorded · ${unknown} unknown users · ${duplicates} duplicates`);
                  }, undefined, 'import_participants')}>{tx('Stage participants', 'Teilnehmer vorbereiten')}</Button>
                </Stack>
              )}
              {editing === item.id && (
                <Stack gap={1}>
                  <TextField multiline minRows={6} label={tx('Staged definitions JSON', 'JSON der vorbereiteten Definitionen')} value={stagedText} onChange={(event) => setStagedText(event.target.value)} InputProps={{ sx: { fontFamily: 'var(--pp-mono)', fontSize: 'var(--fs-12)' } }} />
                  <Button size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => void run(async () => { await dataSyncApi.stageMigration(projectId, item.id, JSON.parse(stagedText)); setEditing(''); }, tx('Staged definitions saved.', 'Vorbereitete Definitionen gespeichert.'), 'save_definitions')}>{tx('Save definitions', 'Definitionen speichern')}</Button>
                </Stack>
              )}
            </Stack>
          </Card>
        );
      })}

      <Dialog open={Boolean(action)} onClose={() => { if (!busy && action) { trackNamedWebsiteEvent('data_sync_action_cancelled', { action: action.kind }); setAction(undefined); } }} fullWidth maxWidth="sm">
        <DialogTitle>{action ? titles[action.kind] : ''}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ pt: 0.5 }}>
            {dialogError && <Alert severity="error">{dialogError}</Alert>}
            {action?.kind === 'drain' && <Typography variant="body2" color="text.secondary">{tx('These journeys will pause in PixlPush and queued journey messages will be canceled.', 'Diese Journeys werden in PixlPush pausiert und ausstehende Journey-Nachrichten werden abgebrochen.')}</Typography>}
            {action?.kind === 'hold' && <>
              <Typography variant="body2" color="text.secondary">{tx('PixlPush pauses these journeys on your server now, at the exact moment of the switch. Everyone resumes in PixlPush at the step they stopped on. Already paused them yourself? Enter the last processed change instead.', 'PixlPush pausiert diese Journeys jetzt auf deinem Server, genau im Moment des Wechsels. Alle machen in PixlPush an dem Schritt weiter, an dem sie angehalten wurden. Schon selbst pausiert? Gib stattdessen die letzte verarbeitete Änderung ein.')}</Typography>
              <TextField label={tx('Last processed change', 'Letzte verarbeitete Änderung')} placeholder={tx('e.g. change ID or timestamp', 'z. B. Änderungs-ID oder Zeitstempel')} value={watermark} onChange={(event) => setWatermark(event.target.value)} inputProps={{ maxLength: 200 }} helperText={tx('Optional. Leave empty to let PixlPush pause them on your server.', 'Optional. Leer lassen, damit PixlPush sie auf deinem Server pausiert.')} />
              {watermark.trim() && <FormControlLabel control={<Checkbox checked={stopped} onChange={(event) => setStopped(event.target.checked)} />} label={tx('The source can no longer send these journeys.', 'Die Quelle kann diese Journeys nicht mehr senden.')} />}
            </>}
            {action?.kind === 'compare' && <>
              <FormControlLabel control={<Checkbox checked={migrated} onChange={(event) => setMigrated(event.target.checked)} />} label={tx('Current participants are moving to PixlPush', 'Aktuelle Teilnehmer werden zu PixlPush verschoben')} />
              {Object.entries(counts).map(([id, value]) => (
                <Stack key={id} gap={1}>
                  <Typography variant="body2" fontWeight={600}>{journeyName(id)}</Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: migrated ? '1fr 1fr' : '1fr' }, gap: 1 }}>
                    <TextField size="small" label={tx('Source steps', 'Quellschritte')} value={value.steps} onChange={(event) => setCounts((all) => ({ ...all, [id]: { ...value, steps: event.target.value } }))} />
                    {migrated && <TextField size="small" label={tx('Active participants', 'Aktive Teilnehmer')} value={value.active} onChange={(event) => setCounts((all) => ({ ...all, [id]: { ...value, active: event.target.value } }))} />}
                  </Box>
                  {migrated && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 1 }}><TextField size="small" label={tx('Participants per step (optional)', 'Teilnehmer pro Schritt (optional)')} placeholder="welcome=10, wait=3" value={value.stepCounts} onChange={(event) => setCounts((all) => ({ ...all, [id]: { ...value, stepCounts: event.target.value } }))} /><TextField size="small" label={tx('Sent messages (optional)', 'Gesendete Nachrichten (optional)')} value={value.sentMessages} onChange={(event) => setCounts((all) => ({ ...all, [id]: { ...value, sentMessages: event.target.value } }))} /></Box>}
                </Stack>
              ))}
            </>}
            {action?.kind === 'request' && <>
              <TextField select label={tx('When a scheduled step is overdue', 'Wenn ein geplanter Schritt überfällig ist')} value={policy} onChange={(event) => setPolicy(event.target.value as SyncOverduePolicy)}>
                {Object.entries(OVERDUE).map(([value, label]) => <MenuItem key={value} value={value}>{de ? ({ catch_up: 'Verspätete Sendungen zeitlich verteilt nachholen', skip: 'Zu alte Nachrichten überspringen', exit: 'Zu alte Benutzer entfernen' } as Record<string, string>)[value] : label}</MenuItem>)}
              </TextField>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                <TextField label={tx('Too old after (hours)', 'Zu alt nach (Stunden)')} value={maxHours} onChange={(event) => setMaxHours(event.target.value)} disabled={policy === 'catch_up'} />
                <TextField label={tx('Spread late sends over (minutes)', 'Verspätete Sendungen verteilen über (Minuten)')} value={catchUp} onChange={(event) => setCatchUp(event.target.value)} />
              </Box>
            </>}
            {action?.kind === 'approve' && <>
              <Typography variant="body2" color="text.secondary">{tx('PixlPush will own sending for these journeys. They stay paused until someone resumes them. Late steps: ', 'PixlPush übernimmt den Versand für diese Journeys. Sie bleiben pausiert, bis jemand sie fortsetzt. Überfällige Schritte: ')}{de ? ({ catch_up: 'Verspätete Sendungen zeitlich verteilt nachholen', skip: 'Zu alte Nachrichten überspringen', exit: 'Zu alte Benutzer entfernen' } as Record<string, string>)[(action.run.overduePolicy ?? 'catch_up') as SyncOverduePolicy] : OVERDUE[(action.run.overduePolicy ?? 'catch_up') as SyncOverduePolicy]}.</Typography>
              {ownRequest && <FormControlLabel control={<Checkbox checked={selfApproved} onChange={(event) => setSelfApproved(event.target.checked)} />} label={tx('I am the only owner or admin and approve my own request.', 'Ich bin der einzige Eigentümer oder Administrator und genehmige meine eigene Anfrage.')} />}
            </>}
            {action?.kind === 'rollback' && <Typography variant="body2" color="text.secondary">{tx('PixlPush will stop sending and cancel queued messages. The original definitions are restored, and the source system owns these journeys again.', 'PixlPush beendet den Versand und bricht ausstehende Nachrichten ab. Die ursprünglichen Definitionen werden wiederhergestellt und das Quellsystem übernimmt diese Journeys wieder.')}</Typography>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => { if (action) trackNamedWebsiteEvent('data_sync_action_cancelled', { action: action.kind }); setAction(undefined); }}>{tx('Cancel', 'Abbrechen')}</Button>
          <Button variant="contained" color={action?.kind === 'rollback' ? 'error' : 'primary'} disabled={!canSubmit} onClick={() => void submit()}>{busy ? tx('Saving…', 'Speichern…') : action?.kind === 'approve' ? tx('Approve cutover', 'Umstellung genehmigen') : action?.kind === 'rollback' ? tx('Roll back', 'Zurücksetzen') : tx('Continue', 'Weiter')}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
