'use client';

import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

interface Props {
  open: boolean;
  domain: string;
  onClose: () => void;
  onAdd: (prefix: string) => void;
}

export default function CustomDomainDialog({ open, domain, onClose, onAdd }: Props) {
  const { t } = useTranslation();
  const [prefix, setPrefix] = useState('');
  const valid = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(prefix.trim());

  const close = () => {
    trackNamedWebsiteEvent('sending_domain_custom_domain_cancelled');
    setPrefix('');
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <form onSubmit={(event) => { event.preventDefault(); if (!valid) return; trackNamedWebsiteEvent('sending_domain_custom_domain_submitted'); onAdd(prefix.trim()); }}>
        <DialogTitle>{t('dashboard.settings.connectCustomDomain')}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ pt: 1 }}>
            <Typography color="text.secondary" fontSize="var(--fs-13)">
              {t('dashboard.settings.customDomainDescription')}
            </Typography>
            <Alert severity="warning" icon={false} sx={{ bgcolor: '#fff8c5', color: '#8a5a00', '& .MuiAlert-message': { p: 0 } }}>
              {t('dashboard.settings.customDomainWarning')}
            </Alert>
            <TextField
              label={t('dashboard.settings.subdomainPrefix')}
              placeholder="email"
              value={prefix}
              onChange={(event) => setPrefix(event.target.value.toLowerCase().replace(/\s/g, ''))}
              InputProps={{ endAdornment: <InputAdornment position="end">.{domain}</InputAdornment> }}
              autoFocus
              fullWidth
              required
              error={prefix.length > 0 && !valid}
              helperText={prefix.length > 0 && !valid ? t('dashboard.settings.useLetters') : ' '}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>{t('dashboard.settings.cancel')}</Button>
          <Button type="submit" variant="contained" disabled={!valid}>{t('dashboard.settings.add')}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
