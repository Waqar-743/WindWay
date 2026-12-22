import { useGame } from '../game/store';
import { PLAYER } from '../game/grid';
import { onCinemaCue } from '../cinema/cues';
import { Drive } from './drive';
import { Effects, type EventSound } from './effects';
import { Score } from './music';
import { Synth, bus, target } from './synth';
import { Announcer } from './voice';
import voiceUrl from './voice.mp3?url';

export { getCaption, subscribeCaption } from './voice';

type State = ReturnType<typeof useGame.getState>;
const LIVE = ['intro', 'countdown', 'running', 'recovering'];

/** The announcer only speaks at the start, on the final lap and for a podium. */
export function finishCall(times: { name: string; time: number }[]) {
  const place = times.findIndex(row => row.name === PLAYER);
  return place === 0 ? 'win' : place > 0 && place < 3 ? 'podium' : null;
}

class WindwayAudio {
  context: AudioContext | null = null;
  private rig: { fx: GainNode; music: GainNode; voice: GainNode; duck: GainNode; drive: Drive; effects: Effects; score: Score; announcer: Announcer } | null = null;
  private timer = 0;
  private cleanup: (() => void)[] = [];

  async unlock() {
    if (!this.context) {
      try { this.build(); } catch (error) { console.warn('Sound is unavailable:', error); this.context = null; this.rig = null; return; }
    }
    // Browsers may defer audio until the next gesture.
    try { await this.context?.resume(); } catch { /* Tried again on the next press. */ }
  }

  private build() {
    const context = this.context = new AudioContext({ latencyHint: 'interactive' });
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -5; limiter.knee.value = 2; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    limiter.connect(context.destination);
    const glue = context.createDynamicsCompressor();
    glue.threshold.value = -20; glue.ratio.value = 3; glue.attack.value = 0.012; glue.release.value = 0.24;
    glue.connect(limiter);
    const fx = bus(glue), duck = bus(glue, 1), music = bus(duck), voice = bus(limiter);
    const synth = new Synth(context, fx), announcer = new Announcer(voice);
    this.rig = { fx, music, voice, duck, announcer, drive: new Drive(synth), effects: new Effects(synth), score: new Score(synth, music) };
    this.rig.drive.reset();
    void fetch(voiceUrl).then(response => response.arrayBuffer()).then(data => announcer.load(data)).catch(() => { /* The race runs without an announcer. */ });

    const press = (event: Event) => { if ((event.target as Element | null)?.closest?.('button, select')) this.chime('click'); };
    const visibility = () => { void (document.hidden ? context.suspend() : context.resume()); };
    window.addEventListener('click', press, true); document.addEventListener('visibilitychange', visibility);
    this.cleanup = [
      () => window.removeEventListener('click', press, true),
      () => document.removeEventListener('visibilitychange', visibility),
      useGame.subscribe((state, before) => this.watch(state, before)),
      onCinemaCue((cue, slow) => { if (this.audible()) this.rig?.effects.cinema(cue, slow); }),
    ];
    this.timer = window.setInterval(() => this.tick(), 50);
    this.tick();
  }

  private audible() { return this.context?.state === 'running'; }

  /** Levels, ducking, music clock and the announcer queue. */
  private tick() {
    const { context, rig } = this;
    if (!context || !rig || !this.audible()) return;
    const { settings, status, selectedMap } = useGame.getState(), now = context.currentTime;
    target(rig.fx.gain, settings.sound * 1.15, now, 0.06);
    target(rig.voice.gain, settings.voice * 1.5, now, 0.06);
    const speaking = rig.announcer.tick();
    target(rig.duck.gain, speaking && settings.voice > 0 ? 0.42 : 1, now, speaking ? 0.05 : 0.3);
    const quiet = status === 'paused' ? 0.35 : status === 'intro' ? 0.6 : 1;
    target(rig.music.gain, settings.music * 1.1 * quiet, now, 0.12);
    if (settings.music > 0) rig.score.tick(['countdown', 'running', 'recovering'].includes(status));
    rig.effects.world(selectedMap, LIVE.includes(status));
  }

  private watch(state: State, before: State) {
    const rig = this.rig; if (!rig || !this.audible()) return;
    if (state.status !== before.status) {
      if (state.status === 'loading') { rig.announcer.clear(); rig.drive.reset(); }
      if (state.status === 'running' && before.status === 'countdown') { this.chime('go'); rig.announcer.say('go', 5); }
      if (before.status === 'intro') rig.effects.cinema('end', false);
      if (state.status === 'finished' && state.result?.standings) {
        const call = finishCall(state.result.standings);
        if (call) rig.announcer.say(call, 4);
      }
      if (state.status === 'idle') rig.announcer.clear();
    }
    const live = state.telemetry, last = before.telemetry;
    if (live === last || state.status !== 'running') return;
    if (live.launch && live.launch !== last.launch) this.chime(live.launch);
    if (live.lap > last.lap) { this.chime('lap'); rig.announcer.say('final', 3); }
  }

  update(speed: number, throttle: boolean, drifting: boolean, running: boolean, topSpeed = 50, boosting = false) {
    const rig = this.rig; if (!rig || !this.audible()) return;
    if (!running) { rig.drive.stop(); return; }
    const { telemetry, selectedMap } = useGame.getState();
    rig.drive.update(telemetry, selectedMap === 'jungle', speed, throttle, drifting, topSpeed, boosting);
  }

  chime(kind: EventSound) {
    const rig = this.rig; if (!rig || !this.audible()) return;
    if (kind === 'countdown') {
      const count = (['one', 'two', 'three'] as const)[useGame.getState().countdown - 1];
      if (count) rig.announcer.say(count, 5);
    }
    rig.effects.event(kind);
  }

  stop() { this.rig?.drive.stop(); }

  close() {
    window.clearInterval(this.timer);
    this.cleanup.forEach(run => run()); this.cleanup = [];
    this.rig?.announcer.clear(); this.rig = null;
    void this.context?.close().catch(() => {}); this.context = null;
  }
}

export const gameAudio = new WindwayAudio();
