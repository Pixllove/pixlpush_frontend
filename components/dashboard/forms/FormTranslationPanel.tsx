'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckRounded, TranslateRounded } from '@mui/icons-material';
import {
  Alert, Box, Button, Chip, MenuItem, Select, Stack, Typography,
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
  onApplyTranslation,
  onTranslationsChange,
  onFallbackChange,
}: {
  projectId: string;
  draft: FormDraft;
  sourceDraft: FormDraft;
  onApplyTranslation: (language: string, translation: FormTranslation) => void;
  onTranslationsChange: (translations: Record<string, FormTranslation>) => void;
  onFallbackChange: (language: string) => void;
}) {
  const { german, ft } = useFormText();
  const [currentLanguage, setCurrentLanguage] = useState('en');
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

  useEffect(() => {
    setSelectedLanguages((current) => Array.from(new Set([...current, ...Object.keys(draft.translations).filter((code) => code !== 'en')])));
  }, [draft.translations]);

  const chooseLanguage = (language: string) => {
    setCurrentLanguage(language);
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
        setCurrentLanguage(completed[0]);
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
    <Box sx={{ p: 1.75 }}>
      <Stack direction="row" alignItems="center" gap={1.1}>
        <Box sx={{ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: 1.5, bgcolor: 'var(--pp-accent-soft)', color: 'var(--pp-accent)' }}>
          <TranslateRounded fontSize="small" />
        </Box>
        <Typography className="pp-form-panel-title">{ft('AI translation')}</Typography>
      </Stack>
      <Typography className="pp-form-hint" sx={{ mt: 1 }}>
        {ft('Translate the form and success page into selected languages, then switch between versions to review them.')}
      </Typography>

      <Box sx={{ mt: 2, p: 1.5, border: '1px solid var(--pp-border)', borderRadius: 2, bgcolor: 'var(--pp-surface)' }}>
        <Typography className="pp-form-section-title">{ft('Current editor language')}</Typography>
        <Select fullWidth size="small" value={currentLanguage} onChange={(event) => chooseLanguage(String(event.target.value))} sx={{ mt: 1 }}>
          {selected.map((code) => <MenuItem key={code} value={code}>{emailLanguageName(code, german)}</MenuItem>)}
        </Select>
        <Stack direction="row" gap={0.6} flexWrap="wrap" sx={{ mt: 1 }}>
          {selected.map((code) => <Chip key={code} label={emailLanguageName(code, german)} size="small" onClick={() => chooseLanguage(code)} icon={code !== 'en' && translatedLanguages.includes(code) ? <CheckRounded /> : undefined} color={code === currentLanguage ? 'primary' : 'default'} sx={{ cursor: 'pointer' }} />)}
        </Stack>
        <Typography className="pp-form-section-title" sx={{ mt: 2 }}>{ft('Fallback language')}</Typography>
        <Select fullWidth size="small" value={fallback} onChange={(event) => onFallbackChange(String(event.target.value))} sx={{ mt: 1 }}>
          {fallbackOptions.map((code) => <MenuItem key={code} value={code}>{emailLanguageName(code, german)}</MenuItem>)}
        </Select>
        <Typography className="pp-form-hint" sx={{ mt: 1 }}>
          {ft('Visitors use their language when available; otherwise the fallback language is shown.')}
        </Typography>
      </Box>

      <Typography className="pp-form-section-title" sx={{ mt: 2 }}>{ft('Translate into')}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 0.75, mt: 1 }}>
        {EMAIL_TRANSLATION_LANGUAGES.map((language) => {
          const code = languageCodes[language];
          return <label key={language} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '8px 9px', border: '1px solid var(--pp-border)', borderRadius: 8, fontSize: 12 }}>
            <span>{emailLanguageName(code, german)}</span>
            <input type="checkbox" checked={selectedLanguages.includes(code)} onChange={() => toggleLanguage(language)} />
          </label>;
        })}
      </Box>
      <Button
        fullWidth
        variant="contained"
        onClick={translate}
        disabled={loading}
        sx={{
          mt: 2,
          minHeight: 58,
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
