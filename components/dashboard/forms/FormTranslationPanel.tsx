'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckRounded, TranslateRounded } from '@mui/icons-material';
import {
  Alert, Box, Button, Checkbox, Chip, MenuItem, Select, Stack, Typography,
} from '@mui/material';
import { translateForm } from '@/lib/forms';
import { EMAIL_TRANSLATION_LANGUAGES } from '@/components/dashboard/EmailTranslationPanel';
import { emailLanguageName } from '@/components/dashboard/emailI18n';
import { useFormText } from './i18n';
import { formTranslationFromDraft, type FormDraft, type FormTranslation } from './model';

const languageCodes: Record<string, string> = {
  Arabic: 'ar', French: 'fr', German: 'de', Spanish: 'es', Indonesian: 'id',
  Russian: 'ru', Turkish: 'tr', Portuguese: 'pt', Korean: 'ko', Japanese: 'ja',
  Persian: 'fa', Thai: 'th', Vietnamese: 'vi', Italian: 'it',
};

export default function FormTranslationPanel({
  projectId,
  draft,
  sourceDraft,
  currentLanguage,
  onCurrentLanguageChange,
  onApplyTranslation,
  onTranslationsChange,
  onFallbackChange,
}: {
  projectId: string;
  draft: FormDraft;
  sourceDraft: FormDraft;
  currentLanguage: string;
  onCurrentLanguageChange: (language: string) => void;
  onApplyTranslation: (language: string, translation: FormTranslation) => void;
  onTranslationsChange: (translations: Record<string, FormTranslation>) => void;
  onFallbackChange: (language: string) => void;
}) {
  const { german, ft } = useFormText();
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(() => Object.keys(draft.translations).filter((code) => code !== 'en'));
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const translations = draft.translations;
  // English is the canonical source snapshot, not an AI target language.
  const translatedLanguages = useMemo(() => Object.keys(translations).filter((code) => code !== 'en'), [translations]);
  const sourceTranslation = useMemo(() => formTranslationFromDraft(sourceDraft), [sourceDraft]);
  const selected = useMemo(() => Array.from(new Set(['en', ...selectedLanguages, ...translatedLanguages])), [selectedLanguages, translatedLanguages]);
  const fallbackOptions = ['en', ...translatedLanguages];
  const fallback = fallbackOptions.includes(draft.translationFallback) ? draft.translationFallback : 'en';
  const cardSx = {
    p: 1.5,
    border: '1px solid var(--pp-border)',
    borderRadius: 2,
    bgcolor: 'var(--pp-surface)',
  } as const;

  useEffect(() => {
    setSelectedLanguages((current) => Array.from(new Set([...current, ...Object.keys(draft.translations).filter((code) => code !== 'en')])));
  }, [draft.translations]);

  const chooseLanguage = (language: string) => {
    onCurrentLanguageChange(language);
    const translation = language === 'en' ? sourceTranslation : translations[language];
    if (translation) onApplyTranslation(language, translation);
  };

  const toggleLanguage = (name: string) => {
    const code = languageCodes[name];
    setSelectedLanguages((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
  };

  const translate = async () => {
    if (!selectedLanguages.length) {
      setNotice({ tone: 'error', text: ft('Select at least one language to translate.') });
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      const result = await translateForm(projectId, {
        sourceLanguage: 'en',
        languages: selectedLanguages,
        source: sourceTranslation,
      });
      const completed = Object.keys(result.translations);
      onTranslationsChange({ ...translations, ...result.translations });
      if (completed[0]) {
        onCurrentLanguageChange(completed[0]);
        onApplyTranslation(completed[0], result.translations[completed[0]]);
      }
      setNotice({
        tone: result.failed.length ? 'error' : 'success',
        text: result.failed.length
          ? `${completed.length} ${ft('languages translated')}. ${result.failed.length} ${ft('could not be translated')}.`
          : `${completed.length} ${ft('selected languages translated')}.`,
      });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : ft('Translation failed. Please try again.') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ p: 2, pb: 2.5, overflowX: 'hidden' }}>
      <Stack direction="row" alignItems="center" gap={1.1}>
        <Box sx={{ width: 40, height: 40, display: 'grid', placeItems: 'center', borderRadius: 2, bgcolor: 'var(--pp-accent-soft)', color: 'var(--pp-accent)', flexShrink: 0 }}>
          <TranslateRounded />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography className="pp-form-panel-title" sx={{ fontSize: 16 }}>{ft('AI translation')}</Typography>
          <Typography className="pp-form-hint" sx={{ mt: 0.25 }}>{ft('Translate and review every form language in one place.')}</Typography>
        </Box>
      </Stack>

      <Box sx={{ mt: 2, ...cardSx }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
          <Typography className="pp-form-section-title">{ft('Current editor language')}</Typography>
          <Chip label={emailLanguageName(currentLanguage, german)} size="small" color="primary" />
        </Stack>
        <Select fullWidth size="small" value={currentLanguage} onChange={(event) => chooseLanguage(String(event.target.value))} sx={{ mt: 1 }}>
          {selected.map((code) => <MenuItem key={code} value={code}>{emailLanguageName(code, german)}</MenuItem>)}
        </Select>
        <Stack direction="row" gap={0.75} flexWrap="wrap" sx={{ mt: 1.25 }}>
          {selected.map((code) => <Chip key={code} label={emailLanguageName(code, german)} size="small" onClick={() => chooseLanguage(code)} icon={code !== 'en' && translatedLanguages.includes(code) ? <CheckRounded /> : undefined} color={code === currentLanguage ? 'primary' : 'default'} variant={code === currentLanguage ? 'filled' : 'outlined'} sx={{ cursor: 'pointer', fontWeight: code === currentLanguage ? 700 : 500 }} />)}
        </Stack>
        <Typography className="pp-form-section-title" sx={{ mt: 2 }}>{ft('Fallback language')}</Typography>
        <Select fullWidth size="small" value={fallback} onChange={(event) => onFallbackChange(String(event.target.value))} sx={{ mt: 1 }}>
          {fallbackOptions.map((code) => <MenuItem key={code} value={code}>{emailLanguageName(code, german)}</MenuItem>)}
        </Select>
        <Typography className="pp-form-hint" sx={{ mt: 1 }}>
          {ft('Visitors use their language when available; otherwise the fallback language is shown.')}
        </Typography>
      </Box>

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
        <Typography className="pp-form-section-title">{ft('Translate into')}</Typography>
        <Typography className="pp-form-hint">{selectedLanguages.length} {ft('selected')}</Typography>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 0.75, mt: 1 }}>
        {EMAIL_TRANSLATION_LANGUAGES.filter((language) => language !== 'English').map((language) => {
          const code = languageCodes[language];
          const checked = selectedLanguages.includes(code);
          const translated = translatedLanguages.includes(code);
          return <Box key={language} component="label" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5, minWidth: 0, px: 1, py: 0.25, border: '1px solid', borderColor: checked ? 'var(--pp-accent)' : 'var(--pp-border)', bgcolor: checked ? 'var(--pp-accent-soft)' : 'transparent', borderRadius: 1.5, cursor: 'pointer', transition: 'border-color .15s, background-color .15s' }}>
            <Typography noWrap fontSize={12} fontWeight={checked ? 600 : 400}>{emailLanguageName(code, german)}</Typography>
            <Stack direction="row" alignItems="center" gap={0.25}>
              {translated && <CheckRounded sx={{ fontSize: 15, color: 'var(--pp-accent)' }} />}
              <Checkbox size="small" checked={checked} onChange={() => toggleLanguage(language)} sx={{ p: 0.25 }} inputProps={{ 'aria-label': `${emailLanguageName(code, german)} translation` }} />
            </Stack>
          </Box>;
        })}
      </Box>
      <Button
        fullWidth
        variant="contained"
        onClick={translate}
        disabled={loading}
        sx={{
          mt: 2,
          minHeight: 56,
          px: 1.25,
          py: 0.75,
          borderRadius: 1.5,
          textTransform: 'none',
          fontSize: 13,
          fontWeight: 700,
          lineHeight: 1.2,
          whiteSpace: 'normal',
          '&:hover': { boxShadow: '0 6px 16px rgba(96, 32, 190, 0.24)' },
        }}
      >
        <Box sx={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75 }}>
          <TranslateRounded sx={{ fontSize: 20 }} />
          <Box component="span" sx={{ maxWidth: 180, textAlign: 'center', whiteSpace: 'normal', overflowWrap: 'break-word' }}>
            {loading ? ft('Translating…') : ft('Translate selected languages')}
          </Box>
        </Box>
      </Button>
      {notice && <Alert severity={notice.tone} sx={{ mt: 1.5 }} onClose={() => setNotice(null)}>{notice.text}</Alert>}
      <Box sx={{ mt: 1.5, p: 1.5, border: '1px solid var(--pp-border)', borderRadius: 2 }}>
        <Typography className="pp-form-section-title">{ft('Editable translations')}</Typography>
        <Typography className="pp-form-hint" sx={{ mt: 0.5 }}>
          {ft('Choose a translated language above to review its form fields and success message. Your translations are saved with the form.')}
        </Typography>
      </Box>
    </Box>
  );
}
