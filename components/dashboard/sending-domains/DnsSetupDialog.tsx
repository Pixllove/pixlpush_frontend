'use client';

import { formatUserDateTime } from '@/lib/timezone';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AccessTimeRounded, CloseRounded } from '@mui/icons-material';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import { checkDns, getSendingDomain, refreshSesRecords, updateSendingDomain } from '@/lib/sending-domains/api';
import { domainErrorMessage, isConnectionCode, messageForCode } from '@/lib/sending-domains/errors';
import type { SendingDomain } from '@/types/sending-domain';
import DnsRecordCard from './DnsRecordCard';
import { safeDnsUrl } from './DomainAnalysisDialog';
import DomainStatusBadge from './DomainStatusBadge';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** After an automatic connection: how often and how long the records are re-checked on their own. */
const RECHECK_MS = 15_000;
const RECHECK_LIMIT = 20;

const STEPS_EN = [
  'Go to your DNS provider',
  'Create the required records',
  'Copy the records exactly',
  'Return to PixlPush',
  'Check the records and sending readiness',
];
const STEPS_DE = ['Zum DNS-Anbieter gehen', 'Erforderliche Einträge erstellen', 'Einträge exakt kopieren', 'Zu PixlPush zurückkehren', 'Einträge und Versandbereitschaft prüfen'];

interface Props {
  projectId: string;
  domainId: string;
  onClose: () => void;
  onChanged: () => void;
  onRetryAutomatic?: (domain: SendingDomain) => void;
}

