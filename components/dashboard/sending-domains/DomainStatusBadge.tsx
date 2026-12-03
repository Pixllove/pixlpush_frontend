import { Chip } from '@mui/material';
import type { SendingDomainStatus } from '@/types/sending-domain';
import { isConnectionCode } from '@/lib/sending-domains/errors';
import { DOMAIN_STATUS } from './labels';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/**
 * `lastError` separates DNS errors from a temporary PixlPush delivery-system
 * blocker; neither is exposed as a project/provider connection to the user.
 */
export default function DomainStatusBadge({ status, lastError }: { status: SendingDomainStatus; lastError?: string | null }) {
  const { language } = useTranslation();
  const { label: defaultLabel, tone } = status === 'verification_failed' && isConnectionCode(lastError)
    ? { label: 'Email delivery not ready', tone: 'warning' as const }
    : DOMAIN_STATUS[status] ?? DOMAIN_STATUS.not_configured;
  const labels: Record<string, string> = language === 'de' ? {
    not_configured: 'Nicht konfiguriert', analyzing: 'Wird analysiert', provider_selection: 'Anbieter auswählen', connection_pending: 'Verbindung läuft', connection_failed: 'Verbindung fehlgeschlagen', dns_pending: 'DNS ausstehend', verification_failed: 'Verifizierung fehlgeschlagen', verified: 'Verifiziert',
  } : {};
  const label = status === 'verification_failed' && isConnectionCode(lastError) ? (language === 'de' ? 'E-Mail-Zustellung nicht bereit' : defaultLabel) : labels[status] ?? defaultLabel;
  return <Chip size="small" label={label} color={tone} variant={tone === 'default' ? 'outlined' : 'filled'} />;
}
