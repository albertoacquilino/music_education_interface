import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { LANGUAGES, LOCALES } from './locales';
import { LocalizationService } from './localization.service';
import { TranslatePipe } from './translate.pipe';

const POLICY_VERSION = '2.1';
const POLICY_EFFECTIVE_DATE = new Date('2026-12-03T00:00:00Z');

@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [CommonModule, RouterLink, IonicModule, TranslatePipe],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ 'privacy' | translate }}</ion-title>
        <ion-buttons slot="end">
          <ion-button routerLink="/home/exercise">{{ 'close' | translate }}</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <main>
        <h1>Music Education Interface</h1>
        <ion-select
          [label]="'language' | translate"
          [value]="i18n.preference"
          [cancelText]="'cancel' | translate"
          [okText]="'confirm' | translate"
          (ionChange)="i18n.setPreference($event.detail.value)"
        >
          <ion-select-option value="system">{{ 'systemLanguage' | translate }}</ion-select-option>
          <ion-select-option *ngFor="let locale of locales" [value]="locale" [attr.lang]="locale">
            {{ names[locale] }}
          </ion-select-option>
        </ion-select>
        <p>{{ 'privacyVersion' | translate:policyVersion }}</p>
        <p>{{ 'privacyAudio' | translate }}</p>
        <p>{{ 'privacyStorage' | translate }}</p>
        <p>{{ 'privacyEditions' | translate }}</p>
        <p>{{ 'privacyNetwork' | translate }}</p>
        <p>{{ 'privacyLegacy' | translate }}</p>
        <a href="mailto:albertoacquilino@gmail.com"><bdi>albertoacquilino@gmail.com</bdi></a>
      </main>
    </ion-content>
  `,
  styles: [`
    main { max-width: 46rem; margin-inline: auto; padding: 1rem; line-height: 1.6; }
    ion-select { width: fit-content; }
  `]
})
export class PrivacyPage {
  readonly names = LANGUAGES;
  readonly locales = LOCALES;

  get policyVersion(): { version: string; date: string } {
    return {
      version: POLICY_VERSION,
      date: new Intl.DateTimeFormat(this.i18n.locale, {
        dateStyle: 'long', calendar: 'gregory', timeZone: 'UTC'
      }).format(POLICY_EFFECTIVE_DATE)
    };
  }

  constructor(readonly i18n: LocalizationService) {}
}
