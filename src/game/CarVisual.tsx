import { useEffect, useMemo, type MutableRefObject } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { activeTier } from './renderTier';
import { carById, rivalPath } from './config';
import { entrants } from './grid';
import { lacquer, teamTrim, tyres } from '../vehicle/livery';
import { gridTime, starter } from '../cinema/motion';

export interface CarMotion { speed: number; steer: number; lean: number; bounce: number; brake?: boolean }
const carbon = new T.MeshStandardMaterial({color:0x242939,roughness:0.44,metalness:0.38});
const sharedTyres = tyres();
sharedTyres.blur.value = 0.6;

export default function CarVisual({ carId, paint, motion, onReady, rival = false }: { rival?: boolean; carId: string; paint: string; motion?: MutableRefObject<CarMotion>; onReady?: () => void }) {
  const config = carById(carId);
  const path = rival ? rivalPath(config.path) : config.path;
  const {scene} = useGLTF(import.meta.env.BASE_URL + path,false,true);
  const invalidate = useThree(s=>s.invalidate);
  const car = useMemo(()=>{
    const entry = entrants.findIndex(d=>d.color===paint);
    const team = entry<0 ? 0 : entry%4+1; // four trim designs
    const {mesh:trim,emptyCount,pulse} = teamTrim(team,paint,entrants[entry]?.number ?? config.number,config.id==='mercedes-w14'?.14:.01);
    pulse.value = rival ? 0 : -1;
    const body = scene.clone();
    const coating = lacquer(paint,team,!rival && activeTier.richMaterials);
    const rubber = rival ? sharedTyres : tyres();
    const pivots = body.children.filter(c=>c.userData.part==='wheel') as T.Mesh[];
    const wheels = new T.InstancedMesh(pivots[0].geometry,rubber.material,4);
    for(const [i,w] of pivots.entries()){
      body.remove(w); w.updateMatrix(); wheels.setMatrixAt(i,w.matrix);
    }
    for(const m of body.children) if(m instanceof T.Mesh) {
      m.material = m.name==='paint' ? coating : carbon;
      m.castShadow = !rival && activeTier.richMaterials;
    }
    body.add(trim);
    return {body,pivots,wheels,coating,rubber,trim,emptyCount,pulse,entry,spin:0,pitch:0,last:0};
  },[scene,config,paint,rival]);
  useEffect(()=>{invalidate();onReady?.();},[car,invalidate,onReady]);
  useEffect(()=>()=> {
    car.coating.dispose(); car.wheels.dispose();
    if(!rival) car.rubber.material.dispose();
    car.trim.material.map?.dispose(); car.trim.material.dispose(); car.trim.geometry.dispose();
  },[car,rival]);
  useFrame((_,dt)=>{
    if(!motion || !car.body.parent?.parent?.visible) return;
    const {speed,brake} = motion.current;
    let {steer,lean,bounce} = motion.current;
    const t = gridTime;
    if(t>=0){
      const phase = rival ? car.entry*.81 : 0;
      const ignition = rival ? 0 : starter(t);
      const idle = (rival || t<5.55 || t>11.16) ? Math.min(1,(13.5-t)*3) : 0;
      steer = t<5.55 ? Math.sin((t-3)*3.18+phase) : Math.sin((t-11.1)*4.2)*.74;
      steer *= idle;
      lean = idle*.004*Math.sin(t*26+phase) + ignition*.033;
      bounce = idle*.005*Math.sin(t*41+phase) + ignition*.029;
      car.pulse.value = .16+1.5*Math.max(0,Math.cos(8*t+phase))**4;
    } else car.pulse.value = rival ? 0 : -1;
    if(!rival)car.trim.geometry.setDrawRange(0,t>=0 && t<13 ? car.emptyCount : Infinity);
    car.spin += speed*dt/0.367;
    const blend = 1-Math.exp(-dt*10);
    car.pitch += (T.MathUtils.clamp((car.last-speed)*0.00085/Math.max(dt,0.01),-0.014,0.022)-car.pitch)*blend;
    car.last = speed;
    car.body.rotation.set(car.pitch,0,lean);
    car.body.position.y = bounce;
    if(!rival){
      car.rubber.blur.value = Math.min(1,Math.abs(speed)/17);
      car.rubber.heat.value += ((brake?1:0)-car.rubber.heat.value)*blend*0.45;
      if(t>=0)car.rubber.heat.value = t<5.55 ? .3+.19*Math.sin(t*4) : 0;
    } else {
      car.rubber.heat.value = t>=0 ? .18+.12*Math.sin(t*4) : 0;
    }
    for(let i=0;i<4;i++){
      const w = car.pivots[i];
      w.rotation.set(w.position.x>0?car.spin:-car.spin,(w.position.x>0?0:Math.PI)+(w.position.z>0?steer*0.35:0),0,'YXZ');
      w.updateMatrix(); car.wheels.setMatrixAt(i,w.matrix);
    }
    car.wheels.instanceMatrix.needsUpdate = true;
  });
  return <group dispose={null}><mesh geometry={contact} position-y={0.052} material={shadow ??= contactMaterial()}/><primitive object={car.body}/><primitive object={car.wheels}/></group>;
}

const contact = new T.PlaneGeometry(2.52,6.2).rotateX(-Math.PI/2);
function contactMaterial(){
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256;
  const c=canvas.getContext('2d')!; c.filter='blur(7px)';c.fillStyle='#0d1123';
  c.fillRect(24,20,80,216);
  for(const x of [10,92]) for(const y of [42,194]) c.fillRect(x,y,26,40);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,opacity:0.76,transparent:true,depthWrite:false});
}
let shadow:T.MeshBasicMaterial;

