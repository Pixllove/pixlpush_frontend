'use client';

import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PixlPush } from '@pixlpush/web';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { useActiveProject } from '@/hooks/projects/use-active-project';
import { billingApi } from '@/lib/projects/api';
import { authApi } from '@/lib/auth/api';
import ChangePasswordForm from './ChangePasswordForm';
import TwoFactorSettings from './TwoFactorSettings';
import RegionSettings from './RegionSettings';
import UserAvatar from './UserAvatar';
import { analyticsErrorCategory, trackNamedWebsiteEvent, trackProfileAction } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';

const display = (value: string | null | undefined) => value?.trim() || '-';
// While a value loads, the real field is drawn with a shimmer line where the value will appear, so the
// section looks the same before and after and nothing moves. It is read-only, not disabled, for that moment.
const loadingField = { InputLabelProps: { shrink: true }, InputProps: { readOnly: true, startAdornment: <Skeleton width={96} /> } };
const roleLabel = (role: string, t: (key: string) => string) => {
  if (role === '-') return role;
  const key = role.toLowerCase().replace(/\s+/g, '_');
  const translated = t(`dashboard.account.roles.${key}`);
  return translated === `dashboard.account.roles.${key}` ? role.charAt(0).toUpperCase() + role.slice(1).replace('_', ' ') : translated;
};

