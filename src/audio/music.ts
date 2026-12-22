import { bus, pan, wave, Synth } from './synth';

// Eight eighths per bar. D minor with a borrowed major IV, then a dominant turnaround.
// Positive frets are picked, zero rests. The second eight answer the first an octave up.
const promenade = [
  [38,41,45,48,53,57,60], [43,47,50,53,59,62,65],
  [36,40,43,47,52,55,59], [41,45,48,52,57,60,64],
  [34,38,41,45,50,53,57], [40,43,46,50,55,58,62],
  [33,37,40,43,49,52,55], [33,40,43,46,52,55,61],
];
const circuit = [promenade[0],promenade[0],promenade[4],promenade[6],
  promenade[0],promenade[1],promenade[4],promenade[7]];
const coast = [
  [69,0,72,74,0,69,0,65], [67,0,0,71,74,0,77,0],
  [76,0,74,0,71,67,0,64], [65,0,0,69,0,72,0,0],
  [74,0,72,69,0,65,62,0], [64,0,67,70,0,74,0,70],
  [69,0,0,64,0,61,0,64], [67,0,70,0,69,0,0,0],
];
const sprint = [
  [62,69,0,69,72,69,65,0], [62,0,65,69,0,72,74,0],
  [77,0,74,0,70,0,65,62], [64,0,61,64,69,0,0,0],
  [74,0,69,65,62,65,69,0], [71,0,74,77,0,74,71,67],
  [65,0,62,65,70,0,74,0], [73,0,70,0,69,64,61,0],
];
const hz = (note: number) => 440*2**((note-69)/12);

export class Score {
  private next = 0;
  private step = 0;
  private racing = false;
  private guitar = wave(this.s.c,[0,1,.45,.15,.33,.08,.12,.035,.085,.02,.05]);
  private bass = wave(this.s.c,[0,1,.54,.31,.11,.05,.03]);
  private strings = pan(this.out,-.31);
  readonly brass = bus(pan(this.out,.31));

  constructor(private s: Synth, private out: AudioNode) {
    // Short slapback and a second, darker reflection on the opposite side.
    const echo = s.c.createDelay();
    echo.delayTime.value = .138;
    this.strings.connect(echo);
    echo.connect(bus(pan(out,.55),.23));
    const tail = s.c.createDelay();
    tail.delayTime.value = .164;
    echo.connect(tail).connect(bus(out,.105));
  }

  tick(racing: boolean) {
    const t = this.s.c.currentTime;
    if (this.racing !== racing || this.next < t-.1) {
      this.racing = racing;
      this.next = t;
      this.step = 0;
    }
    const period = 30/(racing ? 152 : 108);
    while (this.next < t+.16) {
      this.play(this.next + (!racing && this.step%2 ? .038 : 0));
      this.next += period;
      this.step = (this.step+1)%128;
    }
  }

  private play(t: number) {
    const s = this.s, race = this.racing, beat = this.step%8, bar = (this.step>>3)%8;
    const chord = (race ? circuit : promenade)[bar];
    const answer = this.step>=64;
    if (!(beat%2)) {
      const note = chord[beat===0 ? 0 : beat===4 ? 2 : beat===2 ? 1 : 3];
      s.tone(hz(note)*1.022,hz(note),race?.64:.87,.39,t,this.bass,.009,this.out);
      s.burst(800,200,.095,.13,t,.8,.002,this.out);
    }
    if (beat===0 || beat===4 || (race && beat===3))
      s.tone(145,38,.36,.49,t,'sine',.003,this.out);
    if (beat===2 || beat===6) {
      s.burst(2600,840,.42,.29,t,.67,.012,this.out);
      s.tone(195,143,.21,.14,t,'triangle',.003,this.out);
    }
    s.burst(7800,4900,beat===7?.36:.15,beat%2?.115:.066,t,1,.006,this.out);
    if (beat===3 || beat===7 || (!race && beat===1)) {
      for (let i=4;i<7;i++) {
        const f=hz(chord[i]);
        s.tone(f,f,.36,.102,t+i*.004,this.guitar,.004,this.strings);
        if (answer || beat===7) s.tone(f*.983,f*1.003,.46,.17,t,this.s.horn,.048,this.brass);
      }
    }
    const line = (race ? sprint : coast)[bar];
    const melody = line[beat];
    if (melody && (!answer || bar%2===0 || beat<4)) {
      const f = hz(melody - (answer && bar%2 ? 12 : 0));
      s.tone(f*1.009,f*.994,line[beat+1]?.48:.94,.235,t,this.guitar,.004,this.strings);
      s.tone(f*2,f*1.98,.135,.058,t,'triangle',.003,this.strings);
    }
  }
}
