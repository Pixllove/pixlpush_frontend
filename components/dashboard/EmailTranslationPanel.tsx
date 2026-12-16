"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckRounded, TranslateRounded } from "@mui/icons-material";
import {
  Box,
  Button,
  Chip,
  MenuItem,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import { emailApi } from "@/lib/projects/api";
import { analyticsErrorCategory, trackNamedWebsiteEvent } from "@/lib/analytics/events";
import { emailLanguageName, useEmailText } from "./emailI18n";

export const EMAIL_TRANSLATION_LANGUAGES = [
  "English",
  "Arabic",
  "French",
  "German",
  "Spanish",
  "Indonesian",
  "Russian",
  "Turkish",
  "Portuguese",
  "Korean",
  "Japanese",
  "Persian",
  "Thai",
  "Vietnamese",
  "Italian",
] as const;

export default function EmailTranslationPanel({
  mode,
  onNotice,
  projectId,
  subject,
  html,
  getHtml,
  sourceLanguage = "en",
  initialTranslations,
  onLanguageChange,
  onApplyTranslation,
  onTranslationsChange,
  fallbackLanguage,
  onFallbackChange,
}: {
  mode: "simple" | "drag";
  onNotice: (message: string) => void;
  projectId?: string;
  subject?: string;
  html?: string;
  /** Builds the HTML to translate when it has to be prepared first (the drag editor compiles its layout for mail clients). */
  getHtml?: () => Promise<string>;
  sourceLanguage?: string;
  initialTranslations?: Record<string, { subject: string; html: string }>;
  onLanguageChange?: (language: string) => void;
  onApplyTranslation?: (language: string, translation: { subject: string; html: string }) => void;
  onTranslationsChange?: (translations: Record<string, { subject: string; html: string }>) => void;
  /** Optional per-email fallback. When empty, delivery uses the project policy. */
  fallbackLanguage?: string | null;
  onFallbackChange?: (code: string | null) => void;
}) {
  const { german, et } = useEmailText();
  const [currentLanguage, setCurrentLanguage] = useState(sourceLanguage);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [translatedLanguages, setTranslatedLanguages] = useState<string[]>(() => Object.keys(initialTranslations || {}).filter((code) => code !== sourceLanguage));
  const [translations, setTranslations] = useState<Record<string, { subject: string; html: string }>>(initialTranslations || {});
  const [sourceTranslation, setSourceTranslation] = useState(initialTranslations?.[sourceLanguage] || { subject: subject || "", html: html || "" });
  const [loading, setLoading] = useState(false);
  const languageCodes: Record<string, string> = {
    English: "en",
    Arabic: "ar", French: "fr", German: "de", Spanish: "es", Indonesian: "id",
    Russian: "ru", Turkish: "tr", Portuguese: "pt", Korean: "ko", Japanese: "ja",
    Persian: "fa", Thai: "th", Vietnamese: "vi", Italian: "it",
  };
  useEffect(() => {
    if (!initialTranslations || !Object.keys(initialTranslations).length) return;
    setTranslations(initialTranslations);
    setTranslatedLanguages(Object.keys(initialTranslations).filter((code) => code !== sourceLanguage));
    setSourceTranslation(initialTranslations[sourceLanguage] || { subject: "", html: "" });
  }, [initialTranslations, sourceLanguage]);
  const selected = useMemo(
    () => Array.from(new Set([sourceLanguage, ...selectedLanguages, ...translatedLanguages])),
    [selectedLanguages, translatedLanguages, sourceLanguage],
  );
  // Only the editor language or a finished translation can be selected explicitly.
  // An empty value is intentional: it lets the backend apply the project default or
  // its no-default fallback policy instead of silently forcing the current editor language.
  const fallbackOptions = [sourceLanguage, ...translatedLanguages.filter((code) => code !== sourceLanguage && translations[code]?.subject && translations[code]?.html)];
  const fallback = fallbackLanguage && fallbackOptions.includes(fallbackLanguage) ? fallbackLanguage : "";
  const targetLanguages = EMAIL_TRANSLATION_LANGUAGES.filter(
    (language) => languageCodes[language] !== sourceLanguage,
  );
  useEffect(() => {
    if (onFallbackChange && fallbackLanguage && !fallback) onFallbackChange(null);
  }, [fallback, fallbackLanguage, onFallbackChange]);
  const toggleLanguage = (name: string) => {
    const code = languageCodes[name];
    trackNamedWebsiteEvent("email_translation_language_changed", { language: code, state: selectedLanguages.includes(code) ? "disabled" : "enabled" });
    setSelectedLanguages((current) => current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code]);
  };
  const chooseLanguage = (code: string) => {
    trackNamedWebsiteEvent("email_translation_language_selected", { language: code });
    setCurrentLanguage(code);
    onLanguageChange?.(code);
    const translation = translations[code];
    if (code === sourceLanguage && (sourceTranslation.subject || sourceTranslation.html)) onApplyTranslation?.(code, sourceTranslation);
    else if (translation) onApplyTranslation?.(code, translation);
  };
  const translate = async () => {
    if (!selectedLanguages.length) {
      trackNamedWebsiteEvent("email_translation_failed", { error_category: "validation", language_count: 0 });
      onNotice(et("Select at least one language to translate."));
      return;
    }
    if (!projectId || subject === undefined || html === undefined) {
      trackNamedWebsiteEvent("email_translation_started", { language_count: selectedLanguages.length, mode: "preview" });
      setTranslatedLanguages(selectedLanguages);
      setCurrentLanguage(selectedLanguages[0]);
      onNotice(german ? `${selectedLanguages.length} ausgewählte Sprache${selectedLanguages.length === 1 ? "" : "n"} übersetzt.` : `Translated into ${selectedLanguages.length} selected language${selectedLanguages.length === 1 ? "" : "s"}.`);
      trackNamedWebsiteEvent("email_translation_succeeded", { language_count: selectedLanguages.length, mode: "preview" });
      return;
    }
    if (!subject.trim() || !html.trim()) {
      trackNamedWebsiteEvent("email_translation_failed", { error_category: "validation", language_count: selectedLanguages.length });
      onNotice(et("Add a subject and email content before translating."));
      return;
    }
    setLoading(true);
    trackNamedWebsiteEvent("email_translation_started", { language_count: selectedLanguages.length, mode });
    try {
      const sourceHtml = getHtml ? await getHtml() : html;
      setSourceTranslation({ subject, html: sourceHtml });
      const result = await emailApi.translate(projectId, {
        subject,
        html: sourceHtml,
        sourceLanguage,
        languages: selectedLanguages,
      });
      const nextTranslations = Object.fromEntries(
        Object.entries(result.translations).map(([code, value]) => [code, { subject: value.subject, html: value.html }]),
      );
      const allTranslations = {
        [sourceLanguage]: { subject, html: sourceHtml },
        ...nextTranslations,
      };
      setTranslations((current) => ({ ...current, ...nextTranslations }));
      onTranslationsChange?.(allTranslations);
      const completed = Object.keys(nextTranslations);
      setTranslatedLanguages((current) => Array.from(new Set([...current, ...completed])));
      if (completed[0]) {
        setCurrentLanguage(completed[0]);
        onApplyTranslation?.(completed[0], nextTranslations[completed[0]]);
      }
      onNotice(german ? `${completed.length} ausgewählte Sprache${completed.length === 1 ? "" : "n"} übersetzt.` : `Translated into ${completed.length} selected language${completed.length === 1 ? "" : "s"}.`);
      trackNamedWebsiteEvent("email_translation_succeeded", { language_count: completed.length, mode });
    } catch (error) {
      trackNamedWebsiteEvent("email_translation_failed", { error_category: analyticsErrorCategory(error), language_count: selectedLanguages.length });
      onNotice(error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message)
        : et("Translation failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Box className="email-translation-panel">
      <Stack direction="row" alignItems="center" gap={1.2}>
        <Box className="ai-translation-icon" sx={{ width: 34, height: 34, display: "grid", placeItems: "center", bgcolor: "rgba(108,35,210,.22)", color: "#c9a7ff" }}><TranslateRounded fontSize="small" /></Box>
        <Typography component="h3" className="admin-side-title">{et("AI translation")}</Typography>
      </Stack>
      <Typography className="admin-side-copy">
        {et("Translate this email into selected languages, then switch between each version and edit it in the editor.")}
      </Typography>
      <Box className="admin-side-card">
        <Typography className="translation-field-label">{et("Current editor language")}</Typography>
        <Select fullWidth size="small" value={currentLanguage} onChange={(event) => chooseLanguage(String(event.target.value))} sx={{ mt: 1 }}>
          {selected.map((code) => <MenuItem key={code} value={code}>{emailLanguageName(code, german)}</MenuItem>)}
        </Select>
        <Stack direction="row" gap={0.7} flexWrap="wrap" sx={{ mt: 1 }}>
          {selected.map((code) => <Chip key={code} label={emailLanguageName(code, german)} size="small" onClick={() => chooseLanguage(code)} sx={{ cursor: "pointer", color: "#fff", backgroundColor: code === currentLanguage ? "#6b21c8" : "#36373d", border: "1px solid rgba(255,255,255,.16)", "& .MuiChip-label": { color: "#fff" }, "& .MuiChip-icon": { color: "#fff" } }} icon={code !== sourceLanguage && translatedLanguages.includes(code) ? <CheckRounded /> : undefined} />)}
        </Stack>
        {onFallbackChange && (
          <>
            <Typography className="translation-field-label" sx={{ mt: 2 }}>{et("Fallback language")}</Typography>
            <Select fullWidth size="small" value={fallback} onChange={(event) => onFallbackChange(String(event.target.value) || null)} sx={{ mt: 1 }} inputProps={{ "aria-label": et("Fallback language") }}>
              <MenuItem value="">{et("Use project default or randomly select an available language")}</MenuItem>
              {selected.map((code) => {
                const ready = fallbackOptions.includes(code);
                return <MenuItem key={code} value={code} disabled={!ready}>{emailLanguageName(code, german)}{ready ? "" : ` (${et("translate first")})`}</MenuItem>;
              })}
            </Select>
            <Typography className="admin-side-copy" sx={{ mt: 1 }}>
              {fallbackLanguage
                ? et("Recipients receive emails in their device language when available. Otherwise, the selected fallback language is used.")
                : et("Recipients receive emails in their language when available. Otherwise, the project default is used; if none is configured, an available language is selected randomly.")}
            </Typography>
          </>
        )}
      </Box>
      <Typography className="admin-side-section">{et("Translate into")}</Typography>
      <Box className="translation-language-list">
        {targetLanguages.map((language) => (
          <label key={language} className="admin-language-row">
            <span>{emailLanguageName(languageCodes[language], german)}</span>
            <input type="checkbox" checked={selectedLanguages.includes(languageCodes[language])} onChange={() => toggleLanguage(language)} />
          </label>
        ))}
      </Box>
      <Button fullWidth variant="contained" sx={{ mt: 2, bgcolor: "#5b18bc", color: "#fff", "&:hover": { bgcolor: "#43108e" }, "&.Mui-disabled": { bgcolor: "#d8c7f0", color: "rgba(255,255,255,.8)" } }} onClick={translate} disabled={loading}>
        {loading ? et("Translating…") : et("Translate selected languages")}
      </Button>
      <Box className="admin-side-card">
        <Typography className="translation-field-label">{et("Editable translations")}</Typography>
        <Typography className="admin-side-copy">
          {et("After translating, choose any language above and edit the visible subject, email content, footer, and links. Your edits stay saved for that language.")}
        </Typography>
      </Box>
    </Box>
  );
}
