import { useEffect, useMemo, type Ref, type MutableRefObject } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { activeTier } from './renderTier';
import { carById, rivalPath } from './config';
import { entrants } from './grid';
import { vehicleFrame } from './runtime';
import { carbonFibre, lacquer, teamTrim, tyres } from '../vehicle/livery';
import { wingless, wingShape } from '../vehicle/wings';
import { shed } from '../vehicle/Wreckage';
import { PART } from './damage';
import { gridTime, starter } from '../cinema/motion';

export interface CarMotion { speed: number; steer: number; lean: number; bounce: number; brake?: boolean; broken?: number }
const carbon = carbonFibre();

export default function CarVisual({ carId, paint, motion, onReady, rival = false, modelRef }: { modelRef?: Ref<T.Group>; rival?: boolean; carId: string; paint: string; motion?: MutableRefObject<CarMotion>; onReady?: () => void }) {
  const config = carById(carId);
  const path = rival ? rivalPath(config.path) : config.path;
  const {scene} = useGLTF(import.meta.env.BASE_URL + path,false,true);
  const invalidate = useThree(s=>s.invalidate);
  const rich = !rival && activeTier.richMaterials;
  const car = useMemo(()=>{
    const entry = entrants.findIndex(d=>d.color===paint);
    const team = entry<0 ? 0 : entry%4+1; // four trim designs
    const {mesh:trim,emptyCount,foilCount,pulse} = teamTrim(team,paint,entrants[entry]?.number ?? config.number,config.id==='mercedes-w14'?.14:.01,rival);
    pulse.value = rival ? 0 : -1;
    const body = scene.clone();
    const coating = lacquer(paint,team,rich,rival);
    const rubber = tyres(rival);
    const pivots = body.children.filter(c=>c.userData.part==='wheel') as T.Mesh[];
    const wheels = new T.InstancedMesh(pivots[0].geometry,rubber.material,4);
    for(const [i,w] of pivots.entries()){
      body.remove(w); w.updateMatrix(); wheels.setMatrixAt(i,w.matrix);
    }
    for(const m of body.children) if(m instanceof T.Mesh) {
      m.material = m.name==='paint' ? coating : carbon;
      m.castShadow = !rival || activeTier.richMaterials;
    }
    const panels = body.children.filter((c): c is T.Mesh => c instanceof T.Mesh).map(mesh=>({mesh,whole:mesh.geometry}));
    // Sort the wings out while the race loads, not at the moment they break.
    if(motion) for(const {mesh,whole} of panels){ mesh.updateMatrix(); wingless(whole,mesh.matrix,0); }
    body.add(trim);
    const shadow = new T.MeshBasicMaterial({
      map: footprint ??= contactMap(), transparent:true, depthWrite:false, opacity:.85, toneMapped:false,
    });
    return {body,shadow,decel:0,pivots,wheels,coating,rubber,trim,emptyCount,foilCount,panels,broken:0,pulse,entry,spin:0,last:motion?.current.speed ?? 0};
  },[scene,config,paint,rival,rich,motion]);
  useEffect(()=>{invalidate();},[car,invalidate]);
  useEffect(()=>{onReady?.();},[scene,onReady]);
  useEffect(()=>()=> {
    car.coating.dispose(); car.wheels.dispose();
    car.rubber.material.dispose(); car.shadow.dispose();
    car.trim.material.map?.dispose(); car.trim.material.dispose(); car.trim.geometry.dispose();
  },[car]);
  useFrame((_,dt)=>{
    if(!motion || !car.body.parent?.visible || !car.body.parent.parent?.visible) return;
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
    const broken = motion.current.broken ?? 0;
    if(broken!==car.broken){
      const lost = broken & ~car.broken;
      car.broken = broken;
      car.body.updateWorldMatrix(true,false);
      for(const part of Object.values(PART)) if(lost & part) {
        const pieces = car.panels.map(({mesh,whole})=>{
          const piece = new T.Mesh(wingShape(whole,mesh.matrix,part),mesh.material);
          piece.applyMatrix4(mesh.matrix);
          return piece;
        });
        shed(pieces,car.body.matrixWorld,part,speed);
      }
      for(const {mesh,whole} of car.panels) mesh.geometry = wingless(whole,mesh.matrix,broken);
    }
    const from = broken & PART.rear ? car.foilCount : 0;
    car.trim.geometry.setDrawRange(from,!rival && t>=0 && t<13 ? car.emptyCount-from : Infinity);
    car.spin += speed*dt/0.367;
    const blend = 1-Math.exp(-dt*10);
    // Filter before clamping so that high-refresh frames between physics ticks
    // do not halve the estimated braking force.
    const decel = (car.last-speed)/Math.max(dt,.001);
    car.decel = T.MathUtils.clamp(car.decel+(decel-car.decel)*blend,-18,32);
    car.last = speed;
    car.body.rotation.set(car.decel*.00072,0,lean);
    car.body.position.y = bounce;
    const root = car.body.parent.parent;
    const lift = rival ? root.position.y - (root.userData.roadY ?? root.position.y) : 0;
    const contact = rival ? 1-T.MathUtils.smoothstep(lift,.02,.54) : Number(vehicleFrame.grounded);
    car.shadow.opacity += (.85*contact-car.shadow.opacity)*(1-Math.exp(-dt*32));
    car.rubber.blur.value = T.MathUtils.smoothstep(Math.abs(speed),2,15);
    if (!rival) {
      const load = brake && speed>6 && vehicleFrame.grounded ? T.MathUtils.smoothstep(car.decel,11,23) : 0;
      car.rubber.heat.value += (load-car.rubber.heat.value)*(1-Math.exp(-dt*8));
    }
    for(let i=0;i<4;i++){
      const w = car.pivots[i];
      w.rotation.set(w.position.x>0?car.spin:-car.spin,(w.position.x>0?0:Math.PI)+(w.position.z>0?steer*0.35:0),0,'YXZ');
      w.updateMatrix(); car.wheels.setMatrixAt(i,w.matrix);
    }
    car.wheels.instanceMatrix.needsUpdate = true;
  });
  return <group ref={modelRef} dispose={null}><mesh geometry={contact} position-y={0.052} material={car.shadow}/><primitive object={car.body}/><primitive object={car.wheels}/></group>;
}

