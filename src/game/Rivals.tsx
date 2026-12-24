import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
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

function Rival({race,index,labels}:{race:Race;index:number;labels:T.Vector3[]}) {
  const driver=race.rivals[index];
  const group=useRef<T.Group>(null),plate=useRef<T.Sprite>(null);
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
    <CarVisual carId={GAME_CARS[index%2].id} paint={driver.color} motion={motion} rival/>
    <sprite ref={plate} position={[0,1.85,0]}>
      <spriteMaterial map={map} sizeAttenuation={false} transparent depthWrite={false} toneMapped={false}/>
    </sprite>
  </group>;
}

export default function Rivals({race}:{race:Race}) {
  const labels=useMemo(()=>race.rivals.map(()=>new T.Vector3()),[race]);
  return <>{race.rivals.map((d,i)=><Rival key={d.name} race={race} labels={labels} index={i}/>)}</>;
}
