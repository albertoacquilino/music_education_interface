/**
 * This file is part of the Music Education Interface project.
 * Copyright (C) 2025 Alberto Acquilino
 *
 * Licensed under the GNU Affero General Public License v3.0.
 * See the LICENSE file for more details.
 */

import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { IonicModule } from '@ionic/angular';
import { ChromaticTunerComponent } from '../../components/chromatic-tuner/chromatic-tuner.component';
import { PitchService } from '../../services/pitch.service';
import { RefFreqService } from '../../services/ref-freq.service';
import { TranslatePipe } from '../../i18n/translate.pipe';

@Component({
  selector: 'app-pitchlite',
  templateUrl: './pitchlite.page.html',
  styleUrls: ['./pitchlite.page.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule, ChromaticTunerComponent, TranslatePipe]
})
export class PitchComponent implements OnDestroy {
  readonly referenceA4Hz$ = this.refFreqService.getRefFrequency();
  readonly pitchHz$ = this.pitchService.pitch$;
  starting = false;
  microphoneFailed = false;
  needsGesture = false;
  noteNames = localStorage.getItem('language') ?? 'en';

  private visible = false;
  private microphone?: AbortController;
  private opening?: Promise<void>;

  constructor(
    private readonly refFreqService: RefFreqService,
    private readonly pitchService: PitchService
  ) {}

  get detecting(): boolean {
    return !!this.microphone && !this.starting;
  }

  @HostListener('window:mei-settings-updated')
  refreshNoteNames(): void {
    this.noteNames = localStorage.getItem('language') ?? 'en';
  }

  ionViewDidEnter(): Promise<void> {
    this.visible = true;
    // A browser can open the tuner directly before any interaction has unlocked Web Audio.
    const browser = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    this.needsGesture = !Capacitor.isNativePlatform() && browser.userActivation?.hasBeenActive === false;
    return this.needsGesture ? Promise.resolve() : this.start();
  }

  async start(): Promise<void> {
    if (this.opening) {
      await this.opening;
    }
    if (!this.visible || this.microphone) {
      return;
    }

    const microphone = new AbortController();
    this.microphone = microphone;
    this.starting = true;
    this.microphoneFailed = false;
    this.needsGesture = false;
    this.opening = this.openMicrophone(microphone);
    try {
      await this.opening;
    } finally {
      this.opening = undefined;
      this.starting = false;
    }
  }

  ionViewWillLeave(): void {
    this.visible = false;
    this.microphone?.abort();
    this.microphone = undefined;
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
  }

  private async openMicrophone(microphone: AbortController): Promise<void> {
    try {
      const session = await this.pitchService.acquire(microphone.signal);
      if (microphone.signal.aborted) {
        await session.release();
      }
    } catch {
      if (!microphone.signal.aborted) {
        this.microphone = undefined;
        this.microphoneFailed = true;
      }
    }
  }
}
