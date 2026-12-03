/**
 * This file is part of the Music Education Interface project.
 * Licensed under the GNU Affero General Public License v3.0.
 * See the LICENSE file for more details.
 */

const hopSize = 512;
const maximumHz = 3000;
const silenceRms = 0.001;
const yinThreshold = 0.18;

type YinEstimate =
    | { kind: 'voiced'; frequencyHz: number }
    | { kind: 'unvoiced'; reason: 'silence' | 'invalid' | 'out-of-range' };

/**
 * Causal YIN over raw mono PCM. Based on de Cheveigné and Kawahara (2002),
 * with a fixed comparison interval and a check for dominant second harmonics.
 */
export class YinPitchTracker {
    private readonly frame: Float32Array;
    private readonly differences: Float64Array;
    private readonly minLag: number;
    private readonly maxLag: number;
    private readonly comparisonLength: number;
    private readonly hopStart: number;
    private received = 0;
    private offset = 0;

    constructor(
        private readonly sampleRate: number,
        windowMs = 35,
        private readonly minimumHz = 60,
    ) {
        this.frame = new Float32Array(Math.round(windowMs * sampleRate / 1000));
        this.minLag = Math.max(2, Math.floor(sampleRate / maximumHz));
        this.maxLag = Math.ceil(sampleRate / minimumHz);
        this.comparisonLength = this.frame.length - this.maxLag - 1;
        this.hopStart = this.frame.length - hopSize;
        this.differences = new Float64Array(this.maxLag + 2);
        this.differences[0] = 1;
    }

    push(samples: Float32Array, emit: (estimate: YinEstimate) => void): void {
        if (samples.some(sample => !Number.isFinite(sample))) {
            this.received = 0;
            this.offset = 0;
            emit({ kind: 'unvoiced', reason: 'invalid' });
            return;
        }

        // If the device's sample rate makes the window shorter than the hop,
        // skip the portion of each hop outside the trailing analysis window.
        for (const sample of samples) {
            const index = this.hopStart + this.offset;
            if (index >= 0) {
                this.frame[index] = sample;
            }
            this.offset += 1;
            this.received = Math.min(this.frame.length, this.received + 1);
            if (this.offset === hopSize) {
                const estimate = this.received === this.frame.length ? this.estimate() : undefined;
                this.frame.copyWithin(0, hopSize);
                this.offset = 0;
                if (estimate) {
                    emit(estimate);
                }
            }
        }
    }

    private estimate(): YinEstimate {
        let energy = 0;
        for (const sample of this.frame) {
            energy += sample * sample;
        }
        if (energy < silenceRms ** 2 * this.frame.length) {
            return { kind: 'unvoiced', reason: 'silence' };
        }

        let cumulative = 0;
        for (let lag = 1; lag <= this.maxLag + 1; lag++) {
            let mismatch = 0;
            for (let index = 0; index < this.comparisonLength; index++) {
                const delta = this.frame[index] - this.frame[index + lag];
                mismatch += delta * delta;
            }
            cumulative += mismatch;
            this.differences[lag] = cumulative > 0 ? lag * mismatch / cumulative : 1;
        }

        let period = this.minLag;
        while (period <= this.maxLag && this.differences[period] >= yinThreshold) {
            period++;
        }
        if (period > this.maxLag) {
            return { kind: 'unvoiced', reason: 'silence' };
        }
        while (period < this.maxLag && this.differences[period + 1] < this.differences[period]) {
            period++;
        }

        const doubled = 2 * period;
        if (doubled + 2 <= this.maxLag) {
            let alternative = doubled;
            for (let candidate = doubled - 2; candidate <= doubled + 2; candidate++) {
                if (this.differences[candidate] < this.differences[alternative]) {
                    alternative = candidate;
                }
            }
            const mismatch = this.differences[period];
            const alternativeMismatch = this.differences[alternative];
            if (alternativeMismatch + 0.02 < mismatch && alternativeMismatch < 0.5 * mismatch) {
                period = alternative;
            }
        }

        const left = this.differences[period - 1];
        const center = this.differences[period];
        const right = this.differences[period + 1];
        const curvature = left + right - 2 * center;
        const adjustment = curvature > 0
            ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curvature)))
            : 0;
        const frequencyHz = this.sampleRate / (period + adjustment);
        if (frequencyHz < this.minimumHz * 0.99 || frequencyHz > maximumHz * 1.01) {
            return { kind: 'unvoiced', reason: 'out-of-range' };
        }
        return { kind: 'voiced', frequencyHz };
    }
}
