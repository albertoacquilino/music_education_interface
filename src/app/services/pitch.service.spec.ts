import { NgZone } from '@angular/core';
import { PitchEstimate } from '../core/activity/activity-context';
import { PitchService } from './pitch.service';
import { YinPitchTracker } from './yin-pitch-tracker';

function tone(rate: number, frequencyHz: number, length: number): Float32Array {
    return Float32Array.from({ length }, (_, index) =>
        0.1 * Math.sin(2 * Math.PI * frequencyHz * index / rate));
}

describe('YinPitchTracker', () => {
    for (const rate of [44100, 48000]) {
        it('tracks raw audio at ' + rate + ' Hz with a 512-sample hop', () => {
            const tracker = new YinPitchTracker(rate);
            const frequencyHz = 65.406 * 2 ** (3 / 1200);
            const samples = tone(rate, frequencyHz, 2560);
            const receive = jasmine.createSpy('receive');

            for (let offset = 0; offset < samples.length; offset += 128) {
                tracker.push(samples.subarray(offset, offset + 128), receive);
                if (offset + 128 < 2048) {
                    expect(receive).not.toHaveBeenCalled();
                }
            }

            expect(receive).toHaveBeenCalledTimes(2);
            for (const [estimate] of receive.calls.allArgs()) {
                expect(estimate.kind).toBe('voiced');
                expect(Math.abs(1200 * Math.log2(estimate.frequencyHz / frequencyHz))).toBeLessThan(1);
            }
        });
    }

    it('clears the analysis history after non-finite audio and classifies quiet input', () => {
        const tracker = new YinPitchTracker(48000);
        const receive = jasmine.createSpy('receive');
        tracker.push(tone(48000, 440, 2048), receive);

        tracker.push(new Float32Array([NaN]), receive);
        expect(receive.calls.mostRecent().args[0]).toEqual({ kind: 'unvoiced', reason: 'invalid' });
        receive.calls.reset();

        tracker.push(new Float32Array(1920), receive);
        expect(receive).not.toHaveBeenCalled();
        tracker.push(new Float32Array(128), receive);
        expect(receive).toHaveBeenCalledOnceWith({ kind: 'unvoiced', reason: 'silence' });
    });
});

describe('PitchService microphone session', () => {
    it('publishes worklet audio as pitch estimates and detaches the old handler on release', async () => {
        const service = new PitchService(new NgZone({ enableLongStackTrace: false }));
        const port = {
            onmessage: null as ((event: MessageEvent) => void) | null,
            close: jasmine.createSpy('port.close')
        };
        const node = {
            port,
            connect: jasmine.createSpy('node.connect'),
            disconnect: jasmine.createSpy('node.disconnect')
        };
        const track = { stop: jasmine.createSpy('track.stop') };
        const stream = { active: true, getTracks: () => [track] } as unknown as MediaStream;
        const context = {
            sampleRate: 48000,
            audioWorklet: { addModule: jasmine.createSpy('addModule').and.resolveTo() },
            createGain: () => ({ connect: () => undefined, gain: { value: 1 }, disconnect: () => undefined }),
            createMediaStreamSource: () => ({ connect: () => undefined, disconnect: () => undefined })
        };
        spyOn<any>(service, 'ensureAudioContext').and.resolveTo(context);
        spyOn(navigator.mediaDevices, 'getUserMedia').and.resolveTo(stream);
        spyOn(window, 'AudioWorkletNode').and.returnValue(node as unknown as AudioWorkletNode);
        const recorded: PitchEstimate[] = [];
        const subscription = service.estimates$.subscribe(estimate => recorded.push(estimate));

        try {
            const session = await service.acquire(new AbortController().signal);
            const send = port.onmessage!;
            const samples = tone(48000, 440, 2048);
            for (let offset = 0; offset < samples.length; offset += 128) {
                send(new MessageEvent('message', { data: { data: samples.subarray(offset, offset + 128) } }));
            }
            expect(recorded[1]).toEqual(jasmine.objectContaining({
                kind: 'voiced',
                frequencyHz: jasmine.any(Number)
            }));
            expect(service.pitch$.value).toBeCloseTo(440, 0);

            await session.release();
            await session.release();
            send(new MessageEvent('message', { data: { data: samples } }));
            expect(port.onmessage).toBeNull();
            expect(port.close).toHaveBeenCalledTimes(1);
            expect(track.stop).toHaveBeenCalledTimes(1);
            expect(recorded.length).toBe(3);
            expect(recorded[2].kind).toBe('unvoiced');
        } finally {
            subscription.unsubscribe();
            service.disconnect();
        }
    });
});
