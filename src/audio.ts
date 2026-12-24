interface Engine {
  fundamental: OscillatorNode;
  harmonic: OscillatorNode;
  grit: OscillatorNode;
  filter: BiquadFilterNode;
  level: GainNode;
}

interface NoiseLayer {
  filter: BiquadFilterNode;
  level: GainNode;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** All sounds are generated locally, with no external samples or music. */
export class DriveAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: Engine | null = null;
  private road: NoiseLayer | null = null;
  private wind: NoiseLayer | null = null;
  private coastal: NoiseLayer | null = null;
  private muted = false;
  private ambienceTime = 0;
  private birdTime = 11;

  get state(): AudioContextState | 'inactive' {
    return this.context?.state ?? 'inactive';
  }

  async start(): Promise<void> {
    if (this.context) {
      if (this.context.state === 'suspended') await this.context.resume();
      return;
    }
    // Construct and activate inside the user-initiated start action.
    const context = new AudioContext();
    this.context = context;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -19;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.22;
    compressor.connect(context.destination);
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.master.connect(compressor);

    const motorLevel = context.createGain();
    motorLevel.gain.value = 0.10;
    motorLevel.connect(this.master);
    const motorFilter = context.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 220;
    motorFilter.Q.value = 0.65;
    motorFilter.connect(motorLevel);
    const fundamental = this.oscillator('triangle', 31, 0.64, motorFilter);
    const harmonic = this.oscillator('sine', 62, 0.28, motorFilter);
    const grit = this.oscillator('sawtooth', 124, 0.06, motorFilter);
    this.engine = { fundamental, harmonic, grit, filter: motorFilter, level: motorLevel };
    const motorPulse = context.createOscillator();
    motorPulse.frequency.value = 13;
    const pulseDepth = context.createGain();
    pulseDepth.gain.value = 0.011;
    motorPulse.connect(pulseDepth);
    pulseDepth.connect(motorLevel.gain);
    motorPulse.start();

    // One small, shared seeded noise sample supplies the road, wind and ocean
    // branches. Each branch has its own spectral shape and smooth gain envelope.
    const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = noise.getChannelData(0);
    let seed = 24791;
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      previous = previous * 0.72 + white * 0.28;
      samples[i] = white * 0.34 + previous * 0.66;
    }
    this.road = this.noiseLayer(noise, 'bandpass', 430, 0.57, 0.006, 0.18);
    this.wind = this.noiseLayer(noise, 'bandpass', 960, 0.46, 0.001, 1.2);
    this.coastal = this.noiseLayer(noise, 'lowpass', 320, 0.47, 0.056, 2.15);
    await context.resume();
  }

  private oscillator(type: OscillatorType, frequency: number, level: number, output: AudioNode): OscillatorNode {
    const context = this.context!;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = level;
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start();
    return oscillator;
  }

  private noiseLayer(buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number,
    initialGain: number, offset: number): NoiseLayer {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const level = context.createGain();
    level.gain.value = initialGain;
    source.connect(filter);
    filter.connect(level);
    level.connect(this.master!);
    source.start(0, offset);
    return { filter, level };
  }

  update(speed: number, throttle: number, braking: boolean, dt: number, lateralAcceleration = 0, coastalExposure = 1): void {
    if (!this.context || !this.engine || !this.wind || !this.road || !this.coastal) return;
    const now = this.context.currentTime;
    const magnitude = Math.abs(speed);
    const velocity = clamp(magnitude / 29.2, 0, 1);
    const load = clamp(throttle, 0, 1);
    const tyreLoad = clamp(Math.abs(lateralAcceleration) / 7.4, 0, 1);
    const engineFrequency = 30 + magnitude * 1.9 + 9 * load;
    // Time constants prevent abrupt pitch or volume steps while braking or accelerating.
    this.engine.fundamental.frequency.setTargetAtTime(engineFrequency, now, 0.09);
    this.engine.harmonic.frequency.setTargetAtTime(engineFrequency * 2.002, now, 0.09);
    this.engine.grit.frequency.setTargetAtTime(engineFrequency * 3.01, now, 0.09);
    this.engine.filter.frequency.setTargetAtTime(180 + 290 * load + 240 * velocity, now, 0.2);
    this.engine.level.gain.setTargetAtTime(0.070 + 0.10 * load + 0.027 * velocity, now, 0.16);
    this.road.filter.frequency.setTargetAtTime(280 + velocity * 720 + tyreLoad * 145, now, 0.2);
    this.road.level.gain.setTargetAtTime(velocity * (0.16 + tyreLoad * 0.05 + (braking ? 0.045 : 0)), now, 0.18);
    this.wind.filter.frequency.setTargetAtTime(650 + 720 * velocity, now, 0.24);
    this.wind.level.gain.setTargetAtTime(0.22 * velocity ** 1.8, now, 0.25);
    this.ambienceTime += dt;
    const swell = 0.6 + 0.24 * Math.sin(this.ambienceTime * 0.49) + 0.16 * Math.sin(this.ambienceTime * 0.26);
    this.coastal.level.gain.setTargetAtTime((0.065 - velocity * 0.048) * swell * clamp(coastalExposure, 0, 1), now, 0.55);
    this.birdTime -= dt;
    if (this.birdTime <= 0 && magnitude < 8 && !this.muted) {
      this.bird();
      this.birdTime = 13 + 9 * (0.5 + 0.5 * Math.sin(this.ambienceTime * 5));
    }
  }

  private bird(): void {
    const context = this.context!;
    const start = context.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const time = start + i * 0.16;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(2420 - i * 110, time);
      oscillator.frequency.exponentialRampToValueAtTime(3150 - i * 220, time + 0.055);
      oscillator.frequency.exponentialRampToValueAtTime(1950 - i * 90, time + 0.12);
      envelope.gain.setValueAtTime(0.0001, time);
      envelope.gain.exponentialRampToValueAtTime(0.012, time + 0.025);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
      oscillator.connect(envelope);
      envelope.connect(this.master!);
      oscillator.start(time);
      oscillator.stop(time + 0.14);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.context && this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.context.currentTime, 0.055);
  }

  dispose(): void {
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null;
    this.master = null;
    this.engine = null;
    this.road = null;
    this.wind = null;
    this.coastal = null;
  }
}
