import type { Cue } from '../game/items';
import type { CinemaCue } from '../cinema/cues';
import { Synth, bus, pan, target } from './synth';

export type EventSound = Cue | 'checkpoint' | 'finish' | 'countdown' | 'jump' | 'boost' |
  'perfect' | 'good' | 'miss' | 'go' | 'click' | 'lap';

export class Effects {
  private crowd = bus(this.s.fx);
  private weather = bus(this.s.fx);
  private breeze = this.s.hiss(this.weather,360,.8);
  private rumble = bus(this.s.fx);
  private until = 0;
  private next = 0;
  private previousBoost = -1;
  private previousJump = -1;

  constructor(private s: Synth) {
    s.hiss(this.rumble,69,1.12);
    // Independent sections, with a dense cluster of shifting vowels behind the applause.
    for (const side of [-.68,.68]) {
      const section=pan(this.crowd,side);
      s.hiss(section,1280,.9);
      s.hiss(bus(section,1.8),490,2);
      const partials=new Float32Array(960);
      for (let i=230;i<950;i++) partials[i]=Math.random()-.5;
      const choir=s.c.createOscillator();
      choir.setPeriodicWave(s.c.createPeriodicWave(new Float32Array(960),partials));
      choir.frequency.value=1+side*.03;
      choir.connect(bus(section,.48));
      choir.start();
    }
  }

  cheer(seconds=2) {
    const t=this.s.c.currentTime;
    this.until=t+seconds;
    this.s.tone(1180,1660,.87,.032,t+.14,'sine',.16);
    this.s.tone(967,710,1.21,.038,t+.3,'triangle',.24);
  }

  world(map: string, active: boolean) {
    const s=this.s, t=s.c.currentTime, gust=1+.22*Math.sin(t*1.85);
    target(this.crowd.gain,(t<this.until?.22:active?map==='circuit'?.085:.038:0)*gust,t,.32);
    const snow=map==='snow', town=map==='town';
    target(this.weather.gain,active?gust*(snow?.34:town?.18:.057):0,t,.4);
    target(this.breeze.frequency,snow?230*gust:town?158:620,t,.3);
    if (!active || t<this.next) return;
    this.next=t+3+Math.random()*4;
    if (map==='circuit') { // Air horns from the grandstands.
      if (Math.random()<.4) for (const f of [311,392]) s.tone(f,f*.985,.7,.02,t,'sawtooth',.03);
    } else if (snow) s.burst(355,650,3,.14,t,3,.88);
    else if (town || (map==='alpine' && Math.random()<.35)) {
      const n=town?329:694;
      for (let i=0;i<2;i++) {
        s.tone(n,n,2.34,.034,t+i*.55);
        s.tone(n*2.63,n*2.63,1.12,.018,t+i*.55);
      }
    } else {
      const jungle=map==='jungle', f=(jungle?980:1840)+Math.random()*600;
      s.tone(f,f*1.61,.29,.025,t,'sine',.055);
      s.tone(f*1.41,f,.32,.022,t+.19,'sine',.04);
      if (jungle) for (let i=0;i<11;i++) s.burst(4300,4420,.135,.095,t+.17*i,25,.046);
    }
  }

  cinema(cue: CinemaCue, slow: boolean) {
    const s=this.s,t=s.c.currentTime;
    target(this.rumble.gain,slow?.54:0,t,.15);
    switch(cue) {
      case 'step':
        s.burst(246,85,.36,.55);
        s.burst(2500,680,.24,.12,t+.043);
        break;
      case 'visor':
        s.burst(7800,1310,.19,.37);
        s.tone(624,190,.11,.16,t+.027);
        s.burst(4100,1300,.084,.42,t+.058);
        break;
      case 'whoosh': s.burst(2740,92,.96,.46,t,.71,.23); break;
      case 'grid': this.cheer(); break;
      case 'seat': // Boots and belts settling into the tub.
        s.burst(330,70,.3,.5); s.tone(96,52,.24,.2);
        s.burst(5200,1700,.07,.3,t+.21); s.burst(3900,1200,.06,.34,t+.33);
        break;
      case 'engine': // Starter whine, then the engine catches and settles.
        s.tone(170,640,.62,.07,t,'sawtooth',.08);
        s.burst(900,130,.5,.5,t+.55); s.burst(210,95,1.5,.42,t+.6,1,.05);
        s.tone(62,148,.42,.24,t+.56,'sawtooth',.03); s.tone(148,74,1.35,.2,t+.95,'sawtooth',.05); s.tone(297,149,1.2,.08,t+.95,'square',.05);
        break;
    }
  }

  event(kind: EventSound) {
    const s=this.s,t=s.c.currentTime;
    switch(kind) {
      case 'click': s.burst(3100,735,.061,.19); s.tone(614,356,.081,.083); break;
      case 'Ball': s.burst(410,1800,.29,.34); s.tone(530,122,.32,.19); break;
      case 'Oil':
        for(let i=0;i<5;i++) s.tone(110+i*32,260+i*65,.19,.124,t+i*.053,'sine');
        break;
      case 'Spikes':
        for(let i=0;i<4;i++) s.burst(6120,1940,.18,.4,t+i*.052,2);
        s.flourish([1360,990,764],.07);
        break;
      case 'Shield': s.flourish([392,587,784,988]); s.burst(340,2850,.71,.18,t,2,.12); break;
      case 'Block': s.burst(3740,417,.23,.42); s.flourish([1175,880,1175]); break;
      case 'Pickup': s.flourish([659,988],.12); break;
      case 'Impact': s.burst(870,90,.42,.58); s.tone(165,48,.39,.27); break;
      case 'Skid': s.burst(1255,412,.63,.67,t,13,.053); break;
      case 'Puncture': s.burst(4780,335,1.08,.42); s.tone(219,67,.21,.27); break;
      case 'crash': s.burst(1250,95,.85,.64); s.burst(5600,620,.4,.32,t+.084); s.tone(124,39,.61,.38); break;
      case 'jump':
        if(t-this.previousJump<1.7) return;
        this.previousJump=t;
        s.burst(312,1890,.92,.35,t,1,.21); break;
      case 'Boost': case 'boost':
        if(t-this.previousBoost<.4) return;
        this.previousBoost=t;
        s.burst(2350,150,1.3,.46,t,.71,.14); s.tone(85,342,.58,.17); break;
      case 'perfect': s.flourish([494,740,988,1480]); break;
      case 'good': s.flourish([392,587]); s.burst(850,205,.62,.29); break;
      case 'miss': s.tone(273,67,.57,.16,t,'triangle'); s.burst(2180,316,.59,.31); break;
      case 'checkpoint': s.flourish([523,784],.084); break;
      case 'lap': s.flourish([523,659,784,1047],.14,.092,s.horn); this.cheer(); break;
      case 'countdown': s.tone(405,405,.27,.146); s.burst(1830,440,.135,.22); break;
      case 'go': s.flourish([810,1215],.18,.034,s.horn); this.cheer(3); break;
      case 'finish': s.flourish([392,494,587,784,988,1175],.23,.138,s.horn); this.cheer(5); break;
    }
  }
}
