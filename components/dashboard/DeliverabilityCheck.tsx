'use client';

import type { ReactNode } from 'react';
import { CheckCircleOutlineRounded, ErrorOutlineRounded, WarningAmberRounded } from '@mui/icons-material';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import type { Finding } from '@/lib/deliverability';
import { useEmailText } from './emailI18n';

export type SenderState = {
  loading: boolean;
  /** The backend's own answer to "may this project send": authenticated domain and PixlPush delivery readiness. */
  ready: boolean;
  /** What the backend says is still missing. */
  blockers?: { code: string; message: string }[];
};

const Row = ({ tone, children }: { tone: 'pass' | 'warn' | 'block'; children: ReactNode }) => (
  <Stack direction="row" gap={1} alignItems="flex-start" component="li" data-tone={tone}>
    {tone === 'pass' ? <CheckCircleOutlineRounded color="success" sx={{ fontSize: 18 }} /> : tone === 'warn' ? <WarningAmberRounded color="warning" sx={{ fontSize: 18 }} /> : <ErrorOutlineRounded color="error" sx={{ fontSize: 18 }} />}
    <Box>{typeof children === 'string' ? <Typography variant="body2">{children}</Typography> : children}</Box>
  </Stack>
);

function findingText(value: string, et: (value: string) => string) {
  const direct = et(value);
  if (direct !== value) return direct;
  const links = value.match(/^Unusually high number of links \((\d+)\)$/);
  if (links) return `${et("Unusually high number of links")} (${links[1]})`;
  const domains = value.match(/^Links point to (\d+) different external domains$/);
  if (domains) return `${et("Links point to different external domains")} (${domains[1]})`;
  const noAlt = value.match(/^(\d+) images have no alt text$/);
  if (noAlt) return `${noAlt[1]} ${et("images have no alt text")}`;
  const chars = value.match(/^The email contains only (\d+) characters of text\.$/);
  if (chars) return `${et("The email contains only characters of text.").replace("characters", chars[1])}`;
  return value;
}

const FindingRow = ({ finding }: { finding: Finding }) => {
  const { et } = useEmailText();
  return (
    <Row tone={finding.level === 'block' ? 'block' : 'warn'}>
      <Typography variant="body2" fontWeight={600}>
        {findingText(finding.title, et)}{finding.level === 'strong' && ` (${et("high risk")})`}
      </Typography>
      <Typography variant="body2" color="text.secondary">{findingText(finding.reason, et)} {findingText(finding.recommendation, et)}</Typography>
      {finding.detail?.length ? <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{finding.detail.join(', ')}</Typography> : null}
    </Row>
  );
};

/**
 * The last check before a campaign goes out. Technical requirements block sending; content findings are
 * recommendations and never do.
 */
export default function DeliverabilityCheck({ findings, sender }: { findings: Finding[]; sender: SenderState }) {
  const { et } = useEmailText();
  const blocks = findings.filter((f) => f.level === 'block');
  const risks = findings.filter((f) => f.level !== 'block');
  const has = (...codes: string[]) => findings.some((f) => codes.includes(f.code));
  const blocked = !sender.loading && (!sender.ready || blocks.length > 0);

  return (
    <Paper className="campaign-review-card" component="section" aria-label={et("Deliverability check")}>
      <Typography variant="h3">{et("Deliverability check")}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">{et("What we checked before this campaign goes out.")}</Typography>

      {blocked && (
        <Alert severity="error" action={sender.ready ? undefined : <Button color="inherit" size="small" href="/dashboard/settings">{et("Open settings")}</Button>}>
          {et("This campaign cannot be sent yet.")} {sender.ready ? et("Fix the items marked below.") : et("The email sending setup for this project is incomplete.")}
        </Alert>
      )}
      {!sender.loading && !blocked && risks.length > 0 && (
        <Alert severity="warning">{et("This email can be sent, but we found possible deliverability risks.")}</Alert>
      )}

      <Stack component="ul" gap={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {sender.loading ? <Skeleton width={280} /> : sender.ready
          ? <Row tone="pass">{et("Domain authenticated and ready to send")}</Row>
          : sender.blockers?.length
            ? sender.blockers.map((b) => <Row key={b.code} tone="block">{b.message}</Row>)
            : <Row tone="block">{et("Email delivery is not ready. Finish the sending-domain setup before sending.")}</Row>}
        {sender.ready && <Row tone="pass">{et("Bounce and complaint handling is active")}</Row>}
        <Row tone="pass">{et("Only recipients with confirmed email consent receive this campaign")}</Row>
        <Row tone="pass">{et("Unsubscribed, bounced and complained recipients are excluded automatically")}</Row>
        {!has('NO_SYSTEM_UNSUBSCRIBE') && <Row tone="pass">{et("Unsubscribe link and one-click unsubscribe headers are added automatically")}</Row>}
        {!has('NO_READABLE_TEXT', 'PLAIN_TEXT_SHORT') && <Row tone="pass">{et("A plain-text version is generated automatically")}</Row>}
        {blocks.map((f) => <FindingRow key={f.code} finding={f} />)}
      </Stack>

      {risks.length > 0 && (
        <>
          <Typography fontWeight={600} fontSize="var(--fs-13)">{et("Deliverability recommendations")}</Typography>
          <Stack component="ul" gap={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {risks.map((f) => <FindingRow key={f.code} finding={f} />)}
          </Stack>
        </>
      )}

      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {et("These recommendations may improve delivery. They cannot guarantee which folder the recipient’s email provider will use.")}
      </Typography>
    </Paper>
  );
}