/** Guided manual setup: records come from the backend, checks reload from it. */
export default function DnsSetupDialog({ projectId, domainId, onClose, onChanged, onRetryAutomatic }: Props) {
  const { language, t } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = ['projects', 'sending-domains', projectId, domainId];
  const query = useQuery({
    queryKey,
    queryFn: () => getSendingDomain(projectId, domainId),
  });
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [selector, setSelector] = useState<string | null>(null);
  const closeDialog = () => {
    trackNamedWebsiteEvent('sending_domain_dns_dialog_closed');
    onClose();
  };

  const domain = query.data;
  const records = domain?.dnsRecords ?? [];
  const sesDkimRecords = records.filter((record) => record.purpose === 'DKIM' && record.type === 'CNAME');
  const customerVisibleRecords = records.filter((record) => record.purpose !== 'SPF' && record.purpose !== 'DOMAIN_VERIFICATION');
  const needsSesRefresh = records.length > 0 && sesDkimRecords.length < 3;

  const refreshRecords = async () => {
    trackNamedWebsiteEvent('sending_domain_records_refresh_started');
    setChecking(true);
    setCheckError(null);
    try {
      await refreshSesRecords(projectId, domainId);
      await query.refetch();
      trackNamedWebsiteEvent('sending_domain_records_refresh_succeeded');
    } catch (e) {
      trackNamedWebsiteEvent('sending_domain_records_refresh_failed', { error_category: analyticsErrorCategory(e) });
      setCheckError(domainErrorMessage(e));
    } finally {
      onChanged();
      setChecking(false);
    }
  };

  const runCheck = async (source: 'manual' | 'automatic' = 'manual') => {
    if (source === 'manual') trackNamedWebsiteEvent('sending_domain_dns_check_started');
    setChecking(true);
    setCheckError(null);
    try {
      const updated = await checkDns(projectId, domainId);
      queryClient.setQueryData(queryKey, updated);
      if (source === 'manual') trackNamedWebsiteEvent('sending_domain_dns_check_succeeded');
    } catch (e) {
      if (source === 'manual') trackNamedWebsiteEvent('sending_domain_dns_check_failed', { error_category: analyticsErrorCategory(e) });
      setCheckError(domainErrorMessage(e));
    } finally {
      // Always reload from the backend (this also refreshes the dialog's query).
      onChanged();
      setChecking(false);
    }
  };

  // Saving the selector resets the DKIM record, so it is checked again straight away.
  const saveSelector = async () => {
    trackNamedWebsiteEvent('sending_domain_selector_save_started');
    setChecking(true);
    setCheckError(null);
    try {
      await updateSendingDomain(projectId, domainId, { dkimSelector: selector?.trim().toLowerCase() || null });
      setSelector(null);
      await checkDns(projectId, domainId);
      trackNamedWebsiteEvent('sending_domain_selector_save_succeeded');
    } catch (e) {
      trackNamedWebsiteEvent('sending_domain_selector_save_failed', { error_category: analyticsErrorCategory(e) });
      setCheckError(domainErrorMessage(e));
    } finally {
      onChanged();
      setChecking(false);
    }
  };

  // The DNS host publishes the records after an automatic connection, so nobody has to press "Check status".
  const waiting = domain?.connectionMethod === 'automatic' && (domain.status === 'dns_pending' || domain.status === 'partially_verified');
  const rechecks = useRef(0);
  useEffect(() => {
    if (!waiting) return;
    const tick = () => {
      if (rechecks.current++ < RECHECK_LIMIT) void runCheck('automatic');
    };
    tick();
    const timer = setInterval(tick, RECHECK_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const dnsUrl = safeDnsUrl(domain?.dnsSetupUrl);
  const displayRecords = needsSesRefresh ? [] : customerVisibleRecords;
  const automaticProvider = domain?.provider ?? (domain?.providerName?.toLowerCase() === 'ionos' ? 'ionos' : null);
  // The key belongs to the customer's email provider (TXT) and has not been found yet.
  const providerDkim = records.find((r) => r.purpose === 'DKIM' && r.type === 'TXT');
  const selectorValue = selector ?? domain?.dkimSelector ?? '';
  const selectorValid = /^[a-z0-9-]{0,63}$/i.test(selectorValue.trim());
  const statusMessage = domain && domain.status !== 'verified' ? messageForCode(domain.lastError) : null;

  return (
    <Dialog
      open
      onClose={checking ? undefined : closeDialog}
      fullWidth
      maxWidth="md"
      scroll="paper"
      PaperProps={{ sx: { display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 32px)' } }}
    >
      <DialogTitle>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1.5}>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <span>{language === 'de' ? 'DNS-Einträge für' : 'DNS records for'} {domain?.domain ?? '…'}</span>
            {domain && <DomainStatusBadge status={domain.status} lastError={domain.lastError} />}
          </Stack>
          <IconButton aria-label={language === 'de' ? 'Schließen' : 'Close'} onClick={closeDialog} disabled={checking} size="small">
            <CloseRounded />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {query.isPending && (
          <Stack alignItems="center" justifyContent="center" sx={{ minHeight: 240 }} role="status"><CircularProgress size={28} /></Stack>
        )}
        {query.isError && (
          <Stack gap={1.5}>
            <Alert severity="error">{domainErrorMessage(query.error)}</Alert>
            <Button variant="outlined" onClick={() => { trackNamedWebsiteEvent('sending_domain_dns_load_retry_clicked'); void query.refetch(); }} sx={{ alignSelf: 'flex-start' }}>{t('dashboard.settings.retry')}</Button>
          </Stack>
        )}
        {domain && (
          <Stack gap={2.5}>
            <Stepper alternativeLabel activeStep={domain.status === 'verified' ? STEPS_EN.length : domain.lastCheckedAt ? 4 : 1}>
              {(language === 'de' ? STEPS_DE : STEPS_EN).map((label) => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
            </Stepper>

            {waiting && (
              <Alert severity="info">
                {language === 'de' ? `${domain.providerName ?? 'Dein DNS-Anbieter'} veröffentlicht die Einträge. Wir prüfen alle paar Sekunden erneut; das kann einige Minuten dauern.` : `${domain.providerName ?? 'Your DNS provider'} is publishing the records. We check again every few seconds; this can take a few minutes.`}
              </Alert>
            )}
            {!waiting && domain.status !== 'verified' && domain.providerName && dnsUrl && (
              <Alert severity="info" action={<Button color="inherit" size="small" href={dnsUrl} target="_blank" rel="noopener noreferrer">{t('dashboard.settings.openDnsSettings')}</Button>}>
                {language === 'de' ? `Dein DNS wird bei ${domain.providerName} gehostet. Füge dort die folgenden Einträge hinzu.` : `Your DNS is hosted at ${domain.providerName}. Add the records below there.`}
              </Alert>
            )}
            {domain.status === 'verified' && (
              <Alert severity="success">{domain.domain}: {language === 'de' ? 'Domain authentifiziert und zum Senden bereit. Sende unter E-Mail eine Test-E-Mail an dich selbst.' : 'Domain authenticated and ready to send. Send yourself a test email under Email.'}</Alert>
            )}
            {domain.status === 'verification_failed' && (isConnectionCode(domain.lastError)
              ? <Alert severity="warning">{language === 'de' ? 'Die PixlPush-E-Mail-Zustellung ist noch nicht bereit.' : 'PixlPush email delivery is not ready yet.'} {statusMessage}</Alert>
              : <Alert severity="error">{language === 'de' ? 'Verifizierung fehlgeschlagen.' : 'Verification failed.'} {statusMessage}</Alert>)}
            {domain.status === 'dns_check_failed' && <Alert severity="error">{messageForCode('DNS_LOOKUP_FAILED')}</Alert>}
            {domain.status === 'dns_pending' && domain.lastCheckedAt && <Alert severity="info">{messageForCode('DNS_RECORD_NOT_FOUND')}</Alert>}
            {needsSesRefresh && (
              <Alert severity="warning" action={<Button color="inherit" size="small" onClick={refreshRecords} disabled={checking}>{t('dashboard.settings.refreshEmailRecords')}</Button>}>
                {language === 'de' ? 'Diese Domain enthält noch Einträge aus der vorherigen anbieterbasierten Einrichtung. Aktualisiere die Einrichtung, um die aktuellen DKIM-Einträge zu laden.' : 'This domain still has records from the previous provider-based setup. Refresh the setup to load the current DKIM records.'}
              </Alert>
            )}
            {checkError && (
              <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { void runCheck(); }} disabled={checking}>{t('dashboard.settings.retry')}</Button>}>
                {checkError}
              </Alert>
            )}

            <Stack component="ul" gap={0.5} sx={{ m: 0, pl: 2.5, color: 'text.secondary', fontSize: "var(--fs-13)" }}>
              {language === 'de' ? <><li>DNS-Änderungen können mehrere Stunden benötigen.</li><li><code>@</code> steht für die Root-Domain ({domain.domain}). Manche Anbieter erwarten stattdessen einen leeren Namen.</li><li>Kopiere CNAME- und TXT-Werte exakt, ohne zusätzliche Leerzeichen oder Anführungszeichen.</li><li>Wähle für DKIM den DNS-Eintragstyp <code>CNAME</code>. DKIM ist die E-Mail-Authentifizierungsmethode, nicht der DNS-Eintragstyp.</li><li>Kopiere jeden Eintragsnamen und jedes Ziel exakt wie unten angezeigt.</li><li>DMARC ist optional und blockiert Authentifizierung oder Versand nicht.</li><li>Die Domain bleibt nicht authentifiziert, solange ein erforderlicher Eintrag fehlt.</li></> : <><li>DNS changes can take several hours to take effect.</li><li><code>@</code> stands for the root domain ({domain.domain}). Some providers want the name left empty instead.</li><li>Copy CNAME and TXT values exactly, without extra spaces or quotes.</li><li>For DKIM, choose <code>CNAME</code> as the DNS record type. DKIM is the email authentication method, not a DNS record type.</li><li>Copy each record name and target exactly as shown below.</li><li>DMARC is optional and does not block authentication or sending.</li><li>The domain stays unauthenticated while any required record is missing.</li></>}
            </Stack>

            {displayRecords.length === 0 ? (
              <Alert severity="info">{t('dashboard.settings.noDnsRecords')}</Alert>
            ) : (
              <Stack gap={1.5}>{displayRecords.map((record) => <DnsRecordCard key={record.id} record={record} />)}</Stack>
            )}

            {providerDkim && !providerDkim.verified && (
              <Stack gap={1}>
                <Typography fontSize="var(--fs-13)" color="text.secondary">
                  {language === 'de' ? 'DKIM ist bei deinem E-Mail-Anbieter aktiviert, nicht hier. Wir suchen den Schlüssel unter den üblichen Selektoren. Wenn dein Anbieter einen anderen verwendet, gib ihn ein.' : 'DKIM is enabled at your email provider, not here. We look for the key under the usual selectors. If your provider uses a different one, enter it.'}
                </Typography>
                <Stack direction="row" gap={1} alignItems="flex-start">
                  <TextField
                    size="small"
                    label="DKIM-Selector"
                    placeholder="s1"
                    value={selectorValue}
                    onChange={(e) => setSelector(e.target.value)}
                    error={!selectorValid}
                    helperText={selectorValid ? `${language === 'de' ? 'Geprüft unter' : 'Checked at'} ${selectorValue.trim() || 'selector'}._domainkey.${domain.domain}` : language === 'de' ? 'Nur Buchstaben, Zahlen und Bindestriche.' : 'Letters, numbers and hyphens only.'}
                    disabled={checking}
                  />
                  <Button variant="outlined" onClick={saveSelector} disabled={checking || !selectorValid || selector === null}>{language === 'de' ? 'Speichern und prüfen' : 'Save and check'}</Button>
                </Stack>
              </Stack>
            )}

            {domain.status !== 'verified' && displayRecords.length > 0 && (
              <Stack gap={0.75} sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Typography fontWeight={600}>{language === 'de' ? 'Warte, bis die Einträge aktiv werden' : 'Wait for the records to become active'}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-13)">
                  {language === 'de' ? 'Es kann bis zu 24 Stunden dauern, normalerweise jedoch nur einige Stunden. Wir informieren dich, sobald deine Domain bereit ist.' : 'It can take up to 24 hours, but usually takes only a couple of hours. We will let you know when your domain is ready.'}
                </Typography>
                <Stack direction="row" alignItems="center" gap={1} sx={{ bgcolor: '#eef0f3', color: 'text.secondary', px: 1.25, py: 0.85, borderRadius: 0.5, fontSize: "var(--fs-13)" }}>
                  <AccessTimeRounded sx={{ fontSize: 16 }} />
                  <Typography fontSize="var(--fs-13)">{language === 'de' ? 'Deine Einträge wurden noch nicht authentifiziert.' : 'Your records haven’t been authenticated yet.'}</Typography>
                </Stack>
              </Stack>
            )}

            {domain.lastCheckedAt && (
              <Typography color="text.secondary" fontSize="var(--fs-12)">{language === 'de' ? 'Zuletzt geprüft' : 'Last checked'} {formatUserDateTime(domain.lastCheckedAt)}</Typography>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ position: 'sticky', bottom: 0, zIndex: 1, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider' }}>
        {automaticProvider && domain?.status !== 'verified' && (
          <Button onClick={() => { trackNamedWebsiteEvent('sending_domain_automatic_connection_retry_clicked'); onRetryAutomatic?.({ ...domain!, provider: automaticProvider! }); }} disabled={checking}>
            {language === 'de' ? 'Automatische Verbindung versuchen' : 'Try automatic connection'}
          </Button>
        )}
        {domain && displayRecords.length > 0 && (
          <Button variant="outlined" onClick={() => { void runCheck(); }} disabled={checking}>
            {checking ? t('dashboard.settings.checkingDns') : t('dashboard.settings.checkStatus')}
          </Button>
        )}
        <Button variant="contained" onClick={closeDialog} disabled={checking}>{t('dashboard.settings.dnsDone')}</Button>
      </DialogActions>
    </Dialog>
  );
}
