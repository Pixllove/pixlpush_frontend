'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AddRounded } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded';
import EmptyState from '../EmptyState';
import UserAvatar from '@/components/auth/UserAvatar';
import { Toast } from '@/components/auth/AuthFeedback';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { teamApi } from '@/lib/projects/api';
import type { ApiError } from '@/types/auth';
import type { ProjectInvitation, ProjectMember, ProjectRole } from '@/types/project';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import type { FirebaseEventProperties } from '@/lib/analytics/firebase';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export const ROLE_LABEL: Record<ProjectRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  developer: 'Developer',
  analyst: 'Analyst',
  read_only: 'Read-only',
  billing: 'Billing',
};
const ROLES = Object.keys(ROLE_LABEL) as ProjectRole[];
const MANAGE: ProjectRole[] = ['owner', 'admin'];
const ROLE_TRANSLATION_KEY: Record<ProjectRole, string> = {
  owner: 'owner',
  admin: 'admin',
  developer: 'developer',
  analyst: 'analyst',
  read_only: 'readOnly',
  billing: 'billing',
};

/** Backend codes → short, safe copy. */
const MESSAGES: Record<string, string> = {
  ALREADY_MEMBER: 'User already has access to this project.',
  INSUFFICIENT_ROLE: 'Your role does not allow this change.',
  LAST_OWNER: 'A project must always have at least one owner.',
  CANNOT_CHANGE_OWN_ACCESS: 'You cannot change or remove your own access. Ask another owner or admin.',
  MEMBER_NOT_FOUND: 'This member no longer has access. Refresh the list.',
  INVITATION_NOT_FOUND: 'This invitation no longer exists.',
  INVITATION_NOT_PENDING: 'Only pending or expired invitations can be changed.',
  VALIDATION_ERROR: 'Check the email address and role.',
  EMAIL_NOT_SENT: 'The invitation was renewed, but the email could not be sent.',
  NETWORK_ERROR: 'Cannot reach the server. Check your connection.',
};
export const teamError = (e: unknown) => MESSAGES[(e as ApiError)?.code] ?? 'Something went wrong. Please try again.';

