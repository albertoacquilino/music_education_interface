/**
 * This file is part of the Music Education Interface project.
 * Copyright (C) 2025 Alberto Acquilino
 *
 * Licensed under the GNU Affero General Public License v3.0.
 * See the LICENSE file for more details.
 */
import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Howler } from 'howler';
import { YinPitchTracker } from './yin-pitch-tracker';
import {
    PitchEstimate,
    PitchInputPort,
    PitchInputSession
} from '../core/activity/activity-context';

/**
 * Local pitch detection from the microphone audio stream.
 */
@Injectable({
    providedIn: 'root'
})
export class PitchService implements PitchInputPort {
    private accumNode: AudioWorkletNode | null = null;
    private gainNode: GainNode | null = null;
    private sourceNode: MediaStreamAudioSourceNode | null = null;
    private stream: MediaStream | undefined;
    private primedStream: MediaStream | null = null;
    private audioContext: AudioContext | null = null;
    private connectPromise: Promise<void> | null = null;
    private usingSharedAudioContext = false;
    private activitySessionActive = false;

    readonly pitch$ = new BehaviorSubject<number>(0);
    readonly estimates$ = new BehaviorSubject<PitchEstimate>({
        kind: 'unvoiced',
        reason: 'silence',
        capturedAtMs: 0,
        emittedAtMs: 0
    });

    constructor(private readonly zone: NgZone) { }

    private async ensureAudioContext(): Promise<AudioContext> {
        if (Howler.usingWebAudio && Howler.ctx) {
            this.audioContext = Howler.ctx as AudioContext;
            this.usingSharedAudioContext = true;
        } else if (!this.audioContext || this.audioContext.state === 'closed') {
            this.audioContext = new AudioContext();
            this.usingSharedAudioContext = false;
        }

        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }

        return this.audioContext;
    }

    async primeMicrophoneAccess() {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('Microphone access is not available in this browser.');
        }

        try {
            if (this.stream?.active || this.primedStream?.active) {
                return;
            }

            await this.ensureAudioContext();

            this.primedStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (error) {
            console.warn('Unable to prime microphone access', error);
            throw error;
        }
    }

    async connect() {
        if (this.connectPromise) {
            return this.connectPromise;
        }
        if (this.audioContext && this.stream?.active && this.accumNode) {
            return;
        }

        this.connectPromise = this.initializeConnection();
        try {
            await this.connectPromise;
        } finally {
            this.connectPromise = null;
        }
    }

    private async initializeConnection() {
        const audioContext = await this.ensureAudioContext();

        this.stream = this.primedStream?.active
            ? this.primedStream
            : await navigator.mediaDevices.getUserMedia({ audio: true });
        this.primedStream = null;

        const tracker = new YinPitchTracker(audioContext.sampleRate);

        await audioContext.audioWorklet.addModule('assets/audio-accumulator.js');

        const node = new AudioWorkletNode(audioContext, 'audio-accumulator', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
        });

        this.accumNode = node;
        this.sourceNode = audioContext.createMediaStreamSource(this.stream);
        this.sourceNode.connect(node);

        const gainNode = audioContext.createGain();
        this.gainNode = gainNode;
        gainNode.gain.value = 0;
        node.connect(gainNode);
        gainNode.connect(audioContext.destination);

        this.zone.runOutsideAngular(() => {
            node.port.onmessage = ({ data }: MessageEvent<{ data: Float32Array }>) => {
                if (this.accumNode !== node) { return; }
                const capturedAtMs = performance.now();
                tracker.push(data.data, estimate => {
                    if (this.accumNode !== node) { return; }
                    this.zone.run(() => {
                        this.pitch$.next(estimate.kind === 'voiced' ? estimate.frequencyHz : 0);
                        this.estimates$.next({ ...estimate, capturedAtMs, emittedAtMs: performance.now() });
                    });
                });
            };
        });
    }

    async acquire(signal: AbortSignal): Promise<PitchInputSession> {
        if (signal.aborted) { throw new DOMException('Pitch session cancelled', 'AbortError'); }
        if (this.activitySessionActive) {
            throw new Error('The microphone is already owned by an activity session');
        }

        this.activitySessionActive = true;
        let released = false;
        const release = async () => {
            if (released) {
                return;
            }
            released = true;
            signal.removeEventListener('abort', abortRelease);
            this.disconnect();
            this.activitySessionActive = false;
        };
        const abortRelease = () => {
            void release();
        };

        try {
            await this.primeMicrophoneAccess();
            await this.connect();
            if (signal.aborted) { throw new DOMException('Pitch session cancelled', 'AbortError'); }
            signal.addEventListener('abort', abortRelease, { once: true });
            return { release };
        } catch (error) {
            this.activitySessionActive = false;
            this.disconnect();
            throw error;
        }
    }
    /**
     * Disconnects the audio input and cleans up resources.
     * @returns void
     * @example
     * pitchService.disconnect();
     */
    disconnect() {
        const node = this.accumNode;
        this.accumNode = null;
        if (node) {
            node.port.onmessage = null;
            node.port.close();
            node.disconnect();
        }
        this.sourceNode?.disconnect();
        this.sourceNode = null;
        this.gainNode?.disconnect();
        this.gainNode = null;
        this.stream?.getTracks().forEach(track => track.stop());

        if (this.primedStream) {
            this.primedStream.getTracks().forEach(track => track.stop());
            this.primedStream = null;
        }

        if (this.audioContext && !this.usingSharedAudioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }

        if (this.usingSharedAudioContext) {
            this.audioContext = null;
        }

        this.usingSharedAudioContext = false;
        this.stream = undefined;
        this.pitch$.next(0);
        const nowMs = performance.now();
        this.estimates$.next({
            kind: 'unvoiced',
            reason: 'silence',
            capturedAtMs: nowMs,
            emittedAtMs: nowMs
        });
    }
}
