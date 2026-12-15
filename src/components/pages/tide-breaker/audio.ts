type Sound = 'shot' | 'hit' | 'kill' | 'hurt' | 'dash' | 'burst' | 'pickup' | 'warning' | 'stage' | 'over' | 'clear';

function createSynth() {
  const ctx = new AudioContext();
  const volume = ctx.createGain();
  volume.connect(ctx.destination);
  let bus = ctx.createGain();
  bus.connect(volume);

  // ハイハット、風切り音、爆発に使い回すホワイトノイズ。
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function envelope(time: number, length: number, level: number, attack: number) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    gain.connect(bus);
    return gain;
  }

  function tone(time: number, wave: OscillatorType, hz: number, length: number, level: number, endHz = hz, attack = 0.004) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + length);
    osc.connect(envelope(time, length, level, attack));
    osc.start(time);
    osc.stop(time + length);
  }

  function noise(time: number, hz: number, endHz: number, length: number, level: number, attack = 0.003) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz, time);
    filter.frequency.exponentialRampToValueAtTime(endHz, time + length);
    source.connect(filter).connect(envelope(time, length, level, attack));
    source.start(time);
    source.stop(time + length);
  }

  function reset() {
    // 予約済みの音は古いバスで減衰させる。すべての音源は生成時に停止も予約済み。
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
    bus = ctx.createGain();
    bus.connect(volume);
  }

  return { ctx, volume, tone, noise, reset };
}

type Synth = ReturnType<typeof createSynth>;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// ベースと上声4音。前半の問いに後半は Am → B7 で応える。
const chords = [
  [40, 55, 59, 62, 64], [36, 55, 59, 62, 64], [43, 55, 59, 62, 69], [38, 54, 57, 62, 64],
  [40, 55, 59, 62, 64], [36, 55, 59, 62, 64], [33, 55, 57, 60, 64], [35, 54, 57, 59, 63],
];
const melody = [
  [71, 74, 76, 0, 79, 76, 0, 74], [76, 0, 0, 71, 0, 67, 0, 0],
  [71, 74, 79, 0, 81, 79, 0, 74], [76, 0, 74, 0, 69, 0, 0, 0],
  [71, 74, 76, 0, 83, 79, 0, 76], [79, 0, 0, 76, 0, 74, 0, 71],
  [72, 0, 76, 0, 81, 79, 0, 76], [75, 0, 0, 71, 0, 66, 69, 71],
];

function sequence({ tone, noise }: Synth, t: number, step: number, stage: number) {
  const bar = Math.floor(step / 16) % 8;
  const beat = step % 16;
  const key = stage === 4 ? -2 : stage === 3 ? 2 : 0;
  const chord = chords[bar];
  if (beat % 4 === 0) tone(t, 'sine', 155, 0.26, 0.23, 30);
  if (beat % 8 === 4) noise(t, 3200, 800, 0.25, 0.15);
  if (beat % 4 === 2 || (stage >= 2 && beat % 4 === 3)) noise(t, 9200, 5600, 0.09, 0.045);
  if (beat % 4 === 2 || (stage >= 3 && beat % 4 === 1)) {
    tone(t, 'triangle', hz(chord[0] + key + (beat === 14 ? 12 : 0)), 0.33, 0.155);
  }
  if (beat === 0) {
    for (const n of chord.slice(1)) tone(t, 'sawtooth', hz(n + key), 2.3, 0.012, hz(n + key) * 1.008, 0.22);
  }
  if (beat % 2 === 0 || stage === 4) {
    const n = chord[[1, 2, 3, 4, 2, 3, 4, 3][beat % 8]] + key;
    tone(t, 'triangle', hz(n), 0.36, 0.047);
  }
  const lead = beat % 2 === 0 && melody[bar][beat / 2];
  if (lead && (stage === 4 || step % 256 < 128)) {
    tone(t, 'triangle', hz(lead + key), 0.85, 0.066, hz(lead + key), 0.02);
    tone(t + 0.31, 'sine', hz(lead + key), 0.55, 0.021);
  }
}

