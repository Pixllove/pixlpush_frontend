'use client';

import { useState } from 'react';
import { Box, ButtonBase, Menu, MenuItem, ListItemText, Typography } from '@mui/material';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { useTranslation } from './LanguageProvider';
import type { Language } from './LanguageProvider';

const options: Array<{ code: Language; labelKey: string; shortKey: string; flag: string }> = [
  { code: 'en', labelKey: 'common.english', shortKey: 'common.englishShort', flag: '🇬🇧' },
  { code: 'de', labelKey: 'common.german', shortKey: 'common.germanShort', flag: '🇩🇪' },
];

export default function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { language, setLanguage, t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const selected = options.find((option) => option.code === language) ?? options[0];
  const open = Boolean(anchor);
  const textColor = dark ? '#fff' : '#3d3347';
  const borderColor = dark ? 'rgba(255,255,255,.18)' : 'rgba(76,37,111,.18)';

  return (
    <>
      <ButtonBase
        className="language-switcher"
        onClick={(event) => setAnchor(event.currentTarget)}
        aria-label={t('common.language')}
        aria-haspopup="menu"
        aria-expanded={open}
        sx={{
          minHeight: 38,
          gap: .75,
          px: 1.1,
          borderRadius: 2.5,
          color: textColor,
          border: `1px solid ${borderColor}`,
          bgcolor: dark ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.72)',
          transition: 'background-color .15s, border-color .15s',
          '&:hover, &[aria-expanded="true"]': {
            bgcolor: dark ? 'rgba(255,255,255,.1)' : '#fff',
            borderColor: dark ? 'rgba(255,255,255,.38)' : 'rgba(85,23,184,.35)',
          },
        }}
      >
        <Box component="span" sx={{ fontSize: 17, lineHeight: 1 }} aria-hidden>{selected.flag}</Box>
        <Typography component="span" sx={{ fontSize: 12, fontWeight: 750, letterSpacing: '.05em' }}>{t(selected.shortKey)}</Typography>
        <KeyboardArrowDownRounded sx={{ fontSize: 18, opacity: .65, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
      </ButtonBase>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ sx: { mt: 1, minWidth: 190, borderRadius: 2.5, border: '1px solid rgba(85,23,184,.14)', boxShadow: '0 18px 42px rgba(35,16,55,.2)' } }}
      >
        {options.map((option) => (
          <MenuItem
            key={option.code}
            selected={option.code === language}
            onClick={() => { setLanguage(option.code); setAnchor(null); }}
            sx={{ minHeight: 44, gap: 1.25, px: 1.5, borderRadius: 1.5, mx: .5, my: .25 }}
          >
            <Box component="span" sx={{ fontSize: 17, lineHeight: 1 }} aria-hidden>{option.flag}</Box>
            <ListItemText primary={t(option.labelKey)} primaryTypographyProps={{ fontSize: 13, fontWeight: option.code === language ? 700 : 500 }} />
            <Typography component="span" sx={{ fontSize: 10, letterSpacing: '.08em', color: 'text.secondary' }}>{t(option.shortKey)}</Typography>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