const contact = new T.PlaneGeometry(3.2,6.8).rotateX(-Math.PI/2);
let footprint: T.CanvasTexture;
function contactMap(){
  const canvas=document.createElement('canvas');
  canvas.width=160; canvas.height=340;
  const ctx=canvas.getContext('2d')!;
  // Canvas coordinates in metres, with the rear wing at the top.
  ctx.translate(80,170); ctx.scale(50,50);
  ctx.filter='blur(9px)';
  ctx.fillStyle='#060913bc';
  ctx.fillRect(-.86,-2.78,1.72,.72);
  ctx.fillRect(-.95,2.22,1.9,.58);
  ctx.beginPath();
  ctx.moveTo(-.36,-2.6); ctx.lineTo(-.8,-1.4); ctx.lineTo(-.8,.64);
  ctx.lineTo(-.2,1.56); ctx.lineTo(-.15,2.68); ctx.lineTo(.15,2.68);
  ctx.lineTo(.2,1.56); ctx.lineTo(.8,.64); ctx.lineTo(.8,-1.4); ctx.lineTo(.36,-2.6);
  ctx.fill();
  ctx.filter='blur(4px)';
  ctx.fillStyle='#03050af0';
  ctx.fillRect(-.56,-1.85,1.12,2.52);
  for(const sign of [-1,1]){
    ctx.fillRect(sign*.83-.19,1.53-.25,.38,.5);
    ctx.fillRect(sign*.80-.23,-2.18-.27,.46,.54);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
