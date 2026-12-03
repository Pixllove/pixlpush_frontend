'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Skeleton, Typography } from '@mui/material';
import { changePasswordSchema, setPasswordSchema, type ChangePasswordInput } from '@/schemas/auth.schema';
import { useChangePassword } from '@/hooks/auth/use-change-password';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { applyApiError } from '@/lib/auth/form';
import { FormError } from './AuthFeedback';
import PasswordField from './PasswordField';
import SubmitButton from './SubmitButton';
import { analyticsErrorCategory, trackNamedWebsiteEvent, trackProfileAction } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/**
 * "Change password" for accounts with a password; "Set a password" for
 * Google-only accounts, which have no current password to confirm.
 */
export default function ChangePasswordForm() {
  const { account, isLoading } = useCurrentUser();
  // Lives here: setting a first password flips hasPassword and remounts the form.
  const [done, setDone] = useState<'changed' | 'set' | null>(null);

  if (isLoading || !account) {
    return (
      <section className="pp-profile-section">
        <Skeleton width={160} height={24} />
        <Box sx={{ display: 'grid', gap: 3, maxWidth: 400 }}>
          <Skeleton variant="rounded" height={40} />
          <Skeleton variant="rounded" height={40} />
          <Skeleton variant="rounded" height={44} />
        </Box>
      </section>
    );
  }

  // Remount when the account gains a password, so the form switches mode cleanly.
  const hasPassword = account.hasPassword !== false;
  return <PasswordForm key={String(hasPassword)} hasPassword={hasPassword} email={account.email} done={done} setDone={setDone} />;
}

function PasswordForm({ hasPassword, email, done, setDone }: {
  hasPassword: boolean;
  email: string;
  done: 'changed' | 'set' | null;
  setDone: (value: 'changed' | 'set' | null) => void;
}) {
  const { t } = useTranslation();
  const changePassword = useChangePassword();
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(hasPassword ? changePasswordSchema : setPasswordSchema) as never,
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    setDone(null);
    trackProfileAction('change_password', 'started');
    trackNamedWebsiteEvent('profile_password_change_started');
    try {
      await changePassword.mutateAsync({
        ...(hasPassword ? { currentPassword: values.currentPassword } : {}),
        newPassword: values.newPassword,
      });
      // Clear immediately so the entered passwords do not sit in the DOM.
      reset();
      setDone(hasPassword ? 'changed' : 'set');
      trackProfileAction('change_password', 'succeeded');
      trackNamedWebsiteEvent('profile_password_change_succeeded', { mode: hasPassword ? 'changed' : 'set' });
    } catch (error) {
      trackProfileAction('change_password', 'failed', { error_category: analyticsErrorCategory(error) });
      trackNamedWebsiteEvent('profile_password_change_failed', { error_category: analyticsErrorCategory(error) });
      setFormError(applyApiError(error as never, setError));
    }
  }, () => { trackProfileAction('change_password', 'failed', { error_category: 'validation' }); trackNamedWebsiteEvent('profile_password_change_failed', { error_category: 'validation' }); });

  const pending = isSubmitting || changePassword.isPending;

  return (
    <section className="pp-profile-section">
      <div>
        <Typography variant="h3">{hasPassword ? t('dashboard.account.changePassword') : t('dashboard.account.setPassword')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {hasPassword
            ? t('dashboard.account.changingPasswordDescription')
            : t('dashboard.account.setPasswordDescription')}
        </Typography>
      </div>

      <Box component="form" data-firebase-form="change_password" onSubmit={onSubmit} noValidate sx={{ display: 'grid', gap: 3, maxWidth: 400 }}>
        {/* Tells password managers which account these passwords belong to. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <FormError message={formError} />
        {done === 'changed' && <Alert severity="success">{t('dashboard.account.passwordUpdated')}</Alert>}
        {done === 'set' && <Alert severity="success">{t('dashboard.account.passwordSet')}</Alert>}

        {hasPassword && (
          <PasswordField
            label={t('dashboard.account.currentPassword')}
            autoComplete="current-password"
            fullWidth
            disabled={pending}
            error={Boolean(errors.currentPassword)}
            helperText={errors.currentPassword?.message}
            {...register('currentPassword')}
          />
        )}

        <PasswordField
          label={t('dashboard.account.newPassword')}
          autoComplete="new-password"
          fullWidth
          disabled={pending}
          error={Boolean(errors.newPassword)}
          helperText={errors.newPassword?.message ?? t('dashboard.account.atLeastCharacters')}
          {...register('newPassword')}
        />

        <PasswordField
          label={t('dashboard.account.confirmNewPassword')}
          autoComplete="new-password"
          fullWidth
          disabled={pending}
          error={Boolean(errors.confirmPassword)}
          helperText={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <SubmitButton type="submit" variant="contained" size="large" pending={pending}>
          {hasPassword ? t('dashboard.account.updatePassword') : t('dashboard.account.setPasswordButton')}
        </SubmitButton>
      </Box>
    </section>
  );
}