export default function AccountProfile({ section = 'all', showCompanyHeading = true, embedded = false }: { section?: 'all' | 'profile' | 'company'; showCompanyHeading?: boolean; embedded?: boolean } = {}) {
  const { language, t } = useTranslation();
  const memberSince = new Intl.DateTimeFormat(language === 'de' ? 'de-DE' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  const { account, isLoading, isError } = useCurrentUser();
  const { active, isEmpty, isPending: projectsPending } = useActiveProject();
  const queryClient = useQueryClient();
  const billingQuery = useQuery({ queryKey: ['projects', 'billing', active?.id, 'subscription'], queryFn: () => billingApi.subscription(active!.id), enabled: Boolean(active?.id) });
  const [company, setCompany] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletionQuery = useQuery({ queryKey: ['auth', 'account-deletion-preflight'], queryFn: authApi.deletionPreflight, enabled: section !== 'company' });
  const deleteAccount = useMutation({
    mutationFn: () => authApi.deleteMe(confirmEmail.trim()),
    onMutate: () => { trackProfileAction('delete_account', 'started'); trackNamedWebsiteEvent('profile_account_deletion_started'); },
    onSuccess: () => { trackProfileAction('delete_account', 'succeeded'); trackNamedWebsiteEvent('profile_account_deletion_succeeded'); 
      // Queued in storage and retried, so a slow network never holds the redirect.
      void Promise.race([PixlPush.deleteUser(), new Promise((resolve) => setTimeout(resolve, 2000))]).then(() => window.location.assign('/login?deleted=1'));
    },
    onError: (cause) => {
      trackProfileAction('delete_account', 'failed', { error_category: analyticsErrorCategory(cause) });
      trackNamedWebsiteEvent('profile_account_deletion_failed', { error_category: analyticsErrorCategory(cause) });
      setDeleteError((cause as { message?: string }).message ?? t('dashboard.account.accountDeletionError'));
    },
  });
  useEffect(() => setCompany(billingQuery.data?.billingContact?.company ?? ''), [billingQuery.data?.billingContact?.company]);
  const saveCompany = useMutation({
    mutationFn: () => billingApi.updateContact(active!.id, {
      email: billingQuery.data?.billingContact?.email ?? account?.email ?? '',
      name: billingQuery.data?.billingContact?.name ?? account?.name ?? undefined,
      company: company.trim() || undefined,
      addressLine1: billingQuery.data?.billingContact?.addressLine1 ?? undefined,
      addressLine2: billingQuery.data?.billingContact?.addressLine2 ?? undefined,
      postalCode: billingQuery.data?.billingContact?.postalCode ?? undefined,
      city: billingQuery.data?.billingContact?.city ?? undefined,
      country: billingQuery.data?.billingContact?.country ?? undefined,
      vatId: billingQuery.data?.billingContact?.vatId ?? undefined,
    }),
    onMutate: () => { trackProfileAction('save_company_name', 'started'); trackNamedWebsiteEvent('profile_company_save_started'); },
    onSuccess: () => {
      trackProfileAction('save_company_name', 'succeeded');
      trackNamedWebsiteEvent('profile_company_save_succeeded');
      return queryClient.invalidateQueries({ queryKey: ['projects', 'billing', active?.id, 'subscription'] });
    },
    onError: (cause) => { trackProfileAction('save_company_name', 'failed', { error_category: analyticsErrorCategory(cause) }); trackNamedWebsiteEvent('profile_company_save_failed', { error_category: analyticsErrorCategory(cause) }); },
  });
  // The active Project is picked in an effect, so until it is known the fields are still loading: showing
  // them empty and locked would tell an owner they lack permission.
  const projectPending = projectsPending || (!active && !isEmpty);
  const companyLoading = projectPending || billingQuery.isLoading;
  const roleLoading = projectPending;
  const canEditCompany = ['owner', 'admin', 'billing'].includes(active?.role ?? '');
  if (isError) return <Alert severity="error">{t('dashboard.account.profileLoadError')}</Alert>;
  const companyContent = (section === 'all' || section === 'company') && <section className={`pp-profile-section${embedded ? ' is-embedded' : ''}`}>
    {showCompanyHeading && <div>
      <Typography variant="h3">{t('dashboard.account.companyWorkspace')}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{t('dashboard.account.companyWorkspaceDescription')}</Typography>
    </div>}
    <Stack gap={3}>
      <TextField label={t('dashboard.account.companyName')} value={companyLoading ? '' : company} onChange={event => setCompany(event.target.value)} {...(companyLoading ? loadingField : {})} disabled={!companyLoading && (!active || saveCompany.isPending || !canEditCompany)} helperText={!companyLoading && !canEditCompany ? t('dashboard.account.onlyAuthorizedCanUpdate') : undefined} />
      {saveCompany.isSuccess && <Alert severity="success">{t('dashboard.account.companyNameSaved')}</Alert>}
      {saveCompany.isError && <Alert severity="error">{t('dashboard.account.companyNameSaveError')}</Alert>}
      <Button type="button" variant="contained" data-firebase-button="save_company_name" data-firebase-event="profile_company_save_clicked" data-firebase-section="profile" onClick={() => !companyLoading && saveCompany.mutate()} disabled={!companyLoading && (saveCompany.isPending || !canEditCompany)} sx={{ alignSelf: 'flex-start' }}>{saveCompany.isPending ? t('dashboard.account.saving') : t('dashboard.account.saveCompanyName')}</Button>
    </Stack>
  </section>;

  if (embedded) return <Stack gap={3} data-firebase-section="profile">{companyContent}</Stack>;

  return <Stack gap={3} sx={{ maxWidth: 960 }} data-firebase-section="profile">
    {section !== 'company' && <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={3}>
      <Stack direction="row" alignItems="center" gap={2} sx={{ minWidth: 0 }}>
        {isLoading ? <Skeleton variant="circular" width={56} height={56} /> : <UserAvatar account={account} size={56} />}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h2" noWrap>{isLoading ? <Skeleton width={180} /> : display(account?.name)}</Typography>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Typography color="text.secondary" noWrap>{isLoading ? <Skeleton width={220} /> : display(account?.email)}</Typography>
            {account && <Chip size="small" color={account.emailVerified ? 'success' : 'default'} label={account.emailVerified ? t('dashboard.account.verified') : t('dashboard.account.notVerified')} />}
          </Stack>
        </Box>
      </Stack>
      <Box>
        <Typography variant="caption" className="pp-profile-label">{t('dashboard.account.memberSince')}</Typography>
        <Typography className="pp-profile-date">{isLoading ? <Skeleton width={90} /> : account?.createdAt ? memberSince.format(new Date(account.createdAt)) : '-'}</Typography>
      </Box>
    </Stack>}

    <Card>
      {(section === 'all' || section === 'profile') && <section className="pp-profile-section">
        <div>
          <Typography variant="h3">{t('dashboard.account.projectRole')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{t('dashboard.account.projectRoleDescription')}</Typography>
        </div>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" className="pp-profile-label">{t('dashboard.account.currentRole')}</Typography>
          <Typography noWrap>{roleLoading ? <Skeleton width="70%" /> : roleLabel(active?.role ?? '-', t)}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>{t('dashboard.account.managedInTeamAccess')}</Typography>
        </Box>
      </section>}

      {(section === 'all' || section === 'profile') && <RegionSettings />}

      {!embedded && companyContent}

      {(section === 'all' || section === 'profile') && <section className="pp-profile-section" aria-labelledby="language-settings-title">
        <div>
          <Typography variant="h3" id="language-settings-title">{t('dashboard.account.platformLanguage')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{t('dashboard.account.platformLanguageDescription')}</Typography>
        </div>
        <Box sx={{ minWidth: 0 }}>
          <LanguageSwitcher />
        </Box>
      </section>}

      {(section === 'all' || section === 'profile') && <TwoFactorSettings />}
      {(section === 'all' || section === 'profile') && <ChangePasswordForm />}
      {(section === 'all' || section === 'profile') && <Box className="pp-profile-section">
        <div>
          <Typography variant="h3">{t('dashboard.account.deletePersonalAccount')}</Typography>
          <Typography color="text.secondary" sx={{ mt: .5 }}>{t('dashboard.account.deletePersonalAccountDescription')}</Typography>
        </div>
        <Box sx={{ minWidth: 0 }}>
          {deletionQuery.isLoading ? <Skeleton width="70%" /> : deletionQuery.isError ? <Alert severity="error">{t('dashboard.account.deletionEligibilityError')}</Alert> : deletionQuery.data?.canDelete ? <>
            <Typography color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.account.eligibleProjectsStayActive')}</Typography>
            <Button color="error" variant="outlined" data-firebase-button="delete_personal_account" data-firebase-event="profile_account_deletion_dialog_opened" data-firebase-section="profile" data-firebase-ignore="true" sx={{ mt: 2 }} onClick={() => { setDeleteError(null); setConfirmEmail(''); setDeleteOpen(true); trackProfileAction('delete_account_confirmation', 'started'); trackNamedWebsiteEvent('profile_account_deletion_dialog_opened'); }}>{t('dashboard.account.deletePersonalAccount')}</Button>
          </> : <Alert severity="warning">{t('dashboard.account.deleteProjectsFirst', { count: deletionQuery.data?.blockingProjects.length ?? 0, suffix: deletionQuery.data?.blockingProjects.length === 1 ? '' : 's' })}</Alert>}
        </Box>
      </Box>}
    </Card>
    <Dialog open={deleteOpen} onClose={() => { if (!deleteAccount.isPending) { setDeleteOpen(false); trackProfileAction('delete_account_confirmation', 'cancelled'); trackNamedWebsiteEvent('profile_account_deletion_cancelled', { source: 'backdrop' }); } }} maxWidth="sm" fullWidth>
      <DialogTitle>{t('dashboard.account.deleteAccountQuestion')}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ mt: 1 }}>
          <Alert severity="warning">{t('dashboard.account.deleteAccountWarning')}</Alert>
          {deleteError && <Alert severity="error">{deleteError}</Alert>}
          <TextField label={t('dashboard.account.typeToConfirm', { email: account?.email ?? '' })} value={confirmEmail} onChange={(event) => setConfirmEmail(event.target.value)} autoComplete="off" fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions><Button data-firebase-button="cancel_delete_account" data-firebase-event="profile_account_deletion_cancelled" data-firebase-section="profile" data-firebase-ignore="true" onClick={() => { setDeleteOpen(false); trackProfileAction('delete_account_confirmation', 'cancelled'); trackNamedWebsiteEvent('profile_account_deletion_cancelled', { source: 'button' }); }} disabled={deleteAccount.isPending}>{t('dashboard.account.cancel')}</Button><Button color="error" variant="contained" data-firebase-button="confirm_delete_account" data-firebase-event="profile_account_deletion_confirmed" data-firebase-section="profile" data-firebase-ignore="true" disabled={confirmEmail.trim().toLowerCase() !== account?.email?.toLowerCase() || deleteAccount.isPending} onClick={() => { trackNamedWebsiteEvent('profile_account_deletion_confirmed'); deleteAccount.mutate(); }}>{deleteAccount.isPending ? t('dashboard.account.deleting') : t('dashboard.account.deleteAccount')}</Button></DialogActions>
    </Dialog>
  </Stack>;
}
