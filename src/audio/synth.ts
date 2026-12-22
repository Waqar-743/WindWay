export function target(param: AudioParam, value: number, now: number, tau = .055) {
  param.setTargetAtTime(value, now, tau);
}

export function bus(out: AudioNode, level = 0) {
  const g = out.context.createGain();
  g.gain.value = level;
  g.connect(out);
  return g;
}

export function pan(out: AudioNode, position: number) {
  const node = out.context.createStereoPanner();
  node.pan.value = position;
  node.connect(out);
  return node;
}

export function filter(out: AudioNode, type: BiquadFilterType, hz: number, q: number) {
  const f = out.context.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.connect(out);
  return f;
}

export function wave(c: BaseAudioContext, partials: number[]) {
  return c.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials));
}

export function oscillator(out: AudioNode, shape: PeriodicWave | OscillatorType, hz: number) {
  const o = out.context.createOscillator();
  if (typeof shape === 'string') o.type = shape as OscillatorType;
  else o.setPeriodicWave(shape);
  o.frequency.value = hz;
  o.connect(out);
  return o;
}

export class Synth {
  readonly noise: AudioBuffer;
  readonly bell: PeriodicWave;
  readonly horn: PeriodicWave;
  constructor(readonly c: BaseAudioContext, readonly fx: AudioNode) {
    this.bell = wave(c, [0,1,.27,.07,.12,.02,.06]);
    this.horn = wave(c, [0,.78,1,.62,.46,.24,.14,.06,.03]);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i=0; i<data.length; ++i) data[i] = 2*Math.random()-1;
  }

  hiss(out: AudioNode, hz: number, q: number, start = this.c.currentTime, duration?: number) {
    const band = filter(out, 'bandpass', hz, q);
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.connect(band);
    s.start(start, Math.random()*3);
    if (duration) s.stop(start+duration);
    return band;
  }

  envelope(out: AudioNode, t: number, d: number, level: number, attack: number) {
    const g = bus(out);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(level,t+attack);
    g.gain.exponentialRampToValueAtTime(.00001,t+d);
    return g;
  }

  burst(hz: number, end: number, d: number, level: number, t = this.c.currentTime, q = .75, attack = .005, out = this.fx) {
    const b = this.hiss(this.envelope(out,t,d,level,attack),hz,q,t,d);
    b.frequency.setValueAtTime(hz,t);
    b.frequency.exponentialRampToValueAtTime(end,t+d);
  }

  tone(hz: number, end: number, d: number, level: number, t = this.c.currentTime,
    shape: PeriodicWave | OscillatorType = this.bell, attack = .006, out = this.fx) {
    const o = oscillator(this.envelope(out,t,d,level,attack),shape,hz);
    o.frequency.setValueAtTime(hz,t);
    o.frequency.exponentialRampToValueAtTime(end,t+d);
    o.start(t);
    o.stop(t+d);
  }

  flourish(notes: number[], volume = .14, interval = .072, shape = this.bell) {
    const t = this.c.currentTime;
    notes.forEach((n,i) => this.tone(n,n,.56,volume,t+i*interval,shape));
  }
}
