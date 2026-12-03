'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, ButtonBase, Divider, Link, ListItemIcon, Menu, MenuItem, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import DashboardRounded from '@mui/icons-material/DashboardRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import UserAvatar from '@/components/auth/UserAvatar';
import { useLogout } from '@/hooks/auth/use-logout';
import { useTranslation } from '@/components/i18n/LanguageProvider';

// Whether this browser was signed in last time. Only a hint for the first paint; the server still decides.
const SIGNED_IN_HINT = 'pixlpush:signed-in';
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The right-hand end of the marketing header. A visitor sees "Log in" and
 * "Get started"; someone already signed in sees a way into the app and their
 * account menu instead of being asked to log in again.
 */
export function SiteAccount() {
  const { t } = useTranslation();
  const { account, isAuthenticated, isPending } = useCurrentUser();
  const logout = useLogout({ redirectTo: '/', source: 'site_account_menu' });
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);

  // The session check takes a moment. Rather than a placeholder that then jumps to the real buttons, show at
  // once what this browser saw last time (signed out for a first visit) and correct it only if that was wrong.
  const [hinted, setHinted] = useState(false);
  useBeforePaint(() => {
    try { setHinted(window.localStorage.getItem(SIGNED_IN_HINT) === '1'); } catch { /* storage blocked: treated as signed out */ }
  }, []);
  useEffect(() => {
    if (isPending) return;
    try {
      if (isAuthenticated) window.localStorage.setItem(SIGNED_IN_HINT, '1');
      else window.localStorage.removeItem(SIGNED_IN_HINT);
    } catch { /* storage blocked */ }
  }, [isPending, isAuthenticated]);

  if (isPending && hinted) {
    return (
      <>
        <Button variant="contained" href="/dashboard" data-firebase-button="dashboard" data-firebase-event="dashboard_clicked" data-firebase-section="site_header" endIcon={<ArrowOutwardRounded />}>{t('site.nav.dashboard')}</Button>
        {/* Same box as the account button below, so nothing moves when the name arrives. */}
        <Box aria-hidden sx={{ display: 'flex', alignItems: 'center', gap: 0.5, p: '3px', pr: 0.75, borderRadius: 999, border: '1px solid rgba(255,255,255,.18)' }}>
          <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: 'rgba(255,255,255,.14)' }} />
          <KeyboardArrowDownRounded sx={{ fontSize: 18, color: 'rgba(255,255,255,.5)' }} />
        </Box>
      </>
    );
  }

  if (!isAuthenticated || !account) {
    return (
      <>
        <Link href="/login" underline="none" data-firebase-button="login" data-firebase-event="login_clicked" data-firebase-section="site_header" sx={{ px: 1.5, fontSize: "var(--fs-16)", fontWeight: 700, color: 'rgba(255,255,255,.92)', '&:hover': { color: '#ffab8e' } }}>{t('site.nav.login')}</Link>
        <Button className="hero-gradient-button" variant="contained" href="/get-started" data-firebase-button="start_for_free" data-firebase-event="start_for_free_clicked" data-firebase-section="site_header" endIcon={<ArrowOutwardRounded />} sx={{ color: '#000' }}>{t('site.nav.startFree')}</Button>
      </>
    );
  }

  const name = account.name?.trim() || account.email.split('@')[0];
  const close = () => setAnchor(null);

  return (
    <>
      <Button variant="contained" href="/dashboard" data-firebase-button="dashboard" data-firebase-event="dashboard_clicked" data-firebase-section="site_header" endIcon={<ArrowOutwardRounded />}>{t('site.nav.dashboard')}</Button>
      <ButtonBase
        onClick={(event) => setAnchor(event.currentTarget)}
        aria-label={`Account menu for ${name}`}
        data-firebase-button="account_menu"
        data-firebase-event="account_menu_opened"
        data-firebase-section="site_header"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        sx={{
          gap: 0.5,
          p: '3px',
          pr: 0.75,
          borderRadius: 999,
          border: '1px solid rgba(255,255,255,.18)',
          color: 'rgba(255,255,255,.8)',
          transition: 'background-color .15s, border-color .15s',
          '&:hover, &[aria-expanded="true"]': { bgcolor: 'rgba(255,255,255,.09)', borderColor: 'rgba(255,255,255,.34)' },
          '&:focus-visible': { outline: '2px solid #ffab8e', outlineOffset: 2 },
        }}
      >
        <UserAvatar account={account} />
        <KeyboardArrowDownRounded sx={{ fontSize: 18, transition: 'transform .15s', transform: anchor ? 'rotate(180deg)' : 'none' }} />
      </ButtonBase>

      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ sx: { mt: 1.25, minWidth: 260, borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(113,50,211,.12)', boxShadow: '0 18px 42px rgba(35,16,55,.28)' } }}
      >
        <Stack direction="row" alignItems="center" gap={1.5} sx={{ px: 2.2, py: 1.8, background: 'linear-gradient(135deg, #f5edff 0%, #fff5f1 100%)' }}>
          <UserAvatar account={account} size={40} />
          <Box sx={{ minWidth: 0 }}>
            <Typography fontSize="var(--fs-13)" fontWeight={600} noWrap>{name}</Typography>
            <Typography fontSize="var(--fs-12)" color="text.secondary" noWrap>{account.email}</Typography>
          </Box>
        </Stack>
        <Divider />
        <MenuItem component={NextLink} href="/dashboard" onClick={close} sx={{ px: 2.2, py: 1.25, '&:hover': { bgcolor: '#f5edff', color: 'primary.main' } }}>
          <ListItemIcon><DashboardRounded fontSize="small" /></ListItemIcon>
          {t('site.nav.dashboard')}
        </MenuItem>
        <MenuItem component={NextLink} href="/dashboard/account" onClick={close} data-firebase-button="profile_menu" data-firebase-event="profile_menu_clicked" data-firebase-section="account_menu" sx={{ px: 2.2, py: 1.25, '&:hover': { bgcolor: '#f5edff', color: 'primary.main' } }}>
          <ListItemIcon><PersonOutlineRounded fontSize="small" /></ListItemIcon>
          {t('site.nav.myProfile')}
        </MenuItem>
        <Divider />
        <MenuItem disabled={logout.isPending} onClick={() => { close(); logout.mutate(); }} data-firebase-button="sign_out" data-firebase-event="sign_out_clicked" data-firebase-section="account_menu" sx={{ px: 2.2, py: 1.25, '&:hover': { bgcolor: '#fff1ef', color: '#d94841' } }}>
          <ListItemIcon><LogoutRounded fontSize="small" /></ListItemIcon>
          {logout.isPending ? 'Signing out…' : t('site.nav.signOut')}
        </MenuItem>
      </Menu>
    </>
  );
}

