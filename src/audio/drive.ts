import { computeTransmission } from '../game/trackAnalysis';
import { TRACK_CLOSED, TRACK_LENGTH, TRACK_POINTS, TRACK_SEGMENTS, roadHalfWidthAt } from '../game/track';
import { entrants } from '../game/grid';
import type { Telemetry } from '../game/store';
import { Synth, bus, filter, oscillator, pan, target, wave } from './synth';

const clamp = (x: number) => Math.min(1,Math.max(0,x));
export function separation(progress: number, closed: boolean) {
  return closed ? progress-Math.round(progress) : progress;
}

export class Drive {
  // One cycle per two crank revolutions. Unequal bank strengths leave the
  // individual firings audible beneath the combined eight-pulse exhaust.
  private exhaust = wave(this.s.c,[0,.09,.45,.2,1,.11,.27,.13,.82,.09,.14,.06,.48,.04,.14,.04,.46,.02,.07,.01,.23,.02,.05,.01,.16]);
  private inlet = wave(this.s.c,[0,.16,.54,.21,.9,.22,.68,.1,.38,.14,.25,.05,.18]);
  private main = bus(this.s.fx);
  private low = filter(this.main,'lowpass',800,.24);
  private motor = oscillator(this.low,this.exhaust,24);
  private intake = oscillator(bus(this.low,.54),this.inlet,24);
  private air = this.s.hiss(bus(this.low,.51),450,.84);
  private wind = bus(this.s.fx);
  private tread = bus(this.s.fx);
  private surface = this.s.hiss(this.tread,700,.68);
  private slip = bus(this.s.fx);
  private squeal = this.s.hiss(this.slip,900,21);
  private kerb = bus(this.s.fx);
  private ribs = oscillator(this.kerb,this.inlet,15);
  private charge = bus(this.s.fx);
  private coil = oscillator(this.charge,this.s.bell,220);
  private rivals = Array.from({length:entrants.length},() => {
    const side = pan(this.s.fx,0);
    const g = bus(side);
    const o = oscillator(filter(g,'lowpass',1170,.6),this.exhaust,23);
    o.start();
    return { side, g, o, gap: 0 };
  });
  private gear = 0;
  private load = false;
  private shifted = -1;
  private previous = -1;
  private lastYaw = 0;
  private lastCharge = 0;
  private widths = new Float32Array(0);

  constructor(private s: Synth) {
    this.motor.start();
    this.intake.start();
    this.ribs.start();
    this.coil.start();
    this.s.hiss(this.wind,266,.87);
    this.s.hiss(bus(this.wind,.18),2510,.74);
    this.s.hiss(bus(this.slip,.16),2104,3);
    this.s.hiss(bus(this.slip,.35),1040,13);
  }

  reset() {
    this.previous = -1;
    this.gear = this.lastCharge = 0;
    this.load = false;
    this.widths = new Float32Array(TRACK_POINTS.length);
    for (let i=0;i<this.widths.length;i++) this.widths[i]=roadHalfWidthAt(i/TRACK_SEGMENTS);
  }

  stop() {
    const now = this.s.c.currentTime;
    target(this.main.gain,0,now);
    target(this.wind.gain,0,now);
    target(this.tread.gain,0,now);
    target(this.slip.gain,0,now);
    target(this.kerb.gain,0,now);
    target(this.charge.gain,0,now);
    for (const r of this.rivals) target(r.g.gain,0,now);
    this.previous = -1;
  }