export class FlightAudio {
  private synth?: Synth;
  private muted = false;
  private playing = false;
  private step = 0;
  private next = 0;
  private nextSound: Partial<Record<Sound, number>> = {};

  start() {
    try {
      this.synth ??= createSynth();
    } catch {
      return; // Web Audio の利用が制限されていてもプレイは継続する。
    }
    this.synth.reset();
    this.synth.volume.gain.value = this.muted ? 0 : 1;
    this.step = 0;
    this.nextSound = {};
    this.next = this.synth.ctx.currentTime;
    this.playing = true;
    this.pause(false);
  }

  pause(paused: boolean) {
    const ctx = this.synth?.ctx;
    if (ctx) void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
  }

  mute(muted: boolean) {
    this.muted = muted;
    if (this.synth) this.synth.volume.gain.setTargetAtTime(muted ? 0 : 1, this.synth.ctx.currentTime, 0.008);
  }

  update(stage: number) {
    if (!this.synth || !this.playing) return;
    // 16分音符をオーディオ時計で先読みし、描画の揺らぎを吸収する。
    const now = this.synth.ctx.currentTime;
    const interval = 15 / (128 + 6 * stage);
    if (this.next < now) this.next = now;
    while (this.next < now + 0.25) {
      if (!this.muted) sequence(this.synth, this.next, this.step, stage);
      this.step++;
      this.next += interval;
    }
  }

  play(sound: Sound) {
    if (!this.synth || !this.playing) return;
    const { ctx, reset, tone, noise } = this.synth;
    const t = ctx.currentTime;
    if (sound === 'over' || sound === 'clear') {
      this.playing = false;
      reset();
    }
    // 一斉撃破時も同種の音が重なって割れないようにする。
    if (this.muted || t < (this.nextSound[sound] ?? 0)) return;
    this.nextSound[sound] = t + (sound === 'warning' ? 0.4 : 0.06);
    switch (sound) {
      case 'shot':
        tone(t, 'triangle', 890, 0.15, 0.055, 115);
        break;
      case 'hit':
        noise(t, 4800, 950, 0.1, 0.13);
        tone(t, 'sine', 1350, 0.08, 0.045, 500);
        break;
      case 'kill':
        tone(t, 'triangle', 190, 0.47, 0.18, 26);
        noise(t, 2700, 120, 0.64, 0.22);
        break;
      case 'hurt':
        tone(t, 'sawtooth', 155, 0.45, 0.13, 32);
        noise(t, 1250, 250, 0.57, 0.22);
        break;
      case 'dash':
        noise(t, 450, 5600, 0.48, 0.22, 0.105);
        tone(t, 'sine', 110, 0.42, 0.11, 850);
        break;
      case 'burst':
        tone(t, 'triangle', 250, 0.32, 0.14, 2000, 0.14);
        tone(t + 0.14, 'sine', 200, 1.2, 0.29, 25);
        noise(t + 0.14, 5200, 160, 0.95, 0.31);
        break;
      case 'warning':
        for (const delay of [0, 0.2]) tone(t + delay, 'square', 440, 0.2, 0.05, 620);
        break;
      default: {
        const notes = {
          pickup: [83, 88], stage: [64, 71, 74, 76],
          over: [64, 59, 55, 54, 52], clear: [62, 66, 69, 74, 76, 78, 81, 86],
        }[sound];
        notes.forEach((n, i) => {
          const at = t + i * (sound === 'over' ? 0.22 : 0.095);
          tone(at, 'triangle', hz(n), 0.83, 0.125);
          if (!this.playing) tone(at, 'sine', hz(n - 12), 1.7, 0.1);
        });
      }
    }
  }

  dispose() {
    void this.synth?.ctx.close().catch(() => {});
    this.synth = undefined;
  }
}
