import {
  normalizeAudioFrame,
  PITCH_MINIMUM_HZ,
  PitchService,
  scaleArrayToMinusOneToOne
} from './pitch.service';

describe('PitchService current detector preprocessing', () => {
  it('uses a hard-coded 140 Hz minimum detector pitch', () => {
    expect(PITCH_MINIMUM_HZ).toBe(140);
  });

  it('normalizes a non-silent frame by its absolute peak', () => {
    const normalized = scaleArrayToMinusOneToOne(
      new Float32Array([-0.5, 0.25, 1])
    );

    expect(Array.from(normalized)).toEqual([-0.5, 0.25, 1]);
  });

  it('normalizes silence to finite zeros and classifies it explicitly', () => {
    const normalized = scaleArrayToMinusOneToOne(
      new Float32Array([0, 0, 0])
    );
    const result = normalizeAudioFrame(new Float32Array([0, 0, 0]));

    expect(Array.from(normalized)).toEqual([0, 0, 0]);
    expect(Array.from(normalized).every(Number.isFinite)).toBeTrue();
    expect(result.kind).toBe('silence');
  });

  it('classifies non-finite frames as invalid without propagating NaN', () => {
    const result = normalizeAudioFrame(
      new Float32Array([0, Number.NaN, 1])
    );

    expect(result.kind).toBe('invalid');
    expect(Array.from(result.data)).toEqual([0, 0, 0]);
  });
});

describe('PitchService microphone release', () => {
  it('detaches and closes the worklet port before releasing the WASM buffers', () => {
    const service = new PitchService();
    const port = { onmessage: () => undefined, close: jasmine.createSpy('port.close') };
    const node = { port, disconnect: jasmine.createSpy('node.disconnect') };
    const free = jasmine.createSpy('wasm.free').and.callFake(() => {
      expect(port.onmessage).toBeNull();
      expect(port.close).toHaveBeenCalledTimes(1);
    });
    Object.assign(service, { accumNode: node, wasmModule: { _free: free }, ptr: 8, ptrPitches: 16 });

    service.disconnect();
    service.disconnect();

    expect(node.disconnect).toHaveBeenCalledTimes(1);
    expect(free.calls.allArgs()).toEqual([[16], [8]]);
  });
});