  update(t: Telemetry, wet: boolean, speed: number, throttle: boolean, drift: boolean, max: number, boost: boolean) {
    const now = this.s.c.currentTime, v = clamp(Math.abs(speed)/max);
    const tx = computeTransmission(speed,max);
    const gear = tx.gearIndex;
    const rpm = gear>1 ? .44 + .53*tx.rpm : tx.rpm;
    const freq = 13 + 80*rpm + (boost ? 5 : 0) + .62*Math.sin(31*now);
    const up = gear>this.gear && this.gear>0 && now-this.shifted>.22;
    const lift = !throttle && this.load && v>.42;
    if (up || lift) {
      this.shifted = now;
      this.s.burst(530,80,.19,.29);
      this.s.tone(142,55,.18,.11);
      if (lift) this.s.burst(1800,360,.11,.22,now+.092);
    }
    this.gear = gear;
    this.load = throttle;
    target(this.motor.frequency,freq,now,.059);
    target(this.intake.frequency,freq*1.005,now,.076);
    target(this.air.frequency,2.7*freq+125,now);
    target(this.low.frequency,(throttle?760:415)+rpm*(boost?1850:985),now);
    const level = (throttle?.213:.124)+v*.042;
    if (up || (tx.rpm>=.988 && throttle)) {
      target(this.main.gain,level*.28,now,.008);
      target(this.main.gain,level,now+(up?.054:.029),.014);
    } else target(this.main.gain,level,now);
    target(this.wind.gain,v*v*.49,now,.17);

    const frame = Math.round(clamp(t.progress)*TRACK_SEGMENTS)%TRACK_POINTS.length;
    const { point,right } = TRACK_POINTS[frame];
    const x = (t.x-point.x)*right.x+(t.z-point.z)*right.z;
    const edge = Math.abs(x)-this.widths[frame];
    const gravel = edge>.51, snow = t.surface==='packed-snow', ice = t.surface==='black-ice';
    const ground = t.airborne?0:v;
    const dt = t.elapsed-this.previous;
    const fresh = this.previous<0 || dt<=0 || dt>.48;
    const yaw = t.yaw??0;
    const turn = fresh?0:clamp(Math.abs(Math.sin(yaw-this.lastYaw))/dt-.21);
    this.lastYaw = yaw;
    target(this.surface.frequency,gravel?512:snow?1420:wet?3480:810,now);
    target(this.tread.gain,ground*(gravel?.64:snow?.28:wet?.14:.13),now);
    target(this.kerb.gain,Math.abs(edge)<.55 ? .29*ground : 0,now,.022);
    target(this.ribs.frequency,8+v*15,now);
    target(this.slip.gain,ground*(drift?1.24:turn*.69)*(ice?.24:1),now);
    target(this.squeal.frequency,(ice?1370:730)+turn*201+Math.sin(now*24)*49,now);
    if (gravel && ground>.1) this.s.burst(1800+Math.random()*2400,700,.066,.26*ground);
    const charge = t.charge??0;
    target(this.charge.gain,charge>0 ? .05+.055*charge : 0,now,.025);
    target(this.coil.frequency,charge>.88?260:185+charge*680,now,.036);
    if (charge>=.72 && charge<=.88 && this.lastCharge<.72) this.s.flourish([932,1397],.085);
    this.lastCharge = charge;

    for (let i=0;i<this.rivals.length;i++) {
      const car=t.field?.rivals[i], r=this.rivals[i];
      if (!car || car.finish) { target(r.g.gain,0,now); continue; }
      const gap=separation(car.progress-t.progress,TRACK_CLOSED)*TRACK_LENGTH;
      const delta=fresh ? 0 : (gap-r.gap)/dt;
      const relative=Math.abs(delta)>80 ? 0 : delta;
      const radial=relative*gap/Math.hypot(3,gap);
      const lateral=(i%2?2.3:-2.3)-x;
      const range=Math.hypot(lateral,gap);
      r.gap=gap;
      target(r.o.frequency,(27+48*clamp((speed+relative)/max)+i*2.4)*343/(343+radial),now,.09);
      target(r.g.gain,range>67?0:.145/(1+range*.155),now,.08);
      target(r.side.pan,lateral/Math.hypot(range,1.4),now);
    }
    this.previous=t.elapsed;
  }
}
