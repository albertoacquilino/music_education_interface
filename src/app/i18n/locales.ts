export const LANGUAGES = {
  en: 'English',
  it: 'Italiano',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  'pt-BR': 'Português (Brasil)',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
  ar: 'العربية'
} as const;

export type Locale = keyof typeof LANGUAGES;
export type LanguagePreference = Locale | 'system';

export const LOCALES = Object.keys(LANGUAGES) as Locale[];

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGES, value);
}

export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const [base, ...subtags] = language.toLowerCase().replace(/_/g, '-').split('-');
    if (base === 'zh') {
      if (subtags.includes('hant')) { return 'zh-Hant'; }
      if (subtags.includes('hans')) { return 'zh-Hans'; }
      return subtags.some(tag => ['tw', 'hk', 'mo'].includes(tag)) ? 'zh-Hant' : 'zh-Hans';
    }
    if (base === 'pt') { return 'pt-BR'; }
    if (isLocale(base)) { return base; }
  }
  return 'en';
}

export function defineCatalog<Key extends string>(
  catalog: Record<Key, Readonly<Record<Locale, string>>>
): Record<Key, Readonly<Record<Locale, string>>> {
  return catalog;
}
