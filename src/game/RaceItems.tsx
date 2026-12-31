import { useMemo, useEffect } from 'react';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useFrame } from '@react-three/fiber';
import { activeTier } from './renderTier';
import { placeOnRoad } from '../vehicle/road';
import { useGame } from './store';
import type { Race } from './race';

function enamel(symbol:string, paint:string){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const c=canvas.getContext('2d')!;
  const cream='#fff8db',ink='#132f48';
  c.fillStyle=ink;c.fillRect(0,0,256,256);
  for(const [size,color] of [[12,cream],[20,paint]] as const){
    c.fillStyle=color;c.beginPath();c.roundRect(size,size,256-size*2,256-size*2,42);c.fill();
  }
  c.fillStyle=ink;c.font='900 200px Arial';c.textAlign='center';c.fillText(symbol,128,208);
  c.fillStyle=cream;c.fillText(symbol,128,200);
  for(const x of [42,214])for(const y of [42,214]){
    c.beginPath();c.arc(x,y,6,0,7);c.fill();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return map;
}

function kit(race:Race){
  const object=new T.Object3D(),dir=new T.Vector3(),center=new T.Vector3();
  const locations=race.boxes.map(box=>{
    placeOnRoad(object,box.distance,box.offset);
    return {position:object.position.clone(),yaw:object.rotation.y};
  });
  const meshes:T.InstancedMesh[]=[];
  function batch(geometry:T.BufferGeometry,material:T.Material,count=32){
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.frustumCulled=false;mesh.count=0;meshes.push(mesh);
    return mesh;
  }
  const sign=(mark:string,color:string,count:number)=>batch(new RoundedBoxGeometry(1,1,0.42,2,0.1),
    new T.MeshBasicMaterial({map:enamel(mark,color),toneMapped:false}),count);
  const box=sign('?','#e94121',locations.length),shield=sign('◆','#057f85',10),boost=sign('»','#e37512',10);
  const ball=batch(new T.SphereGeometry(1,20,14),new T.MeshStandardMaterial({color:'#e83319',roughness:0.24}));
  const seam=batch(new T.TorusGeometry(1,0.075,6,24),new T.MeshStandardMaterial({color:'#fff2cd'}),64);
  const oilGeo=new T.SphereGeometry(1,32,8);
  const pos=oilGeo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const a=Math.atan2(pos.getZ(i),pos.getX(i)),r=1+0.09*Math.sin(5*a)+0.07*Math.cos(3*a);
    pos.setXYZ(i,pos.getX(i)*r,pos.getY(i),pos.getZ(i)*r);
  }
  const oil=batch(oilGeo,new T.MeshStandardMaterial({color:'#251338',roughness:0.14,metalness:0.55}));
  const stud=batch(new T.CylinderGeometry(0.035,0.25,0.65,10),new T.MeshStandardMaterial({color:'#ffebbc',metalness:0.52}),224);
  const base=batch(new RoundedBoxGeometry(3.6,0.14,0.55,1,0.06),new T.MeshStandardMaterial({color:'#e13c16'}));
  const flash=batch(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:'#ffe79a',toneMapped:false}),60);
  function draw(mesh:T.InstancedMesh){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    object.updateMatrix();mesh.setMatrixAt(mesh.count++,object.matrix);
  }
  function update(camera:T.Camera){
    const {settings}=useGame.getState(),animate=settings.effects&&!settings.reducedMotion;
    const range=Math.min(150,activeTier.drawDistance*activeTier.distanceScale)**2;
    for(const mesh of meshes)mesh.count=0;
    for(let i=0;i<locations.length;i++){
      const loc=locations[i];
      if(race.boxes[i].ready[0]>race.elapsed || camera.position.distanceToSquared(loc.position)>range)continue;
      object.position.copy(loc.position);object.position.y+=1.14+(animate?Math.sin(race.elapsed*3+i)*0.1:0);
      object.rotation.set(0,loc.yaw+(animate?0.32*Math.sin(race.elapsed*2+i):0),0.06);
      object.scale.setScalar(1.45);draw(box);
    }
    for(const e of race.effects){
      placeOnRoad(object,e.distance,e.offset);
      if(activeTier.detail && camera.position.distanceToSquared(object.position)>range)continue;
      object.scale.setScalar(1);
      if(e.kind==='Spikes'){
        object.position.y+=0.13;draw(base);
        dir.set(1,0,0).applyQuaternion(object.quaternion);
        object.position.y+=0.34;object.position.addScaledVector(dir,-1.5);
        for(let i=0;i<7;i++){draw(stud);object.position.addScaledVector(dir,0.5);}
      }else if(e.kind==='Oil'){
        object.position.y+=0.08;object.scale.set(1.76,0.064,2.4);draw(oil);
      }else{
        object.position.y+=0.88;object.scale.setScalar(0.66);draw(ball);
        if(animate)object.rotation.x+=race.elapsed*6;
        draw(seam);object.rotateY(Math.PI/2);draw(seam);
      }
    }
    for(const racer of race.field){
      if(racer.finish||!(racer.shield||racer.boost||racer.impact||racer.notice>1))continue;
      placeOnRoad(object,racer.distance,racer.offset);
      object.position.y+=racer.height;
      if(activeTier.detail && camera.position.distanceToSquared(object.position)>range)continue;
      center.copy(object.position);
      if(racer.shield||racer.boost){
        dir.set(1,0,0).applyQuaternion(object.quaternion);
        object.scale.set(0.62,0.69,0.32);
        for(let side=-1;side<=1;side+=2){
          object.position.copy(center).addScaledVector(dir,side*1.42);
          object.position.y+=0.78;
          draw(racer.shield?shield:boost);
        }
      }
      if(animate&&(racer.impact||racer.notice>1)){
        const age=racer.impact?0.42-racer.impact:1.45-racer.notice;
        for(let i=0;i<12;i++){
          const angle=i*Math.PI/6;
          object.position.copy(center);
          object.position.x+=Math.cos(angle)*(1+age*5);object.position.z+=Math.sin(angle)*(1+age*5);
          object.position.y+=0.45+age*(2+i%4);
          object.scale.set(0.085,0.29,0.085).multiplyScalar(Math.max(0,1-age*2));draw(flash);
        }
      }
    }
    for(const mesh of meshes){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;}
  }
  return {meshes,update};
}

export default function RaceItems({race}:{race:Race}){
  const items=useMemo(()=>kit(race),[race]);
  useFrame(({camera})=>items.update(camera));
  useEffect(()=>()=>{for(const m of items.meshes){
    const material=m.material as T.MeshBasicMaterial;
    material.map?.dispose();material.dispose();m.geometry.dispose();m.dispose();
  }},[items]);
  return <>{items.meshes.map(m=><primitive key={m.uuid} object={m}/>)}</>;
}

