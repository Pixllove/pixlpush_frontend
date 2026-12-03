'use client';

import { useState } from 'react';
import { Alert, Box, Skeleton, Switch, Typography } from '@mui/material';
import { EmailOutlined, NotificationsNoneOutlined } from '@mui/icons-material';
import { useQueryClient } from '@tanstack/react-query';
import NotificationsButton from '@/components/auth/NotificationsButton';
import { Toast } from '@/components/auth/AuthFeedback';
import { notificationKeys, useNotificationPreferences, useUpdateNotificationPreference } from '@/hooks/notifications/use-notifications';
import type { NotificationCategory, NotificationPreference } from '@/types/notifications';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const rows: Array<{ category: NotificationCategory }> = [
  { category: 'account' },
  { category: 'security' },
  { category: 'project' },
  { category: 'onboarding' },
  { category: 'team' },
  { category: 'billing' },
  { category: 'messaging' },
  { category: 'integration' },
  { category: 'announcement' },
];

type NotificationChannel = 'inAppEnabled' | 'emailEnabled';
type PreferenceToast = { severity: 'success' | 'error'; message: string };

export default function NotificationPreferences({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const preferences = useNotificationPreferences();
  const update = useUpdateNotificationPreference();
  const queryClient = useQueryClient();
  const stored = new Map(preferences.data?.map((preference) => [preference.category, preference]));
  const [optimisticValues, setOptimisticValues] = useState<Record<string, boolean>>({});
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<PreferenceToast | null>(null);

  const togglePreference = (category: NotificationCategory, channel: NotificationChannel, checked: boolean) => {
    const key = `${category}:${channel}`;
    trackNamedWebsiteEvent('notification_preference_changed', {
      category,
      channel: channel === 'inAppEnabled' ? 'in_app' : 'email',
      state: checked ? 'enabled' : 'disabled',
    });
    trackNamedWebsiteEvent('notification_preference_update_started', {
      category,
      channel: channel === 'inAppEnabled' ? 'in_app' : 'email',
    });
    setOptimisticValues((current) => ({ ...current, [key]: checked }));
    setPendingKeys((current) => ({ ...current, [key]: true }));
    void update.mutateAsync({ category, [channel]: checked })
      .then((saved) => {
        queryClient.setQueryData<NotificationPreference[]>(notificationKeys.preferences(), (current) => {
          if (!current) return [saved];
          const existing = current.findIndex((preference) => preference.category === saved.category);
          return existing === -1
            ? [...current, saved]
            : current.map((preference, index) => index === existing ? saved : preference);
        });
        setOptimisticValues((current) => removeOptimisticValue(current, key));
        setToast({
          severity: 'success',
          message: checked
            ? t(channel === 'inAppEnabled' ? 'dashboard.notifications.receiveInPixlPush' : 'dashboard.notifications.receiveByEmail')
            : t(channel === 'inAppEnabled' ? 'dashboard.notifications.stopInPixlPush' : 'dashboard.notifications.stopByEmail'),
        });
        trackNamedWebsiteEvent('notification_preference_update_succeeded', {
          category,
          channel: channel === 'inAppEnabled' ? 'in_app' : 'email',
          state: checked ? 'enabled' : 'disabled',
        });
      })
      .catch((error) => {
        setOptimisticValues((current) => removeOptimisticValue(current, key));
        setToast({ severity: 'error', message: t('dashboard.notifications.saveError') });
        trackNamedWebsiteEvent('notification_preference_update_failed', {
          category,
          channel: channel === 'inAppEnabled' ? 'in_app' : 'email',
          error_category: analyticsErrorCategory(error),
        });
      })
      .finally(() => {
        setPendingKeys((current) => removeOptimisticValue(current, key));
      });
  };

  const valueFor = (category: NotificationCategory, channel: NotificationChannel) => {
    const key = `${category}:${channel}`;
    return optimisticValues[key] ?? stored.get(category)?.[channel] ?? true;
  };

  return (
    <Box className={`notification-preferences${embedded ? ' is-embedded' : ''}`}>
      <Box className="notification-preferences-header">
        <Box>
          <Typography variant="h3">{t('dashboard.notifications.settingsTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>
            {t('dashboard.notifications.settingsDescription')}
          </Typography>
        </Box>
        <Box className="notification-preferences-status" role="status">
          <span className="notification-preferences-status-dot" aria-hidden="true" />
          {t('dashboard.notifications.savedAutomatically')}
        </Box>
        <NotificationsButton />
      </Box>
      <Box className="notification-preferences-explainer">
        <Box className="notification-preferences-explainer-item">
          <span className="notification-preferences-explainer-icon"><NotificationsNoneOutlined fontSize="small" /></span>
          <span><strong>{t('dashboard.notifications.insidePixlPush')}</strong><small>{t('dashboard.notifications.insidePixlPushDescription')}</small></span>
        </Box>
        <Box className="notification-preferences-explainer-item">
          <span className="notification-preferences-explainer-icon"><EmailOutlined fontSize="small" /></span>
          <span><strong>{t('dashboard.notifications.byEmail')}</strong><small>{t('dashboard.notifications.byEmailDescription')}</small></span>
        </Box>
      </Box>
      <Box className="notification-preferences-instruction">
        <strong>{t('dashboard.notifications.howItWorks')}</strong>
        <span>{t('dashboard.notifications.howItWorksDescription')}</span>
      </Box>
      {preferences.isError && <Alert severity="error" className="notification-preferences-error">{t('dashboard.notifications.preferencesLoadError')}</Alert>}
      <Box className="notification-preferences-table" role="table" aria-label={t('dashboard.notifications.preferencesAria')}>
        <Box className="notification-preferences-columns" role="row">
          <Typography component="span" role="columnheader">{t('dashboard.notifications.updateType')}</Typography>
          <Box component="span" role="columnheader"><strong>{t('dashboard.notifications.insidePixlPush')}</strong><small>{t('dashboard.notifications.notificationInboxColumn')}</small></Box>
          <Box component="span" role="columnheader"><strong>{t('dashboard.notifications.byEmail')}</strong><small>{t('dashboard.notifications.accountEmail')}</small></Box>
        </Box>
        {preferences.isPending ? [1, 2, 3].map((item) => (
          <Box className="notification-preference-row notification-preference-row-skeleton" key={item} role="row" aria-hidden="true">
            <Box className="notification-preference-copy">
              <Skeleton width="34%" />
              <Skeleton width="78%" />
            </Box>
            <Box className="notification-preference-control"><Skeleton variant="rounded" width={42} height={22} /></Box>
            <Box className="notification-preference-control"><Skeleton variant="rounded" width={42} height={22} /></Box>
          </Box>
        )) : rows.map((row) => {
          const title = t(`dashboard.notifications.types.${row.category}.title`);
          const description = t(`dashboard.notifications.types.${row.category}.description`);
          const preference = stored.get(row.category);
          const protectedCategory = preference?.locked ?? row.category === 'security';
          return (
            <Box className={`notification-preference-row${protectedCategory ? ' is-protected' : ''}`} key={row.category} role="row">
              <Box className="notification-preference-copy" role="cell">
                <Box className="notification-preference-title">
                  <Typography component="h4" fontWeight={650} fontSize="var(--fs-14)">{title}</Typography>
                  {protectedCategory && <span className="notification-preference-badge">{t('dashboard.notifications.alwaysOn')}</span>}
                </Box>
                <Typography color="text.secondary" fontSize="var(--fs-13)" sx={{ mt: .35 }}>{description}</Typography>
                {protectedCategory && <Typography className="notification-preference-note" color="text.secondary" fontSize="var(--fs-12)">{t('dashboard.notifications.securityProtection')}</Typography>}
              </Box>
              <PreferenceSwitch
                checked={valueFor(row.category, 'inAppEnabled')}
                disabled={protectedCategory || Boolean(pendingKeys[`${row.category}:inAppEnabled`])}
                onChange={(checked) => togglePreference(row.category, 'inAppEnabled', checked)}
                label={t(protectedCategory ? 'dashboard.notifications.preferenceLabelAlways' : 'dashboard.notifications.preferenceLabelInApp', { title })}
                channelLabel={t('dashboard.notifications.insidePixlPush')}
                stateLabel={protectedCategory ? t('dashboard.notifications.alwaysOn') : undefined}
              />
              <PreferenceSwitch
                checked={valueFor(row.category, 'emailEnabled')}
                disabled={protectedCategory || Boolean(pendingKeys[`${row.category}:emailEnabled`])}
                onChange={(checked) => togglePreference(row.category, 'emailEnabled', checked)}
                label={t(protectedCategory ? 'dashboard.notifications.preferenceLabelAlways' : 'dashboard.notifications.preferenceLabelEmail', { title })}
                channelLabel={t('dashboard.notifications.byEmail')}
                stateLabel={protectedCategory ? t('dashboard.notifications.alwaysOn') : undefined}
              />
            </Box>
          );
        })}
      </Box>
      <Toast
        message={toast?.message ?? null}
        severity={toast?.severity}
        onClose={() => setToast(null)}
      />
    </Box>
  );
}

function PreferenceSwitch({ checked, disabled, onChange, label, channelLabel, stateLabel }: { checked: boolean; disabled: boolean; onChange: (checked: boolean) => void; label: string; channelLabel: string; stateLabel?: string }) {
  const { t } = useTranslation();
  return (
    <Box className={`notification-preference-control${disabled ? ' is-disabled' : ''}`} role="cell">
      <span className="notification-preference-channel">{channelLabel}</span>
      <Switch
        className="notification-preference-switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        inputProps={{ 'aria-label': label }}
      />
      <span className="notification-preference-state" aria-hidden="true">{stateLabel ?? (checked ? t('dashboard.notifications.on') : t('dashboard.notifications.off'))}</span>
    </Box>
  );
}

function removeOptimisticValue(values: Record<string, boolean>, key: string): Record<string, boolean> {
  const next = { ...values };
  delete next[key];
  return next;
}
