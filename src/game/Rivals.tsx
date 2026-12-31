import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { activeTier } from './renderTier';
import { useGame } from './store';
import type { Race } from './race';
import CarVisual from './CarVisual';
import { GAME_CARS } from './config';
import { placeOnRoad } from '../vehicle/road';

function nameplate(name:string,color:string) {
  const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=80;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#fff7df';ctx.beginPath();ctx.roundRect(0,0,256,80,18);ctx.fill();
  ctx.fillStyle='#123351';ctx.beginPath();ctx.roundRect(4,4,248,72,14);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(32,40,15,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff7df';ctx.font='900 53px Arial';ctx.textAlign='center';ctx.fillText(name,144,59);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return map;
}

// A distant car covers only a few pixels across. Batch the field into one
// draw, with dark tyres, a tapered nose, side pods, helmet and both wings.
function distantCars(race: Race) {
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, shade = 1) {
    const colors = new Float32Array(g.attributes.position.count * 3).fill(shade);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const box = (w:number,h:number,d:number) => new T.BoxGeometry(w,h,d);
  add(box(1.64,.42,2.25).translate(0,.38,-.49));
  add(box(.66,.35,2.6).rotateX(.09).translate(0,.45,1.12));
  add(box(.46,.58,1.81).rotateX(-.18).translate(0,.67,-.96));
  add(new T.SphereGeometry(.19,8,5).translate(0,.86,0),.16);
  add(box(1.95,.13,.55).translate(0,.14,2.39),.1);
  add(box(1.16,.15,.62).translate(0,.23,-2.29),.08);
  add(box(1.15,.26,.42).translate(0,.86,-2.66));
  for(const side of [-1,1]){
    add(box(.06,.69,.57).translate(.55*side,.62,-2.6),.08);
    for(const z of [-2.17,1.54])add(new T.CylinderGeometry(.37,.37,.37,10).rotateZ(Math.PI/2).translate(.82*side,.37,z),.025);
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const mesh=new T.InstancedMesh(mergeGeometries(parts),mat,race.rivals.length);
  mesh.frustumCulled=false;
  const colors=race.rivals.map(d=>new T.Color(d.color));
  mesh.setColorAt(0,colors[0]);
  mesh.count=0;
  return {mesh,colors,dispose(){mesh.dispose();mesh.geometry.dispose();mat.dispose();}};
}

type Batch = ReturnType<typeof distantCars>;
function Rival({race,index,labels,batch}:{race:Race;index:number;labels:T.Vector3[];batch:Batch|null}) {
  const driver=race.rivals[index];
  const group=useRef<T.Group>(null),model=useRef<T.Group>(null),plate=useRef<T.Sprite>(null);
  const motion=useRef({speed:0,steer:0,lean:0,bounce:0,broken:0});
  const map=useMemo(()=>nameplate(driver.name,driver.color),[driver]);
  useEffect(()=>()=>map.dispose(),[map]);
  useFrame(({camera,size})=>{
    const car=group.current!, tag=plate.current!, projected=labels[index];
    projected.setScalar(999);
    car.visible=!driver.finish;
    if(!car.visible)return;
    placeOnRoad(car,driver.distance,driver.offset);
    car.position.y+=driver.height;
    car.rotation.y+=driver.angle;car.rotation.z=driver.kick*0.22;
    const d=camera.position.distanceTo(car.position);
    car.visible=d<130;
    if(model.current){
      const range=64*activeTier.distanceScale**2;
      const distant=batch && car.visible && !driver.broken && d>range && useGame.getState().status==='running';
      model.current.visible=!distant;
      if(batch && distant){
        car.updateMatrix();
        const m=batch.mesh;
        m.setColorAt(m.count,batch.colors[index]);
        m.setMatrixAt(m.count++,car.matrix);
        m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
      }
    }
    motion.current.broken=driver.broken;motion.current.speed=driver.speed;motion.current.steer=driver.angle*2;
    tag.visible=d>7 && d<82;
    if(!tag.visible)return;
    projected.copy(car.position);projected.y+=1.85;projected.project(camera);
    if(projected.z>1 || projected.z<0){projected.setScalar(999);tag.visible=false;return;}
    const width=Math.min(78,size.width*0.13);
    for(let i=0;i<index;i++){
      if(Math.abs(labels[i].x-projected.x)*size.width<2.1*width && Math.abs(labels[i].y-projected.y)*size.height<0.75*width){
        projected.setScalar(999);tag.visible=false;return;
      }
    }
    const scale=width/size.height;
    tag.scale.set(scale,scale*0.3125,1);
    tag.material.opacity=Math.min(1,(82-d)/36,(d-7)/5);
  });
  return <group ref={group} name="race-rival">
    <CarVisual modelRef={model} carId={GAME_CARS[index%2].id} paint={driver.color} motion={motion} rival/>
    <sprite ref={plate} position={[0,1.85,0]}>
      <spriteMaterial map={map} sizeAttenuation={false} transparent depthWrite={false} toneMapped={false}/>
    </sprite>
  </group>;
}

export default function Rivals({race}:{race:Race}) {
  const labels=useMemo(()=>race.rivals.map(()=>new T.Vector3()),[race]);
  const enabled=useGame(s=>s.settings.quality!=='high') && activeTier.phone;
  const batch=useMemo(()=>enabled?distantCars(race):null,[race,enabled]);
  useEffect(()=>()=>batch?.dispose(),[batch]);
  useFrame(()=>{if(batch)batch.mesh.count=0;},-1);
  return <>
    {batch && <primitive object={batch.mesh}/>}
    {race.rivals.map((d,i)=><Rival key={d.name} race={race} labels={labels} index={i} batch={batch}/>)}
  </>;
}
