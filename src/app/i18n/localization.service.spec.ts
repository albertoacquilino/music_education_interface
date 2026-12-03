import { LocalizationService, LANGUAGE_STORAGE_KEY, renderMessage } from './localization.service';
import { detectLocale } from './locales';

describe('interface localization', () => {
  let languages: readonly string[];
  let stored: Record<string, string>;
  let doc: Document;
  let view: EventTarget;
  let service: LocalizationService;

  beforeEach(() => {
    languages = ['fr-CA'];
    stored = { language: 'it', tempo: '105' };
    view = Object.assign(new EventTarget(), {
      navigator: { get languages() { return languages; } },
      localStorage: {
        getItem: (key: string) => stored[key] ?? null,
        setItem: (key: string, value: string) => { stored[key] = value; }
      }
    });
    doc = document.implementation.createHTMLDocument();
    Object.defineProperty(doc, 'defaultView', { value: view });
    service = new LocalizationService(doc);
  });

  afterEach(() => service.ngOnDestroy());

  it('resolves supported locales in preference order and distinguishes Chinese scripts', () => {
    expect(detectLocale(['sv', 'pt-PT', 'en'])).toBe('pt-BR');
    expect(detectLocale(['zh-Hans-HK'])).toBe('zh-Hans');
    expect(detectLocale(['zh-TW'])).toBe('zh-Hant');
    expect(detectLocale(['zh-Hant-CN'])).toBe('zh-Hant');
    expect(detectLocale(['zh'])).toBe('zh-Hans');
    expect(detectLocale(['ja-JP'])).toBe('ja');
    expect(detectLocale(['uk', 'sv'])).toBe('en');
  });

  it('falls back to English and inserts values without interpreting them as markup', () => {
    expect(renderMessage({ en: 'Note: {target}' }, 'ar', { target: 'B♭4' })).toBe('Note: B♭4');
    expect(renderMessage({ en: '{name}', es: 'Nota: {name}' }, 'es', { name: '<b>' })).toBe('Nota: <b>');
  });

  it('detects the system by default and persists manual choice without changing music preferences', () => {
    expect(doc.documentElement.lang).toBe('fr');
    expect(service.preference).toBe('system');
    service.setPreference('de');
    expect(service.message('options')).toBe('Optionen');
    expect(service.number(1.5)).toBe('1,5');
    expect(stored).toEqual({ language: 'it', tempo: '105', [LANGUAGE_STORAGE_KEY]: 'de' });

    const reopened = new LocalizationService(doc);
    expect(reopened.locale).toBe('de');
    reopened.ngOnDestroy();
  });

  it('updates cached views and direction when following the system again', () => {
    const seen: string[] = [];
    service.locale$.subscribe(locale => seen.push(locale));
    service.setPreference('ar');
    expect(doc.documentElement.dir).toBe('rtl');
    languages = ['ko-KR'];
    view.dispatchEvent(new Event('languagechange'));
    expect(service.locale).toBe('ar');

    service.setPreference('system');
    expect(doc.documentElement.lang).toBe('ko');
    expect(doc.documentElement.dir).toBe('ltr');
    expect(seen).toEqual(['fr', 'ar', 'ko']);
  });
});
