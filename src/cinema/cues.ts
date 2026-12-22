export type CinemaCue = 'step' | 'visor' | 'whoosh' | 'grid' | 'seat' | 'engine' | 'end';
type Listener = (cue:CinemaCue, slowMotion:boolean)=>void;
const listeners=new Set<Listener>();
export function onCinemaCue(listener:Listener){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export function cue(name:CinemaCue,slow=false){
  for(const listener of listeners){
    try { listener(name,slow); } catch (error) { console.warn(error); }
  }
}