/** The same choice for the mobile drawer, as plain stacked links. */
export function SiteAccountDrawer({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation();
  const { account, isAuthenticated } = useCurrentUser();
  const logout = useLogout({ redirectTo: '/', source: 'site_account_drawer' });
  const linkSx = { color: 'rgba(255,255,255,.84)' };

  if (!isAuthenticated || !account) {
    return (
      <>
        <Link href="/login" onClick={onNavigate} underline="none" fontWeight={500} sx={linkSx}>{t('site.nav.login')}</Link>
        <Button variant="contained" href="/get-started">{t('site.nav.createAccount')}</Button>
      </>
    );
  }
  const name = account.name?.trim() || account.email.split('@')[0];
  return (
    <>
      <Stack direction="row" alignItems="center" gap={1.5} sx={{ pt: 2, borderTop: '1px solid rgba(255,255,255,.14)' }}>
        <UserAvatar account={account} size={40} />
        <Box sx={{ minWidth: 0 }}>
          <Typography fontSize="var(--fs-13)" fontWeight={600} noWrap>{name}</Typography>
          <Typography fontSize="var(--fs-12)" noWrap sx={{ color: 'rgba(255,255,255,.6)' }}>{account.email}</Typography>
        </Box>
      </Stack>
      <Button variant="contained" href="/dashboard">{t('site.nav.goToDashboard')}</Button>
      <Link href="/dashboard/account" onClick={onNavigate} underline="none" fontWeight={500} data-firebase-button="profile_menu" data-firebase-event="profile_menu_clicked" data-firebase-section="site_header" sx={linkSx}>{t('site.nav.myProfile')}</Link>
      <Link component="button" type="button" underline="none" fontWeight={500} disabled={logout.isPending} data-firebase-button="sign_out" data-firebase-event="sign_out_clicked" data-firebase-section="site_header" onClick={() => { onNavigate(); logout.mutate(); }} sx={{ ...linkSx, textAlign: 'left', font: 'inherit', fontWeight: 500 }}>
        {logout.isPending ? 'Signing out…' : t('site.nav.signOut')}
      </Link>
    </>
  );
}
