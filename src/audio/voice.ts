import lines from './lines.json';
import { bus, target } from './synth';

type Call = keyof typeof lines;
let caption = '';
const listeners = new Set<() => void>();
export const getCaption = () => caption;
export function subscribeCaption(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(line: string) {
  if (caption === line) return;
  caption = line;
  listeners.forEach(fn => fn());
}

export class Announcer {
  private clip?: AudioBuffer;
  private current?: AudioBufferSourceNode;
  private end = 0;
  private ready = 0;
  private priority = 0;
  private variants: Partial<Record<Call,number>> = {};
  private pending?: Call;
  private expires = 0;
  private rank = 0;
  private channel = bus(this.out,1);

  constructor(private out: AudioNode) {}

  async load(data: ArrayBuffer) {
    this.clip = await this.out.context.decodeAudioData(data);
  }

  clear() {
    this.current?.stop();
    this.current = this.pending = undefined;
    this.end = this.ready = this.rank = this.priority = 0;
    publish('');
  }

  say(line: Call, priority = 1) {
    const now = this.out.context.currentTime;
    if (now < this.ready && priority<3 && priority<=this.priority) return;
    if (this.pending && priority<this.rank && now<this.expires) return;
    this.pending = line;
    this.rank = priority;
    this.expires = now+(priority===5?.34:priority>=3?2.4:.7);
    this.tick();
  }

  tick() {
    const now = this.out.context.currentTime;
    if (now>=this.end) publish('');
    if (now>this.expires) this.pending=undefined;
    if (!this.pending || !this.clip) return now<this.end;
    if (now<this.end && this.rank<5) return true;
    let start = now;
    if (now<this.end) {
      start+=.014;
      target(this.channel.gain,0,now,.002);
      this.current?.stop(start);
      this.channel=bus(this.out,1);
    }
    const key=this.pending, takes=lines[key];
    const i=this.variants[key]??Math.floor(Math.random()*takes.length);
    this.variants[key]=(i+1)%takes.length;
    const [text,offset,duration]=takes[i] as [string,number,number];
    const source=this.out.context.createBufferSource();
    source.buffer=this.clip;
    source.connect(this.channel);
    source.start(start,offset,duration);
    this.current=source;
    this.pending=undefined;
    this.priority=this.rank;
    this.end=start+duration;
    this.ready=this.end+(this.priority===5?.25:3.5);
    publish(text);
    return true;
  }
}