const person = (a: { name: string | null; email: string } | null | undefined) => (a ? a.name ?? a.email : '—');
const date = (iso: string, language: 'en' | 'de') => new Date(iso).toLocaleDateString(language === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

type Confirm = { kind: 'remove'; member: ProjectMember } | { kind: 'revoke'; invitation: ProjectInvitation } | null;

/** Members and invitations of the active Project; managers can change them. */
export default function TeamAccessPanel() {
  const { t, language } = useTranslation();
  const { active } = useActiveProject();
  const projectId = active?.id;
  const myRole = active?.role;
  const canManage = Boolean(myRole && MANAGE.includes(myRole));
  const isOwner = myRole === 'owner';
  const me = useCurrentUser().account?.id;
  const queryClient = useQueryClient();

  const members = useQuery({ queryKey: ['projects', 'team', projectId, 'members'], queryFn: () => teamApi.members(projectId!), enabled: Boolean(projectId) });
  const invitations = useQuery({
    queryKey: ['projects', 'team', projectId, 'invitations'],
    queryFn: () => teamApi.invitations(projectId!),
    enabled: Boolean(projectId) && canManage,
  });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['projects', 'team', projectId] });

  const [inviteOpen, setInviteOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' | 'info' } | null>(null);
  const roleLabel = (role: ProjectRole) => t(`dashboard.team.${ROLE_TRANSLATION_KEY[role]}`);
  const localizedTeamError = (e: unknown) => {
    const code = (e as ApiError)?.code;
    const key: Record<string, string> = {
      ALREADY_MEMBER: 'alreadyMember',
      INSUFFICIENT_ROLE: 'insufficientRole',
      LAST_OWNER: 'lastOwner',
      CANNOT_CHANGE_OWN_ACCESS: 'cannotChangeOwnAccess',
      MEMBER_NOT_FOUND: 'memberNotFound',
      INVITATION_NOT_FOUND: 'invitationNotFound',
      INVITATION_NOT_PENDING: 'invitationNotPending',
      VALIDATION_ERROR: 'validationError',
      EMAIL_NOT_SENT: 'emailNotSent',
      NETWORK_ERROR: 'networkError',
    };
    return t(`dashboard.team.${key[code ?? ''] ?? 'loadError'}`);
  };

  const act = async (key: string, fn: () => Promise<unknown>, success: string, action: string, properties: FirebaseEventProperties = {}) => {
    const specificEvent = {
      change_role: 'team_member_role_change',
      remove_member: 'team_member_remove',
      resend_invitation: 'team_invitation_resend',
      revoke_invitation: 'team_invitation_revoke',
    }[action];
    trackNamedWebsiteEvent('team_access_action_started', { action, ...properties });
    if (specificEvent) trackNamedWebsiteEvent(`${specificEvent}_started`, properties);
    setBusy(key);
    try {
      await fn();
      trackNamedWebsiteEvent('team_access_action_succeeded', { action, ...properties });
      if (specificEvent) trackNamedWebsiteEvent(`${specificEvent}_succeeded`, properties);
      setToast({ message: success, severity: 'success' });
    } catch (e) {
      const errorProperties = { ...properties, error_category: analyticsErrorCategory(e) };
      trackNamedWebsiteEvent('team_access_action_failed', { action, ...errorProperties });
      if (specificEvent) trackNamedWebsiteEvent(`${specificEvent}_failed`, errorProperties);
      setToast({ message: localizedTeamError(e), severity: 'error' });
    } finally {
      setBusy(null);
      setConfirm(null);
      reload();
    }
  };

  /** Owners may touch anyone; admins may not touch owners or grant ownership. */
  /// Nobody edits their own row: another owner/admin changes or removes them.
  const canEdit = (m: ProjectMember) => canManage && Boolean(me) && m.account.id !== me && (isOwner || m.role !== 'owner');
  const pending = (invitations.data ?? []).filter((i) => i.status === 'pending' || i.status === 'expired');

  // Shaped like the page it stands in for, so nothing jumps when the Project arrives.
  if (!projectId) return <Stack gap={2.5}><Skeleton variant="rounded" height={40} /><Skeleton variant="rounded" height={150} /></Stack>;

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5} sx={{ minHeight: 40 }}>
        <Typography color="text.secondary" fontSize="var(--fs-13)">
          {t('dashboard.team.accessNote')}
        </Typography>
        {canManage && (
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => { trackNamedWebsiteEvent('team_invite_dialog_opened'); setInviteOpen(true); }} sx={{ alignSelf: 'flex-start' }}>
            {t('dashboard.team.inviteMember')}
          </Button>
        )}
      </Stack>

      <Card className="saas-card">
        <Typography variant="h3">{t('dashboard.team.projectMembers')}</Typography>
        {members.isError && (
          <Alert severity="error" sx={{ mt: 1 }} action={<Button color="inherit" size="small" data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('team_members_retry_clicked'); void members.refetch(); }}>{t('dashboard.team.retry')}</Button>}>
            {localizedTeamError(members.error)}
          </Alert>
        )}
        {!members.isError && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ mt: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('dashboard.team.member')}</TableCell>
                  <TableCell>{t('dashboard.team.role')}</TableCell>
                  <TableCell>{t('dashboard.team.status')}</TableCell>
                  <TableCell>{t('dashboard.team.twoFactor')}</TableCell>
                  <TableCell>{t('dashboard.team.invitedBy')}</TableCell>
                  <TableCell>{t('dashboard.team.accessSince')}</TableCell>
                  <TableCell align="right">{t('dashboard.team.actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {members.isPending && [0].map((i) => (
                  <TableRow key={i} role="status" aria-label={t('dashboard.team.loadingMembers')} sx={{ height: 61 }}>
                    {[0, 1, 2, 3, 4, 5, 6].map((c) => <TableCell key={c}><Skeleton variant="text" /></TableCell>)}
                  </TableRow>
                ))}
                {(members.data ?? []).map((m) => (
                  <TableRow key={m.id} data-testid={`member-${m.account.email}`}>
                    <TableCell>
                      <Stack direction="row" alignItems="center" gap={1.25}>
                        <UserAvatar account={m.account} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography fontWeight={500} fontSize="var(--fs-12)">
                            {m.account.name ?? m.account.email}
                            {m.account.id === me && <Chip size="small" label={t('dashboard.team.you')} sx={{ ml: 1, height: 18, fontSize: "var(--fs-12)" }} />}
                          </Typography>
                          <Typography color="text.secondary" fontSize="var(--fs-12)">{m.account.email}</Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      {canEdit(m) ? (
                        <Select
                          size="small"
                          value={m.role}
                          disabled={busy !== null}
                          inputProps={{ 'aria-label': t('dashboard.team.roleOf', { email: m.account.email }) }}
                          onChange={(e) => {
                            const role = e.target.value as ProjectRole;
                            trackNamedWebsiteEvent('team_member_role_selected', { from_role: m.role, to_role: role });
                            void act(`role-${m.id}`, () => teamApi.updateRole(projectId, m.id, role), t('dashboard.team.roleUpdated', { person: person(m.account), role: roleLabel(role) }), 'change_role', { from_role: m.role, to_role: role });
                          }}
                        >
                          {ROLES.filter((r) => isOwner || r !== 'owner').map((r) => <MenuItem key={r} value={r}>{roleLabel(r)}</MenuItem>)}
                        </Select>
                      ) : (
                        <Typography fontSize="var(--fs-12)">{roleLabel(m.role)}</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={m.state === 'pending' ? t('dashboard.team.pending') : t('dashboard.team.activated')} className={m.state === 'pending' ? 'paused-chip' : 'active-chip'} />
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={m.account.twoFactorEnabled === undefined ? t('dashboard.team.notReported') : m.account.twoFactorEnabled ? t('dashboard.team.enabled') : t('dashboard.team.notEnabled')}
                        color={m.account.twoFactorEnabled ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell sx={{ fontSize: "var(--fs-12)" }}>{person(m.invitedBy)}</TableCell>
                    <TableCell sx={{ fontSize: "var(--fs-12)" }}>{m.joinedAt ? date(m.joinedAt, language) : '—'}</TableCell>
                    <TableCell align="right">
                      {canEdit(m) && (
                        <Button size="small" color="error" disabled={busy !== null} data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('team_member_remove_dialog_opened', { member_state: m.state, member_role: m.role }); setConfirm({ kind: 'remove', member: m }); }}>
                          {t('dashboard.team.removeAccess')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Card>

      {canManage && (
        <Card className="saas-card">
          <Typography variant="h3">{t('dashboard.team.pendingInvitations')}</Typography>
          {invitations.isError && <Alert severity="error" sx={{ mt: 1 }} action={<Button color="inherit" size="small" data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('team_invitations_retry_clicked'); void invitations.refetch(); }}>{t('dashboard.team.retry')}</Button>}>{localizedTeamError(invitations.error)}</Alert>}
          {invitations.isPending && <Skeleton variant="text" width={360} sx={{ mt: 1, fontSize: "var(--fs-12)", lineHeight: '19px' }} />}
          {invitations.data && pending.length === 0 && (
            <EmptyState size="compact" icon={<MailOutlineRounded />} title={t('dashboard.team.noPendingInvitations')} description={t('dashboard.team.pendingInvitationsDescription')} />
          )}
          {pending.length > 0 && (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ mt: 1 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('dashboard.team.email')}</TableCell>
                    <TableCell>{t('dashboard.team.role')}</TableCell>
                    <TableCell>{t('dashboard.team.status')}</TableCell>
                    <TableCell>{t('dashboard.team.invitedBy')}</TableCell>
                    <TableCell>{t('dashboard.team.expires')}</TableCell>
                    <TableCell align="right">{t('dashboard.team.actions')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pending.map((i) => (
                    <TableRow key={i.id} data-testid={`invitation-${i.email}`}>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{i.email}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{roleLabel(i.role)}</TableCell>
                      <TableCell><Chip size="small" label={i.status === 'expired' ? t('dashboard.team.expired') : t('dashboard.team.pending')} className="paused-chip" /></TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{person(i.invitedBy)}</TableCell>
                      <TableCell sx={{ fontSize: "var(--fs-12)" }}>{date(i.expiresAt, language)}</TableCell>
                      <TableCell align="right">
                        {(isOwner || i.role !== 'owner') && (
                          <Stack direction="row" gap={0.5} justifyContent="flex-end">
                            <Button
                              size="small"
                              disabled={busy !== null}
                              data-firebase-ignore="true"
                              onClick={() => {
                                trackNamedWebsiteEvent('team_invitation_resend_clicked', { invitation_status: i.status, invitation_role: i.role });
                                return void act(`resend-${i.id}`, async () => {
                                  const r = await teamApi.resendInvitation(projectId, i.id);
                                  if (!r.emailSent) {
                                    trackNamedWebsiteEvent('team_invitation_email_delivery_failed', { action: 'resend_invitation', error_category: 'email_delivery' });
                                    throw { code: 'EMAIL_NOT_SENT' };
                                  }
                              }, t('dashboard.team.invitationResent', { email: i.email }), 'resend_invitation', { invitation_status: i.status, invitation_role: i.role });
                              }}
                            >
                              {t('dashboard.team.resend')}
                            </Button>
                            <Button size="small" color="error" disabled={busy !== null} data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('team_invitation_revoke_dialog_opened', { invitation_status: i.status, invitation_role: i.role }); setConfirm({ kind: 'revoke', invitation: i }); }}>{t('dashboard.team.revoke')}</Button>
                          </Stack>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Card>
      )}

      <Card className="saas-card">
        <Typography variant="h3">{t('dashboard.team.projectRoles')}</Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {t('dashboard.team.projectRolesDescription')}
        </Typography>
      </Card>

      {inviteOpen && (
        <InviteDialog
          projectId={projectId}
          allowOwner={isOwner}
          onClose={() => { trackNamedWebsiteEvent('team_invite_cancelled', { source: 'dialog_dismiss' }); setInviteOpen(false); }}
          onDone={(message, severity) => {
            setInviteOpen(false);
            trackNamedWebsiteEvent('team_invite_dialog_completed', { severity });
            setToast({ message, severity });
            reload();
          }}
        />
      )}

      {confirm && (
        <Dialog open onClose={busy ? undefined : () => { trackNamedWebsiteEvent('team_access_action_cancelled', { action: confirm.kind === 'remove' ? 'remove_member' : 'revoke_invitation' }); trackNamedWebsiteEvent(confirm.kind === 'remove' ? 'team_member_remove_cancelled' : 'team_invitation_revoke_cancelled'); setConfirm(null); }}>
          <DialogTitle>{confirm.kind === 'remove' ? t('dashboard.team.removeQuestion', { person: person(confirm.member.account) }) : t('dashboard.team.revokeQuestion', { email: confirm.invitation.email })}</DialogTitle>
          <DialogContent>
            <Typography>
              {confirm.kind === 'remove'
                ? t('dashboard.team.removeDescription', { person: person(confirm.member.account), project: active?.name ?? '' })
                : t('dashboard.team.revokeDescription')}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button data-firebase-ignore="true" onClick={() => { trackNamedWebsiteEvent('team_access_action_cancelled', { action: confirm.kind === 'remove' ? 'remove_member' : 'revoke_invitation' }); trackNamedWebsiteEvent(confirm.kind === 'remove' ? 'team_member_remove_cancelled' : 'team_invitation_revoke_cancelled'); setConfirm(null); }} disabled={busy !== null}>{t('dashboard.team.cancel')}</Button>
            <Button
              color="error"
              variant="contained"
              disabled={busy !== null}
              data-firebase-ignore="true"
              onClick={() =>
                confirm.kind === 'remove'
                  ? (trackNamedWebsiteEvent('team_member_remove_confirmed', { member_state: confirm.member.state, member_role: confirm.member.role }), void act(`remove-${confirm.member.id}`, () => teamApi.removeMember(projectId, confirm.member.id), t('dashboard.team.accessRemoved', { person: person(confirm.member.account) }), 'remove_member', { member_state: confirm.member.state, member_role: confirm.member.role }))
                  : act(`revoke-${confirm.invitation.id}`, async () => {
                      trackNamedWebsiteEvent('team_invitation_revoke_confirmed', { invitation_status: confirm.invitation.status, invitation_role: confirm.invitation.role });
                      const id = confirm.invitation.id;
                      await teamApi.revokeInvitation(projectId, id);
                      // Drop it now so the row can't flash back while the list refetches.
                      queryClient.setQueryData<ProjectInvitation[]>(['projects', 'team', projectId, 'invitations'], (list) =>
                        list?.map((i) => (i.id === id ? { ...i, status: 'revoked' } : i)),
                      );
                    }, t('dashboard.team.invitationRevoked'), 'revoke_invitation', { invitation_status: confirm.invitation.status, invitation_role: confirm.invitation.role })
              }
            >
              {confirm.kind === 'remove' ? t('dashboard.team.removeAccess') : t('dashboard.team.revokeInvitation')}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Toast message={toast?.message ?? null} severity={toast?.severity} onClose={() => setToast(null)} />
    </Stack>
  );
}

function InviteDialog({
  projectId,
  allowOwner,
  onClose,
  onDone,
}: {
  projectId: string;
  allowOwner: boolean;
  onClose: () => void;
  onDone: (message: string, severity: 'success' | 'info') => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ProjectRole>('developer');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) {
      trackNamedWebsiteEvent('team_invite_validation_failed', { field_name: 'email', role });
      trackNamedWebsiteEvent('team_invite_failed', { role, error_category: 'validation' });
      setError(t('dashboard.team.validEmail'));
      return;
    }
    setBusy(true);
    setError(null);
    trackNamedWebsiteEvent('team_invite_submitted', { role, has_valid_email: true });
    try {
      const result = await teamApi.invite(projectId, { email: email.trim(), role });
      trackNamedWebsiteEvent('team_invite_succeeded', { role, result: result.type, email_sent: result.emailSent });
      if (!result.emailSent) trackNamedWebsiteEvent('team_invite_email_delivery_failed', { action: 'invite_member', error_category: 'email_delivery' });
      const who = result.type === 'member' ? (result.member.account.name ?? result.member.account.email) : result.email;
      const base = result.type === 'member'
        ? t('dashboard.team.memberAccessSuccess', { person: who })
        : t('dashboard.team.inviteSuccess', { person: who });
      onDone(result.emailSent ? base : `${base} ${t('dashboard.team.emailDeliveryWarning')}`, result.emailSent ? 'success' : 'info');
    } catch (e) {
      trackNamedWebsiteEvent('team_invite_failed', { role, error_category: analyticsErrorCategory(e) });
      const code = (e as ApiError)?.code;
      const errorKey: Record<string, string> = {
        ALREADY_MEMBER: 'alreadyMember',
        INSUFFICIENT_ROLE: 'insufficientRole',
        LAST_OWNER: 'lastOwner',
        CANNOT_CHANGE_OWN_ACCESS: 'cannotChangeOwnAccess',
        MEMBER_NOT_FOUND: 'memberNotFound',
        INVITATION_NOT_FOUND: 'invitationNotFound',
        INVITATION_NOT_PENDING: 'invitationNotPending',
        VALIDATION_ERROR: 'validationError',
        EMAIL_NOT_SENT: 'emailNotSent',
        NETWORK_ERROR: 'networkError',
      };
      setError(t(`dashboard.team.${errorKey[code ?? ''] ?? 'loadError'}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{t('dashboard.team.inviteTitle')}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ pt: 1 }}>
            <Typography color="text.secondary" fontSize="var(--fs-13)">
              {t('dashboard.team.inviteDescription')}
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label={t('dashboard.team.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => trackNamedWebsiteEvent('team_invite_email_validated', { result: valid ? 'valid' : 'invalid', has_value: Boolean(email.trim()) })} autoFocus required fullWidth />
            <Select value={role} onChange={(e) => { const nextRole = e.target.value as ProjectRole; trackNamedWebsiteEvent('team_invite_role_changed', { from_role: role, to_role: nextRole }); setRole(nextRole); }} inputProps={{ 'aria-label': t('dashboard.team.roleLabel') }}>
              {ROLES.filter((r) => allowOwner || r !== 'owner').map((r) => <MenuItem key={r} value={r}>{t(`dashboard.team.${ROLE_TRANSLATION_KEY[r]}`)}</MenuItem>)}
            </Select>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>{t('dashboard.team.cancel')}</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? t('dashboard.team.sending') : t('dashboard.team.sendInvite')}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
