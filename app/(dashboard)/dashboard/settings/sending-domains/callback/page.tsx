import SendingDomainCallbackGate from '@/components/dashboard/sending-domains/SendingDomainCallbackGate';

export const metadata = { title: 'Sending Domain Settings — PixlPush' };

/** Restore the initiating project before mounting the dashboard and finishing OAuth. */
export default function SendingDomainCallbackPage() {
  return <SendingDomainCallbackGate />;
}
