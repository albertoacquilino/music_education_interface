import { LocalizationService } from '../../i18n/localization.service';
import { NoteSelectorComponent } from '../../components/note-selector/note-selector.component';
import { TempoSelectorComponent } from '../../components/tempo-selector/tempo-selector.component';
import { PickerController } from '@ionic/angular';
import { MINTEMPO, MAXTEMPO } from '../../constants';
import { ChangeDetectorRef, EventEmitter } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import {
  PrepareListenPlayController
} from '../../activities/prepare-listen-play/prepare-listen-play.controller';
import {
  PrepareListenPlayResult,
  PrepareListenPlayState
} from '../../activities/prepare-listen-play/prepare-listen-play.types';
import { ActivitySnapshot } from '../../core/activity/activity.types';
import { InstrumentRegistryService } from '../../instruments/instrument-registry.service';
import { ScoreNotationAdapter } from '../../adapters/notation/score-notation.adapter';
import { BeatService } from '../../services/beat.service';
import { HomePage } from './home.page';

describe('HomePage activity host', () => {
  let page: HomePage;
  let session: any;
  let sounds: any;
  let pitch: any;
  let refFrequency$: BehaviorSubject<number>;
  let tabs: any;
  let cdr: jasmine.SpyObj<ChangeDetectorRef>;
  let instruments: InstrumentRegistryService;

  it('restores flute preferences and renders the selected non-transposing target', () => {
    localStorage.setItem('selectedInstrument', 'flute');
    page.ngOnInit();
    expect(page.selectedInstrument).toBe('flute');
    expect(page.NOTES.length).toBe(37);
    const instrument = instruments.get('flute-c');
    (page as any).renderFingering(instruments.resolveTarget('flute-c', instrument.notes[36].id, 450));
    expect(page.flutePosition).toBe('assets/images/flute_positions/B6.svg');
    expect(page.fluteAlt).toContain('B6');
    page.ngOnDestroy();
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jasmine.clock().install();

    session = {
      isActive: false,
      start: jasmine.createSpy('start').and.callFake(async () => {
        session.isActive = true;
      }),
      cancel: jasmine.createSpy('cancel').and.callFake(async () => {
        session.isActive = false;
        return null;
      })
    };
    sounds = {
      loading$: new BehaviorSubject<boolean>(false),
      setInstrument: jasmine.createSpy('setInstrument').and.resolveTo(),
      unlockFromUserGesture: jasmine.createSpy('unlock').and.resolveTo(),
      preloadInstrument: jasmine.createSpy('preload').and.resolveTo(),
      playMetronome: jasmine.createSpy('metronome'),
      playReference: jasmine.createSpy('reference'),
      stopAll: jasmine.createSpy('stopAll')
    };
    pitch = {
      estimates$: new BehaviorSubject({
        kind: 'unvoiced',
        reason: 'silence',
        capturedAtMs: 0,
        emittedAtMs: 0
      }),
      acquire: jasmine.createSpy('acquire')
    };
    refFrequency$ = new BehaviorSubject(440);
    const refFrequency = {
      getRefFrequency: jasmine.createSpy('getRefFrequency')
        .and.returnValue(refFrequency$),
      setRefFrequency: jasmine.createSpy('setRefFrequency')
    };
    tabs = jasmine.createSpyObj('TabsService', ['setDisabled']);
    cdr = jasmine.createSpyObj<ChangeDetectorRef>(
      'ChangeDetectorRef',
      ['markForCheck', 'detectChanges']
    );
    instruments = new InstrumentRegistryService();

    page = new HomePage(
      sounds,
      jasmine.createSpyObj('PickerController', ['create']),
      new BeatService(),
      jasmine.createSpyObj('AlertController', ['create']),
      refFrequency as any,
      tabs,
      pitch,
      cdr,
      session,
      {
        nowMs: () => 0,
        every: jasmine.createSpy('every')
      } as any,
      instruments,
      new ScoreNotationAdapter(),
      new LocalizationService(document.implementation.createHTMLDocument())
    );
    page.ngOnInit();
  });

  afterEach(() => {
    page.ngOnDestroy();
    jasmine.clock().uninstall();
  });

  for (const legacyId of ['trumpet', 'clarinet', 'oboe', 'flute'] as const) {
    it('uses backdrop selections in the next exercise for ' + legacyId, async () => {
      page.selectedInstrument = legacyId;
      (page as any).applyExerciseConfiguration();
      page.useFlatsAndSharps = true;
      page.lowNote = 0;
      page.highNote = 2;
      const low = new NoteSelectorComponent();
      low.note = page.lowNote;
      low.resetDraftNote();
      low.change.subscribe(value => page.changeLowNote(value));
      low.draftNote = 4;
      low.commitSelection('backdrop');
      expect(page.lowNote).toBe(4);
      expect(page.highNote).toBe(4); // Existing crossed-range correction.
      const high = new NoteSelectorComponent();
      high.note = page.highNote;
      high.resetDraftNote();
      high.change.subscribe(value => page.changeHighNote(value));
      high.draftNote = 6;
      high.commitSelection('backdrop');

      let dismiss!: (value: { role: string }) => void;
      const picker = {
        present: async () => {},
        onWillDismiss: () => new Promise(resolve => { dismiss = resolve; }),
        getColumn: async () => ({ selectedIndex: 0, options: [{ value: 120 }] })
      };
      const tempo = new TempoSelectorComponent(
        { create: async () => picker } as unknown as PickerController,
        new LocalizationService(document.implementation.createHTMLDocument())
      );
      tempo.tempo = 80;
      tempo.change.subscribe(value => page.changeTempo(value));
      await tempo.openPicker();
      dismiss({ role: 'backdrop' });
      await Promise.resolve();
      await Promise.resolve();
      await page.startStop();
      const instrument = instruments.fromLegacyId(legacyId);
      expect(session.start.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({
        instrumentId: instrument.id, tempoBpm: 120, lowNoteIndex: 4, highNoteIndex: 6,
        lowNoteId: instrument.notes[4].id, highNoteId: instrument.notes[6].id
      }));
    });
  }

  it('retains note bounds, note ordering and tempo validation', async () => {
    page.useFlatsAndSharps = true;
    page.changeLowNote(999);
    expect(page.lowNote).toBe(page.NOTES.length - 1);
    expect(page.highNote).toBe(page.lowNote);
    page.changeHighNote(-5);
    expect(page.lowNote).toBe(0);
    expect(page.highNote).toBe(0);
    page.useFlatsAndSharps = false;
    page.changeHighNote(0); // Trumpet's first chromatic note is F#3.
    expect(page.lowNote).toBe(0);
    expect(page.highNote).toBe(1); // Existing natural-note correction to G3.
    page.changeLowNote(0);
    expect(page.lowNote).toBe(1);
    page.changeTempo(120);
    page.changeTempo(MINTEMPO - 1);
    page.changeTempo(MAXTEMPO + 1);
    await page.startStop();
    expect(session.start.calls.mostRecent().args[1].tempoBpm).toBe(120);
  });

  it('shows initialization failures and allows the next Start to retry', async () => {
    session.start.and.rejectWith(new Error('fixture initialization failure'));
    await page.startStop();
    expect(page.startError).toContain('try Start again');
    expect(tabs.setDisabled).toHaveBeenCalledWith(false);
    session.start.and.callFake(async () => { session.isActive = true; });
    await page.startStop();
    expect(page.startError).toBe('');
    expect(session.start).toHaveBeenCalledTimes(2);
  });

  it('starts by composing a typed controller configuration rather than orchestrating resources', async () => {
    page.selectedInstrument = 'clarinet';
    (page as any).applyExerciseConfiguration();
    page.lowNote = 17;
    page.highNote = 19;
    page.refFrequencyValue$ = 450;

    await page.startStop();

    expect(session.start).toHaveBeenCalledTimes(1);
    const [controller, config, context] = session.start.calls.mostRecent().args;
    expect(controller instanceof PrepareListenPlayController).toBeTrue();
    expect(config).toEqual(jasmine.objectContaining({
      instrumentId: 'clarinet-bb',
      lowNoteIndex: 17,
      highNoteIndex: 19,
      beatsPerPhase: 4,
      cycles: 12,
      referenceA4Hz: 450,
      pitchDisplay: 'off'
    }));
    expect(context.audio).toBe(sounds);
    expect(context.pitch).toBe(pitch);
    expect(sounds.unlockFromUserGesture).not.toHaveBeenCalled();
    expect(pitch.acquire).not.toHaveBeenCalled();
    expect(tabs.setDisabled).toHaveBeenCalledWith(true);
  });

  it('uses the restored chromatic display with the selected instrument and range', async () => {
    page.ngAfterViewInit();
    localStorage.setItem('selectedInstrument', 'flute');
    localStorage.setItem('practiceDisplay', 'tuner');
    window.dispatchEvent(new CustomEvent('mei-settings-updated'));
    page.changeLowNote(15);
    page.changeHighNote(17);

    await page.startStop();

    expect(page.isTunerExercise()).toBeTrue();
    expect(session.start.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({
      instrumentId: 'flute-c',
      lowNoteIndex: 15,
      highNoteIndex: 17,
      pitchDisplay: 'chromatic'
    }));
  });

  it('renders typed controller snapshots without deciding phase transitions', () => {
    const controller = (page as any).controller as PrepareListenPlayController;
    const instrument = instruments.get('trumpet-bb');
    const target = instruments.resolveTarget(
      instrument.id,
      instrument.notes[13].id,
      440
    );
    const score = new ScoreNotationAdapter().forPrepareListenPlay(target);
    const state: PrepareListenPlayState = {
      phase: 'preparing',
      cycleNumber: 1,
      beatIndex: 0,
      target,
      score,
      dynamicGain: 1
    };

    controller.snapshot$.next({
      lifecycle: 'running',
      sessionId: 'test',
      state
    });

    expect(page.currentAction).toBe('Rest');
    expect(page.currentBeat).toBe(0);
    expect(page.currentNote).toBe(13);
    expect(page.trumpetBtns).toEqual([]);

    controller.snapshot$.next({
      lifecycle: 'running',
      sessionId: 'test',
      state: {
        ...state,
        phase: 'playing'
      }
    });
    expect(page.currentAction).toBe('Play');
    expect(page.tunerPitchHz).toBe(0);
  });

  it('handles one terminal result as view cleanup', () => {
    const controller = (page as any).controller as PrepareListenPlayController;
    const result: PrepareListenPlayResult = {
      activityId: 'prepare-listen-play',
      activityVersion: '1.0.0',
      sessionId: 'test',
      outcome: 'completed',
      startedAtMs: 0,
      endedAtMs: 1,
      plannedCycles: 12,
      completedCycles: 12,
      presentedTargetIds: [],
      collectedMeans: { 1: [440] }
    };

    controller.snapshot$.next({
      lifecycle: 'completed',
      sessionId: 'test',
      result
    });

    expect(page.collectedMeansObject).toEqual({ 1: [440] });
    expect(tabs.setDisabled).toHaveBeenCalledOnceWith(false);
    expect(page.currentAction).toBe('');
  });

  it('delegates learner stop and navigation cancellation to the session boundary', async () => {
    session.isActive = true;
    await page.startStop();
    expect(session.cancel).toHaveBeenCalledWith('learner-stop');

    page.ionViewWillLeave();
    expect(session.cancel).toHaveBeenCalledWith('navigation');
  });

  it('releases reference-frequency, timer, and controller subscriptions on destroy', () => {
    const checkMuted = spyOn(page, 'checkMuted').and.resolveTo();
    const controller = (page as any).controller as PrepareListenPlayController;
    const beforeDestroyFrequency = page.refFrequencyValue$;

    page.ngOnDestroy();
    refFrequency$.next(450);
    jasmine.clock().tick(1000);
    controller.snapshot$.next({ lifecycle: 'idle' });

    expect(page.refFrequencyValue$).toBe(beforeDestroyFrequency);
    expect(checkMuted).not.toHaveBeenCalled();
  });
});
