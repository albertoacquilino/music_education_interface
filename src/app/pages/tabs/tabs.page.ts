/**
 * This file is part of the Music Education Interface project.
 * Copyright (C) 2025 Alberto Acquilino
 *
 * Licensed under the GNU Affero General Public License v3.0.
 * See the LICENSE file for more details.
 */

import { LocalizationService } from '../../i18n/localization.service';
import { LANGUAGES, LOCALES } from '../../i18n/locales';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, IonTabs, MenuController, PickerController } from '@ionic/angular';
import { TabsService } from 'src/app/services/tabs.service';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { range } from 'lodash';
import {
  APP_BRAND_ICON,
  APP_BRAND_ICON_SRCSET_MOBILE,
  APP_BRAND_ICON_SRCSET_NAV,
  MAXREFFREQUENCY,
  MINREFFREQUENCY,
} from 'src/app/constants';
import { RefFreqService } from 'src/app/services/ref-freq.service';
import { SoundsService } from 'src/app/services/sounds.service';
import { addIcons } from 'ionicons';
import { checkmarkOutline, close, musicalNote, musicalNotes, optionsOutline, pulseOutline, settingsOutline, textOutline, volumeHighOutline, moonOutline, eyeOutline, languageOutline } from 'ionicons/icons';
import {
  ActivitySessionService
} from 'src/app/core/activity/activity-session.service';
import { initialDarkMode } from '../../services/dark-mode-preference';


const MODE_ROUTES = {
  instrument: 'exercise',
  tuner: 'tuner',
} as const;
type ExerciseMode = keyof typeof MODE_ROUTES;

function isExerciseMode(mode: unknown): mode is ExerciseMode {
  return typeof mode === 'string' && Object.prototype.hasOwnProperty.call(MODE_ROUTES, mode);
}
const INSTRUMENT_OPTIONS = ['trumpet', 'clarinet', 'oboe', 'flute'] as const;

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  imports: [
    TranslatePipe, IonicModule, CommonModule,
  ],
  standalone: true
})
/**
 * TabsComponent class represents the tab navigation interface of the music education application.
 */
export class TabsComponent implements OnInit, OnDestroy {
  private routerSub?: Subscription;
  exerciseMode: ExerciseMode = 'instrument';
  practiceDisplay: 'fingering' | 'tuner' = 'fingering';
  selectedInstrument = 'trumpet';
  useFlatsAndSharps = false;
  useDynamics = false;
  isDarkMode = false;
  language = 'en';
  readonly languageNames = LANGUAGES;
  readonly locales = LOCALES;
  refFrequencyValue$ = 440;
  readonly brandIcon = APP_BRAND_ICON;
  readonly brandIconSrcSetMobile = APP_BRAND_ICON_SRCSET_MOBILE;
  readonly brandIconSrcSetNav = APP_BRAND_ICON_SRCSET_NAV;
  readonly popoverSelectInterfaceOptions = { cssClass: 'settings-select-overlay' };
  readonly languageSelectInterfaceOptions = { cssClass: 'settings-select-overlay' };

  constructor(
    private tabsService: TabsService,
    private router: Router,
    private menu: MenuController,
    private pickerController: PickerController,
    private refFrequencyService: RefFreqService,
    private soundsService: SoundsService,
    private activitySession: ActivitySessionService,
    readonly i18n: LocalizationService,
  ) { }
  @ViewChild('tabs', { static: false }) tabs: IonTabs | undefined;

