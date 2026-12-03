'use client';

import { useState } from 'react';
import { CancelRounded, ContentCopyRounded, ErrorOutlineRounded } from '@mui/icons-material';
import { Box, Card, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import type { DnsRecord } from '@/types/sending-domain';
import { RECORD_STATUS } from './labels';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

function CopyField({ label, value }: { label: string; value: string }) {
  const { language } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      trackNamedWebsiteEvent('sending_domain_dns_record_copied', { field: label.toLowerCase() });
      setTimeout(() => setCopied(false), 1500);
    } catch (cause) {
      trackNamedWebsiteEvent('sending_domain_dns_record_copy_failed', { field: label.toLowerCase(), error_category: analyticsErrorCategory(cause) });
    }
  };
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography color="text.secondary" fontSize="var(--fs-12)" fontWeight={500} sx={{ mb: 0.5 }}>{label}</Typography>
      <Stack direction="row" alignItems="center" gap={1} sx={{ bgcolor: '#303033', color: '#fff', borderRadius: 0.5, minHeight: 44, px: 1.25 }}>
        <Typography component="code" fontSize="var(--fs-13)" sx={{ wordBreak: 'break-all', fontFamily: 'var(--pp-mono)', flex: 1 }}>{value}</Typography>
        <Tooltip title={copied ? (language === 'de' ? 'Kopiert' : 'Copied') : `${language === 'de' ? 'Kopieren' : 'Copy'} ${label.toLowerCase()}`}>
          <IconButton size="small" sx={{ color: '#fff' }} aria-label={`${language === 'de' ? 'Kopieren' : 'Copy'} ${label.toLowerCase()}`} onClick={copy}><ContentCopyRounded fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>
      {copied && <Typography role="status" fontSize="var(--fs-12)" color="success.main">{language === 'de' ? 'Kopiert' : 'Copied'}</Typography>}
    </Box>
  );
}

function problemMessage(record: DnsRecord) {
  if (record.purpose === 'DKIM') return record.type === 'CNAME' ? 'DKIM CNAME record was not found. Make sure you have added it.' : 'DKIM record was not found. Make sure you have added it.';
  if (record.purpose === 'DMARC') return 'DMARC record was not found. You can add it for additional protection.';
  return 'This DNS record is missing or does not match.';
}

/** One DNS record the customer has to publish, with its last check result. */
export default function DnsRecordCard({ record }: { record: DnsRecord }) {
  const { language } = useTranslation();
  const isVerified = record.status === 'verified';
  const status = RECORD_STATUS[record.status ?? (isVerified ? 'verified' : 'pending')];
  return (
    <Card variant="outlined" sx={{ p: 2 }} data-testid={`dns-record-${record.id}`}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} sx={{ mb: 1.5 }}>
        <Stack direction="row" gap={1} alignItems="center">
          {!isVerified && <CancelRounded sx={{ color: 'error.main', fontSize: 20 }} aria-label={language === 'de' ? 'Eintrag erfordert Aufmerksamkeit' : 'Record needs attention'} />}
          <Typography fontWeight={600}>{record.type} {language === 'de' ? 'DNS-Eintrag' : 'DNS record'}</Typography>
          {!record.required && <Typography color="text.secondary" fontSize="var(--fs-12)">{language === 'de' ? 'Optional' : 'Optional'}</Typography>}
        </Stack>
        <Chip size="small" label={isVerified ? (language === 'de' ? 'Bestanden' : 'Passed') : language === 'de' ? ({ pending: 'Ausstehend', propagating: 'Wird verbreitet', failed: 'Fehlgeschlagen' } as Record<string, string>)[record.status ?? 'pending'] ?? status.label : status.label} color={isVerified ? 'success' : status.tone} variant={isVerified || status.tone !== 'default' ? 'filled' : 'outlined'} />
      </Stack>
      {record.required && !isVerified && (
        <Box sx={{ mb: 1.5, px: 1.25, py: 0.75, borderRadius: 0.5, bgcolor: '#fff1f1', border: '1px solid #ffd5d5', color: '#b42318' }}>
          <Stack direction="row" alignItems="center" gap={0.75}>
            <ErrorOutlineRounded sx={{ fontSize: 15 }} />
            <Typography fontSize="var(--fs-12)">{language === 'de' ? (record.status === 'propagating' ? 'DNS-Änderungen können etwas Zeit benötigen.' : record.purpose === 'DKIM' ? 'Der DKIM-Eintrag wurde nicht gefunden. Bitte prüfe, ob er hinzugefügt wurde.' : record.purpose === 'DMARC' ? 'Der DMARC-Eintrag wurde nicht gefunden. Du kannst ihn für zusätzlichen Schutz hinzufügen.' : 'Dieser DNS-Eintrag fehlt oder stimmt nicht überein.') : (record.status === 'propagating' ? 'DNS changes can take a little time to appear.' : problemMessage(record))}</Typography>
          </Stack>
        </Box>
      )}
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.2}>
        <CopyField label={language === 'de' ? 'Name' : 'Name'} value={record.name} />
        <CopyField label={language === 'de' ? 'Wert' : 'Value'} value={record.value} />
      </Stack>
      {record.errorMessage && !isVerified && (
        <Typography color={record.status === 'propagating' ? 'warning.main' : 'error.main'} fontSize="var(--fs-12)" sx={{ mt: 1 }}>
          {record.errorMessage}
        </Typography>
      )}
    </Card>
  );
}
