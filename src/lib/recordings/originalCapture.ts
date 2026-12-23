import { getOriginalTap, subscribeOriginalTap, type OriginalTap } from "./originalTap";
import { hasSignal } from "./takeMix";
import { waitForRunning } from "./contextReady";

export interface CapturedOriginal {
  blob: Blob;
  mimeType: string;
}

/**
 * Records "the original" — whatever the main player sends to the speakers —
 * while a take is being recorded. It follows the player's tap, so a player
 * that appears or is replaced mid-take keeps being recorded, and it reports
 * nothing when it only ever heard silence (no song played during the take).
 *
 * The input is routed through the same AudioContext (`routeInput`), so both
 * files are made from one clock and start on the same render quantum: the
 * sync between them is then down to the rig's latency alone, the same every
 * take. Wait for `ready()` before starting either recorder.
 */
export class OriginalCapture {
  private readonly ctx: AudioContext;
  private readonly dest: MediaStreamAudioDestinationNode;
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;
  private readonly unsubscribe: () => void;
  private tap: OriginalTap | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private heard = false;
  private sampler: number | null = null;

  constructor() {
    this.ctx = new AudioContext();
    this.dest = this.ctx.createMediaStreamDestination();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.attach(getOriginalTap());
    this.unsubscribe = subscribeOriginalTap((tap) => this.attach(tap));
  }

  private attach(tap: OriginalTap | null): void {
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        /* ignore */
      }
      this.source = null;
    }
    this.tap = tap;
    if (!tap || tap.stream.getAudioTracks().length === 0) return;
    this.source = this.ctx.createMediaStreamSource(tap.stream);
    this.source.connect(this.dest);
    this.source.connect(this.analyser);
  }

  /** The input, re-clocked through this context: record this instead of the raw stream. */
  routeInput(stream: MediaStream): MediaStream {
    const dest = this.ctx.createMediaStreamDestination();
    this.inputSource = this.ctx.createMediaStreamSource(stream);
    this.inputSource.connect(dest);
    return dest.stream;
  }

  /** Resolves true once this context's clock is running; false if it never starts. */
  ready(): Promise<boolean> {
    return waitForRunning(this.ctx);
  }

  /** The current player's output delay, in seconds (0 when there is no player). */
  latencySeconds(): number {
    return this.tap?.latencySeconds() ?? 0;
  }

  /**
   * Start recording; call in the same tick as the input recorder's start.
   * Never throws: if the original cannot be recorded, `stop()` yields null
   * and the take is saved on its own.
   */
  start(mimeType: string): void {
    const options: MediaRecorderOptions = { audioBitsPerSecond: 192000 };
    if (mimeType) options.mimeType = mimeType;
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(this.dest.stream, options);
    } catch (err) {
      console.warn("Could not record the original:", err);
      return;
    }
    this.recorder = recorder;
    this.chunks = [];
    this.heard = false;
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    try {
      recorder.start(250);
    } catch (err) {
      console.warn("Could not record the original:", err);
      this.recorder = null;
      return;
    }
    this.sampler = window.setInterval(() => this.sample(), 200);
  }

  private sample(): void {
    if (this.heard) return;
    this.analyser.getFloatTimeDomainData(this.samples);
    if (hasSignal(this.samples)) this.heard = true;
  }

  /** Stop and hand back the original, or null when nothing was heard. */
  stop(): Promise<CapturedOriginal | null> {
    this.stopSampler();
    const recorder = this.recorder;
    this.recorder = null;
    if (!recorder || recorder.state === "inactive") return Promise.resolve(null);
    // One last look, so a take shorter than the sampling interval still counts.
    this.sample();
    return new Promise((resolve) => {
      recorder.onstop = () => {
        if (!this.heard) return resolve(null);
        const mimeType = recorder.mimeType || "audio/webm";
        resolve({ blob: new Blob(this.chunks, { type: mimeType }), mimeType });
      };
      recorder.onerror = () => resolve(null);
      recorder.stop();
    });
  }

  private stopSampler(): void {
    if (this.sampler !== null) {
      window.clearInterval(this.sampler);
      this.sampler = null;
    }
  }

  /** Let go of everything; safe to call more than once. */
  dispose(): void {
    this.unsubscribe();
    this.stopSampler();
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    this.attach(null);
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {
        /* ignore */
      }
      this.inputSource = null;
    }
    if (this.ctx.state !== "closed") void this.ctx.close().catch(() => {});
  }
}
