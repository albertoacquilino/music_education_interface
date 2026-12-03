import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LegacyInstrumentId } from '../instruments/instrument-definition';
import { LanguagePreference, Locale, detectLocale, isLocale } from './locales';
import { MESSAGES } from './messages';

export type MessageKey = keyof typeof MESSAGES;
export type MessageParams = Readonly<Record<string, string | number>>;
type Message = Readonly<Partial<Record<Locale, string>> & { en: string }>;

export const LANGUAGE_STORAGE_KEY = 'appLanguage';

const INSTRUMENT_NAMES: Record<LegacyInstrumentId, MessageKey> = {
  trumpet: 'trumpetBb',
  clarinet: 'clarinetBb',
  oboe: 'oboeC',
  flute: 'flute'
};

export function renderMessage(
  message: Message, locale: Locale, params: MessageParams = {},
  formatNumber = (value: number) => new Intl.NumberFormat(locale).format(value)
): string {
  return (message[locale] ?? message.en).replace(/\{(\w+)\}/g, (match, name) => {
    const value = params[name];
    return typeof value === 'number' ? formatNumber(value) : value ?? match;
  });
}

@Injectable({ providedIn: 'root' })
export class LocalizationService implements OnDestroy {
  private readonly view: Window | null;
  private readonly state: BehaviorSubject<Locale>;
  private readonly numberFormats = new Map<string, Intl.NumberFormat>();
  private readonly syncSystemLanguage = () => this.updateLocale();
  readonly locale$;
  preference: LanguagePreference = 'system';

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    this.view = document.defaultView;
    try {
      const preference = this.view?.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (isLocale(preference)) { this.preference = preference; }
    } catch {
      // The interface still works when storage is disabled.
    }
    this.state = new BehaviorSubject(this.resolveLocale());
    this.locale$ = this.state.asObservable();
    this.applyDirection(this.state.value);
    this.view?.addEventListener('languagechange', this.syncSystemLanguage);
  }

  get locale(): Locale {
    return this.state.value;
  }

  ngOnDestroy(): void {
    this.view?.removeEventListener('languagechange', this.syncSystemLanguage);
    this.state.complete();
  }

  setPreference(preference: unknown): void {
    if (preference !== 'system' && !isLocale(preference)) { return; }
    this.preference = preference;
    try {
      this.view?.localStorage.setItem(LANGUAGE_STORAGE_KEY, preference);
    } catch {
      // Keep the choice in memory for this visit.
    }
    this.updateLocale();
  }

  message(key: MessageKey, params?: MessageParams): string {
    return this.formatMessage(MESSAGES[key], params);
  }

  formatMessage(message: Message, params?: MessageParams): string {
    return renderMessage(message, this.locale, params, value => this.number(value));
  }

  instrumentName(instrument: LegacyInstrumentId): string {
    return this.message(INSTRUMENT_NAMES[instrument]);
  }

  number(value: number, options?: Intl.NumberFormatOptions): string {
    const key = JSON.stringify(options) ?? '';
    let formatter = this.numberFormats.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(this.locale, options);
      this.numberFormats.set(key, formatter);
    }
    return formatter.format(value);
  }

  private resolveLocale(): Locale {
    const navigator = this.view?.navigator;
    return this.preference === 'system'
      ? detectLocale(navigator?.languages?.length ? navigator.languages : [navigator?.language ?? 'en'])
      : this.preference;
  }

  private updateLocale(): void {
    const locale = this.resolveLocale();
    if (locale === this.state.value) { return; }
    this.numberFormats.clear();
    this.applyDirection(locale);
    this.state.next(locale);
  }

  private applyDirection(locale: Locale): void {
    this.document.documentElement.lang = locale;
    this.document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }
}
