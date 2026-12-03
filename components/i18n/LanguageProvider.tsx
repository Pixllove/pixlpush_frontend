'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import en from '@/lib/i18n/en';
import de from '@/lib/i18n/de';

export type Language = 'en' | 'de';
export const LANGUAGE_STORAGE_KEY = 'pixlpush-language';

const dictionaries = { en, de } as const;
type Dictionary = Record<string, unknown>;

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  dictionary: Dictionary;
  t: (key: string, variables?: Record<string, string | number>) => string;
};

const fallbackDictionary: Dictionary = en;
const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => undefined,
  dictionary: fallbackDictionary,
  t: (key, variables) => translate(fallbackDictionary, key, variables),
});

function readStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return stored === 'de' ? 'de' : 'en';
  } catch {
    return 'en';
  }
}

function getValue(dictionary: Dictionary, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) => {
    if (!value || typeof value !== 'object') return undefined;
    return (value as Record<string, unknown>)[part];
  }, dictionary);
}

function translate(dictionary: Dictionary, key: string, variables?: Record<string, string | number>) {
  const value = getValue(dictionary, key) ?? getValue(fallbackDictionary, key);
  if (typeof value !== 'string') return key;
  return variables
    ? value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(variables[name] ?? `{{${name}}}`))
    : value;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>('en');

  useEffect(() => {
    const stored = readStoredLanguage();
    setLanguage(stored);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      document.documentElement.lang = language;
    } catch {
      // Language switching still works when storage is unavailable.
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => {
    const dictionary = dictionaries[language];
    return {
      language,
      setLanguage,
      dictionary,
      t: (key, variables) => translate(dictionary, key, variables),
    };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useTranslation() {
  const { language, setLanguage, t } = useLanguage();
  return { language, setLanguage, t };
}
