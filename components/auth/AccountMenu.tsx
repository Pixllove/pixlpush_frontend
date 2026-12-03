'use client';

import { useState } from 'react';
import NextLink from 'next/link';
import { Box, ButtonBase, Chip, Divider, ListItemIcon, Menu, MenuItem, Skeleton, Stack, Typography } from '@mui/material';
import { KeyboardArrowDownRounded, LogoutRounded, PersonOutlineRounded } from '@mui/icons-material';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { useLogout } from '@/hooks/auth/use-logout';
import { planLabel, useActiveProject } from '@/hooks/projects/use-active-project';
import type { Account } from '@/types/auth';
import UserAvatar from './UserAvatar';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** Who is signed in. Not a menu item: MUI skips it for focus and arrow keys. */
function Identity({ account, plan, t }: { account?: Account; plan?: string; t: (key: string) => string }) {
  const name = account?.name?.trim();
  return (
    <Box className="pp-account-identity">
      <Stack direction="row" alignItems="center" gap={1.5}>
        <UserAvatar account={account} size={40} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" noWrap title={name || account?.email}>{name || account?.email || t('dashboard.account.signedIn')}</Typography>
          {name && <Typography variant="body2" color="text.secondary" noWrap title={account?.email}>{account?.email}</Typography>}
        </Box>
      </Stack>
      {account && (
        <Stack direction="row" gap={0.75} sx={{ mt: 1.5 }}>
          <Chip size="small" color={account.emailVerified ? 'success' : 'default'} label={account.emailVerified ? t('dashboard.account.verified') : t('dashboard.account.notVerified')} />
          {plan && <Chip size="small" color="primary" label={plan} />}
        </Stack>
      )}
    </Box>
  );
}
Identity.muiSkipListHighlight = true;

export default function AccountMenu() {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);
  const { account, isLoading } = useCurrentUser();
  const { active } = useActiveProject();
  const logout = useLogout({ source: 'dashboard_account_menu' });
  const open = Boolean(anchor);

  // The same size as the avatar, so the top bar does not shift when the account arrives.
  if (isLoading) return <Skeleton variant="circular" width={32} height={32} />;

  return (
    <>
      <ButtonBase className="pp-account-trigger" onClick={(event) => setAnchor(event.currentTarget)} aria-label={t('dashboard.account.accountMenu')} data-firebase-button="account_menu" data-firebase-event="account_menu_opened" data-firebase-section="account_menu" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? 'account-menu' : undefined}>
        <UserAvatar account={account} />
        <KeyboardArrowDownRounded className="pp-account-chevron" />
      </ButtonBase>

      <Menu
        id="account-menu"
        className="pp-account-menu"
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 280 } } }}
      >
        <Identity account={account} plan={active ? planLabel(active) : undefined} t={t} />
        <Divider />
        {/* A MenuItem is an <li>, which ignores href: it has to be told to render as a link. */}
        <MenuItem component={NextLink} href="/dashboard/account" onClick={() => setAnchor(null)} data-firebase-button="profile_menu" data-firebase-event="profile_menu_clicked" data-firebase-section="account_menu">
          <ListItemIcon><PersonOutlineRounded /></ListItemIcon>
          {t('dashboard.account.title')}
        </MenuItem>
        <Divider />
        <MenuItem
          className="pp-account-signout"
          data-firebase-button="sign_out"
          data-firebase-event="sign_out_clicked"
          data-firebase-section="account_menu"
          disabled={logout.isPending}
          onClick={() => {
            setAnchor(null);
            logout.mutate();
          }}
        >
          <ListItemIcon><LogoutRounded /></ListItemIcon>
          {logout.isPending ? t('dashboard.account.signingOut') : t('dashboard.account.signOut')}
        </MenuItem>
      </Menu>
    </>
  );
}