  ngOnInit(): void {
    addIcons({ checkmarkOutline, close, musicalNote, musicalNotes, optionsOutline, pulseOutline, settingsOutline, textOutline, volumeHighOutline, moonOutline, eyeOutline, languageOutline });
    this.refFrequencyService.getRefFrequency().subscribe(value => {
      this.refFrequencyValue$ = value;
    });
    this.loadStateFromLocalStorage();
    this.ensureActivityRoute();
    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.ensureActivityRoute());
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
  }

  private ensureActivityRoute(): void {
    const current = this.modeFromUrl();
    if (current) {
      this.exerciseMode = current;
    } else {
      void this.router.navigate(['/home', MODE_ROUTES[this.exerciseMode]], { replaceUrl: true });
    }
    void this.syncIonTabsSelection();
  }

  private async syncIonTabsSelection(): Promise<void> {
    try {
      await this.tabs?.select(MODE_ROUTES[this.modeFromUrl() ?? 'instrument']);
    } catch {
      // Tab may already be selected or tabs not ready yet.
    }
  }

  private modeFromUrl(): ExerciseMode | null {
    const mode = (Object.keys(MODE_ROUTES) as ExerciseMode[])
      .find(m => this.router.url.includes(`/home/${MODE_ROUTES[m]}`));
    return mode ?? null;
  }

  isDisabled(): boolean {
    return this.tabsService.getDisabled();
  }

  isInstrumentSelectDisabled(): boolean {
    return false;
  }

  onTabsChange(event: { detail?: { tab?: string }; tab?: string }) {
    const tabId = event.detail?.tab ?? event.tab;
    const mode = (Object.keys(MODE_ROUTES) as ExerciseMode[]).find(key => MODE_ROUTES[key] === tabId);
    if (mode) {
      this.exerciseMode = mode;
    }
  }

  async closeMenu() {
    await this.menu.close('settingsMenu');
  }

  private loadStateFromLocalStorage() {
    const { mode, instrument } = this.parseStoredModeAndInstrument();
    this.exerciseMode = mode;
    this.selectedInstrument = instrument;
    this.practiceDisplay = localStorage.getItem('practiceDisplay') === 'tuner' ? 'tuner' : 'fingering';
    this.applyExerciseModeToSounds();
    this.useFlatsAndSharps = this.retrieveAndParseFromLocalStorage('useFlatsAndSharps', false);
    this.useDynamics = this.retrieveAndParseFromLocalStorage('useDynamics', false);
    this.isDarkMode = initialDarkMode();
    this.language = localStorage.getItem('language') ?? 'en';
    this.applyDarkMode(this.isDarkMode);
  }

  private parseStoredModeAndInstrument(): { mode: ExerciseMode; instrument: string } {
    const savedMode = localStorage.getItem('mode');
    const savedInstrument = localStorage.getItem('selectedInstrument');

    let mode: ExerciseMode = 'instrument';
    let instrument = 'trumpet';

    if (savedInstrument && savedInstrument !== 'tuner' && INSTRUMENT_OPTIONS.includes(savedInstrument as typeof INSTRUMENT_OPTIONS[number])) {
      instrument = savedInstrument;
    }

    if (isExerciseMode(savedMode)) {
      mode = savedMode;
    } else if (savedInstrument === 'tuner') {
      mode = 'tuner';
    } else if (savedMode && INSTRUMENT_OPTIONS.includes(savedMode as typeof INSTRUMENT_OPTIONS[number])) {
      mode = 'instrument';
      instrument = savedMode;
    }

    return { mode, instrument };
  }

  private retrieveAndParseFromLocalStorage(key: string, defaultValue: any): any {
    const storedValue = localStorage.getItem(key);
    return storedValue ? JSON.parse(storedValue) : defaultValue;
  }

  private emitSettingsUpdated() {
    window.dispatchEvent(new CustomEvent('mei-settings-updated'));
  }

  private saveStateToLocalStorage() {
    localStorage.setItem('mode', this.exerciseMode);
    localStorage.setItem('selectedInstrument', this.selectedInstrument);
    localStorage.setItem('useFlatsAndSharps', JSON.stringify(this.useFlatsAndSharps));
    localStorage.setItem('useDynamics', JSON.stringify(this.useDynamics));
    localStorage.setItem('language', this.language);
  }

  private applyExerciseModeToSounds() {
    this.soundsService.setInstrument(this.selectedInstrument);
  }

  applyDarkMode(isDark: boolean) {
    if (isDark) {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }

  async selectMode(mode: ExerciseMode): Promise<void> {
    if (this.isDisabled()) {
      return;
    }

    if (mode !== 'tuner') {
      void this.soundsService.unlockAudio();
    }

    await this.openActivity(mode);
    await this.closeMenu();
  }

  async openActivity(mode: ExerciseMode): Promise<void> {
    const route = MODE_ROUTES[mode];
    if (this.router.url.includes(`/home/${route}`)) {
      return;
    }

    if (mode === 'tuner') {
      // Unlock shared audio during the navigation gesture when the browser requires it.
      void this.soundsService.unlockAudio();
    }
    if (this.activitySession.isActive) {
      await this.activitySession.cancel('superseded');
    }
    this.exerciseMode = mode;
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
    await this.router.navigate(['/home', route]);
  }

  selectInstrument(event: CustomEvent) {
    if (this.isInstrumentSelectDisabled()) {
      return;
    }

    const value = event.detail.value;
    if (!INSTRUMENT_OPTIONS.includes(value)) {
      return;
    }

    this.selectedInstrument = value;
    this.applyExerciseModeToSounds();
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
  }

  changePracticeDisplay(event: CustomEvent<{ value: string }>): void {
    const { value } = event.detail;
    if (this.isDisabled() || (value !== 'fingering' && value !== 'tuner')) {
      return;
    }

    this.practiceDisplay = value;
    localStorage.setItem('practiceDisplay', value);
    this.emitSettingsUpdated();
  }

  switchUseFlatsAndSharps(event: CustomEvent) {
    this.useFlatsAndSharps = event.detail.checked;
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
  }

  switchUseDynamics(event: CustomEvent) {
    this.useDynamics = event.detail.checked;
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
  }

  switchDarkMode(event: CustomEvent) {
    this.isDarkMode = event.detail.checked;
    this.applyDarkMode(this.isDarkMode);
    // Saved only here: until the user chooses, the app follows the system.
    localStorage.setItem('isDarkMode', JSON.stringify(this.isDarkMode));
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
  }

  changeLanguage(event: CustomEvent) {
    this.language = event.detail.value;
    this.saveStateToLocalStorage();
    this.emitSettingsUpdated();
  }


  async openPrivacy(): Promise<void> {
    await this.closeMenu();
    void this.router.navigate(['/privacy']);
  }

  async openPicker(type: 'frequency') {
    if (this.isDisabled()) {
      return;
    }

    const options = range(MINREFFREQUENCY, MAXREFFREQUENCY + 1, 1).map(value => ({
      value,
      text: `${this.i18n.number(value)} Hz`,
    }));

    const selectedIndex = options.findIndex(option => option.value === this.refFrequencyValue$);

    const picker = await this.pickerController.create({
      cssClass: 'settings-picker-overlay',
      columns: [
        {
          name: type,
          options,
          selectedIndex,
        },
      ],
      buttons: [
        {
          text: this.i18n.message('cancel'),
          role: 'cancel',
        },
        {
          text: this.i18n.message('confirm'),
          handler: (value) => {
            this.refFrequencyValue$ = value[type].value;
            this.refFrequencyService.setRefFrequency(this.refFrequencyValue$);
            localStorage.setItem('refFrequencyValue', this.refFrequencyValue$.toString());
            this.emitSettingsUpdated();
          }
        },
      ],
    });

    await picker.present();
  }

  async openMenu() {
    if (await this.menu.isOpen('settingsMenu')) {
      await this.menu.close('settingsMenu');
    } else {
      await this.menu.open('settingsMenu');
    }
  }
}
