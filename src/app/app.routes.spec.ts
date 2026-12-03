import { Capacitor } from '@capacitor/core';
import { BehaviorSubject } from 'rxjs';
import { PitchInputSession } from './core/activity/activity-context';
import { PitchService } from './services/pitch.service';
import { RefFreqService } from './services/ref-freq.service';
import { routes } from './app.routes';
import { PitchComponent } from './pages/pitchlite/pitchlite.page';

describe('activity routes', () => {
  it('routes to the standalone tuner and keeps the previous link working', async () => {
    const home = routes.find(route => route.path === 'home');
    const exercise = home?.children?.find(route => route.path === 'exercise');
    const intonation = home?.children?.find(route => route.path === 'intonation');
    const tuner = home?.children?.find(route => route.path === 'tuner');

    expect(exercise).toBeDefined();
    expect(intonation?.redirectTo).toBe('tuner');
    expect(await tuner?.loadComponent?.()).toBe(PitchComponent);
  });
});

describe('standalone tuner microphone', () => {
  let page: PitchComponent;
  let acquire: jasmine.Spy;
  let release: jasmine.Spy;

  beforeEach(() => {
    spyOn(Capacitor, 'isNativePlatform').and.returnValue(true);
    acquire = jasmine.createSpy('acquire');
    release = jasmine.createSpy('release').and.resolveTo();
    const pitchService = { acquire, pitch$: new BehaviorSubject(0) } as unknown as PitchService;
    page = new PitchComponent(new RefFreqService(), pitchService);
  });

  afterEach(() => page.ngOnDestroy());

  it('releases the microphone when leaving an active tuner', async () => {
    acquire.and.callFake(async (signal: AbortSignal) => {
      signal.addEventListener('abort', release);
      return { release };
    });

    await page.ionViewDidEnter();
    expect(acquire).toHaveBeenCalledTimes(1);
    expect(page.detecting).toBeTrue();

    page.ionViewWillLeave();

    expect(release).toHaveBeenCalledTimes(1);
    expect(page.detecting).toBeFalse();
  });

  it('releases a microphone acquired after leaving the tuner', async () => {
    acquire.and.callFake(async (signal: AbortSignal): Promise<PitchInputSession> => {
      await Promise.resolve();
      expect(signal.aborted).toBeTrue();
      return { release };
    });

    const started = page.ionViewDidEnter();
    page.ionViewWillLeave();
    await started;

    expect(release).toHaveBeenCalledTimes(1);
    expect(page.detecting).toBeFalse();
    expect(page.starting).toBeFalse();
  });

  it('starts listening again if the learner returns during microphone setup', async () => {
    acquire.and.resolveTo({ release });

    const firstEntry = page.ionViewDidEnter();
    page.ionViewWillLeave();
    const secondEntry = page.ionViewDidEnter();
    await Promise.all([firstEntry, secondEntry]);

    expect(release).toHaveBeenCalledTimes(1);
    expect(acquire).toHaveBeenCalledTimes(2);
    expect(page.detecting).toBeTrue();
  });

  it('offers an explicit microphone gesture only on an unactivated browser page', async () => {
    (Capacitor.isNativePlatform as jasmine.Spy).and.returnValue(false);
    const browser = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    spyOnProperty(browser, 'userActivation', 'get').and.returnValue({ hasBeenActive: false });
    acquire.and.resolveTo({ release });

    await page.ionViewDidEnter();
    expect(acquire).not.toHaveBeenCalled();
    expect(page.needsGesture).toBeTrue();

    await page.start();
    expect(acquire).toHaveBeenCalledTimes(1);
    expect(page.needsGesture).toBeFalse();
    expect(page.detecting).toBeTrue();
  });
});
