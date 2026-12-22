import { useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getRespawnPose, RIDE_HEIGHT } from '../game/vehiclePhysics';
import { TRACK_CLOSED, CHECKPOINT_PROGRESS, TRACK_LENGTH, trackFrame } from '../game/track';
import { entrants, gridSlot } from '../game/grid';
import { activeTier } from '../game/renderTier';
import { useGame } from '../game/store';
import { driver, ease } from './driver';
import { cue } from './cues';
export { onCinemaCue, type CinemaCue } from './cues';

const {sin,cos,PI}=Math;
function lens(camera:T.PerspectiveCamera,fov:number,near:number,far:number){
  camera.fov=fov; camera.near=near; camera.far=far; camera.updateProjectionMatrix();
}
function useLens(){
  const camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  useLayoutEffect(()=>{
    const {fov,near,far}=camera;
    return ()=>lens(camera,useGame.getState().status==='countdown'?52:fov,near,far);
  },[camera]);

  const scene=useThree(s=>s.scene);
  const labels=useMemo(()=>[] as T.Sprite[],[]);
  useLayoutEffect(()=>{
    scene.traverse(o=>{if(o instanceof T.Sprite && o.parent?.name==='race-rival')labels.push(o);});
    return ()=>{labels.forEach(label=>label.visible=true);labels.length=0;};
  },[scene,labels]);
  useFrame(()=>{for(let i=0;i<labels.length;i++)labels[i].visible=false;});
  return camera;
}

function shower(count:number,party:boolean){
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:!party,opacity:party?1:.53,depthWrite:party});
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,count);
  const obj=new T.Object3D(), palette=party?['#ffbb22','#fff7dc','#f33f30','#29c6bd']:['#fff3ce'];
  for(let i=0;i<count;i++)mesh.setColorAt(i,new T.Color(palette[i%palette.length]));
  mesh.frustumCulled=false;
  return {mesh,update(t:number){
    for(let i=0;i<count;i++){
      const a=i*2.39996;
      obj.position.set((party?2.8:4)*sin(a)+.17*sin(t*2+i),5-(i*.973+t*(party?1:.18))%5,(party?1.8:6)*cos(i*4.912)+.23*sin(t+i));
      obj.rotation.set(a+t*3,a*2+t*2,t+i);
      obj.scale.setScalar(party?.048:.012);
      obj.scale.y*=party?1.8:1;
      obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  },dispose(){mesh.dispose();mesh.geometry.dispose();material.dispose();}};
}

function sequence(paint:string){
  const start=getRespawnPose(0,true), origin=new T.Group(), target=new T.Vector3();
  origin.position.copy(start.point);origin.rotation.y=start.yaw;origin.updateMatrix();
  const hero=driver(paint,paint,true);
  origin.add(hero.root);
  const grid=entrants.map(({color},i)=>{
    const rival=driver(color,color,false);
    const place=trackFrame(gridSlot(i).distance/TRACK_LENGTH);
    const side=i%2?1:-1;
    rival.root.position.copy(place.point).addScaledVector(place.right,side*3.96);
    rival.root.rotation.y=place.yaw-side*1.35;
    return rival;
  });
  const flakes=shower(activeTier.ambient?180:64,false);
  origin.add(flakes.mesh);
  const mirror=new T.WebGLCubeRenderTarget(activeTier.richMaterials?128:64);
  const probe=new T.CubeCamera(.16,180,mirror);

  let captured=false,begin=-1,previous=-1,lastStep=-1,done=false;
  const slope=start.tangent.y/Math.hypot(start.tangent.x,start.tangent.z);
  function finish(){
    if(done)return;
    done=true;
    useGame.getState().finishIntro();cue('end');
  }
  function update(camera:T.PerspectiveCamera,gl:T.WebGLRenderer,scene:T.Scene){
    if(done)return;
    const now=performance.now();

    if(begin<0)begin=now;

    const t=(now-begin)/1000;
    const portrait=camera.aspect<1;
    const d=.35*t+.08*sin(t*1.8)+.95*ease((t-5.6)/3.45);
    const z=4.19-d,y=z*slope+.029,x=1.69;
    const clock=d/.98;
    const approaching=ease((t-2.75)/1.25)-ease((t-4.78)/1.14);
    const shut=ease((t-4.34)/.36);
    hero.root.visible=t<8.95;
    hero.root.position.set(x,y,z);
    hero.root.rotation.y=PI;
    hero.pose(clock,d,1,approaching,shut,0,ease((t-7.3)/1.5)*.85);
    for(let i=0;i<grid.length;i++){
      grid[i].root.visible=t<8.95;
      grid[i].pose(t*.65+i*2);
    }
    flakes.mesh.visible=useGame.getState().settings.effects&&t<8.95;
    if(flakes.mesh.visible)flakes.update(clock);
    if(!captured){
      captured=true;
      hero.root.visible=false;
      probe.position.set(x,y+1.64,z).applyMatrix4(origin.matrix);
      probe.update(gl,scene);
      begin=performance.now();
      hero.visor.material.envMap=mirror.texture;
      hero.visor.material.needsUpdate=true;
      hero.root.visible=t<8.95;
    }
    if(Math.floor(d/.58)>lastStep&&t<8.95){lastStep=Math.floor(d/.58);cue('step',t<5.6);}
    if(previous<3.1&&t>=3.1)cue('whoosh',true);
    if(previous<4.64&&t>=4.64)cue('visor',true);
    if(previous<5.6&&t>=5.6)cue('grid');
    if(previous<8.95&&t>=8.95)cue('whoosh');
    previous=t;
    let fov=52;
    if(t<3.1){
      const u=t/3.1;
      camera.position.set(x+.69-.58*u,y+.45+.21*u,z-6.45+.87*u);
      target.set(x,y+.93+.05*u,z);
      fov=25;
    } else if(t<5.6){
      const u=ease((t-3.1)/2.5),angle=1.14-.85*u;
      camera.position.set(x-.98*sin(angle),y+1.59+.1*u,z-.98*cos(angle));
      target.set(x-.045,y+1.55,z-.047);
      fov=(portrait?56:35)-u*4;
    } else if(t<7.85){
      const u=ease((t-5.6)/2.25);
      camera.position.set((portrait?2:11)-u*(portrait?3:9),13+u*6,portrait?-8:1-u*5);
      target.set(0,0,6.4);fov=portrait?68:52;
    } else if(t<8.95){
      const u=(t-7.85)/1.1;
      camera.position.set(4.8-u*.42,1.37,-2.38+u*.32);
      target.set(portrait?1.46:1.03,.96,z-.19);fov=portrait?49:41;
    } else {
      // Start at the front tyre, sweep clear of the sidepod and settle
      // on chasePose() before countdown mounts.
      const u=ease((t-9.23)/1.68),arc=sin(u*PI);
      camera.position.set(1.84*(1-u)+4*arc,.42+(RIDE_HEIGHT+2.1-.42)*u+1.42*arc,3.86-11.06*u);
      target.set(.58*(1-u),.38+(RIDE_HEIGHT+.05-.38)*u,1.72+8.28*u);
      fov=42+10*u+9*arc;
    }
    if(t<5.6)target.y+=.003*sin(t*6.7);
    camera.position.applyMatrix4(origin.matrix);
    camera.lookAt(target.applyMatrix4(origin.matrix));
    lens(camera,fov,.055,camera.far);
    if(t>=11)finish();
  }
  return {origin,grid,update,finish,dispose(){

    hero.dispose();grid.forEach(g=>g.dispose());flakes.dispose();mirror.dispose();
  }};
}

export function RaceIntro(){
  const paint=useGame(s=>s.paint), camera=useLens();
  const film=useMemo(()=>{
    try {return sequence(paint);} catch(error){console.warn(error);return null;}
  },[paint]);
  useLayoutEffect(()=>{
    if(!film){useGame.getState().finishIntro();cue('end');return;}
    const finish=film.finish;
    const bars=document.createElement('div');
    bars.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:999;background:linear-gradient(#080e19 8%,transparent 8% 92%,#080e19 92%);display:flex;justify-content:flex-end;align-items:end;padding:0 4vw;line-height:8vh;color:#fffce6;font:700 16px system-ui';
    bars.textContent=matchMedia('(pointer:coarse)').matches?'Tap to skip':'Press Enter to skip';
    document.body.append(bars);
    function key(e:KeyboardEvent){
      if(['Enter','Escape','Space','NumpadEnter'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();finish();}
    }
    const timeout=setTimeout(film.finish,14000);
    window.addEventListener('keydown',key,true);
    window.addEventListener('pointerdown',film.finish,true);
    window.addEventListener('click',film.finish,true);
    document.addEventListener('visibilitychange',film.finish);
    if(document.hidden||useGame.getState().settings.reducedMotion)film.finish();
    return ()=>{
      clearTimeout(timeout);bars.remove();
      window.removeEventListener('keydown',key,true);
      window.removeEventListener('pointerdown',film.finish,true);
      window.removeEventListener('click',film.finish,true);
      document.removeEventListener('visibilitychange',film.finish);
      film.dispose();
    };
  },[film]);
  useFrame(({gl,scene})=>{
    if(!film)return;
    try {film.update(camera,gl,scene);} catch(error){console.warn(error);film.finish();}
  });
  if(!film)return null;
  return <><primitive object={film.origin}/>{film.grid.map((r,i)=><primitive key={i} object={r.root}/>)}</>;
}

function ceremony(colors:string[]){
  const line=TRACK_CLOSED?0:CHECKPOINT_PROGRESS[CHECKPOINT_PROGRESS.length-1];
  const stage=new T.Group(),finish=trackFrame(line-11/TRACK_LENGTH);
  stage.position.copy(finish.point);
  stage.position.y+=TRACK_CLOSED?.045:.36;
  stage.rotation.y=finish.yaw+PI;
  stage.updateMatrix();
  const paper=shower(activeTier.ambient?290:168,true);
  stage.add(paper.mesh);
  const steps:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  const base=new T.Mesh(new RoundedBoxGeometry(3.96,.62,1.54,2,.065),new T.MeshStandardMaterial({color:'#23374a'}));
  base.position.y=-.31;stage.add(base);steps.push(base);
  const winners=colors.map((color,i)=>{
    const athlete=driver(color,color,activeTier.richMaterials);
    const height=[1.02,.74,.54][i], x=[0,-1.24,1.24][i];
    athlete.root.position.set(x,height+.015,0);
    athlete.root.rotation.y=-x*.15;
    stage.add(athlete.root);
    function layer(y:number,h:number,w:number,tint:string){
      const block=new T.Mesh(new RoundedBoxGeometry(w,h,1.26,2,.04),new T.MeshStandardMaterial({color:tint}));
      block.position.set(x,y,0);steps.push(block);stage.add(block);
    }
    layer(height/2-.04,height+.04,1.225,'#14283b');
    layer(height-.065,.082,1.23,color);
    layer(height-.012,.036,1.234,'#fff4db');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#fff6df';ctx.font='italic 1000 116px Arial';ctx.textAlign='center';ctx.fillText(String(i+1),60,106);
    const number=new T.CanvasTexture(canvas);number.colorSpace=T.SRGBColorSpace;
    const size=Math.min(.67,height-.13);
    const badge=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({map:number,transparent:true}));
    badge.position.set(x,(height-.09)/2,.634);steps.push(badge);stage.add(badge);
    return athlete;
  });
  const target=new T.Vector3();
  let t=0;
  return {stage,update(camera:T.PerspectiveCamera,dt:number){
    const {reducedMotion,effects}=useGame.getState().settings;
    if(!reducedMotion)t+=Math.min(dt,.08);
    for(let i=0;i<winners.length;i++)winners[i].pose(t+i*1.7,0,0,0,1,i?0:1,i?-winners[i].root.position.x*.27:sin(t)*.21);
    paper.mesh.visible=effects&&!reducedMotion;
    if(paper.mesh.visible)paper.update(t);
    const phone=camera.aspect<1,angle=.21*sin(.31*t);
    const distance=phone?Math.max(9,5.3/camera.aspect):Math.max(5.1,12.1/camera.aspect);
    camera.position.set(distance*sin(angle),1.54+.098*distance,distance*cos(angle)).applyMatrix4(stage.matrix);
    camera.lookAt(target.set(0,1.55,0).applyMatrix4(stage.matrix));
    lens(camera,46,.09,camera.far);
    // Shift the principal point, keeping the steps square to the viewer.
    camera.projectionMatrix.elements[8]=phone?0:-.57;
    camera.projectionMatrix.elements[9]=phone?-.59:0;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  },dispose(){
    for(const step of steps){step.geometry.dispose();step.material.map?.dispose();step.material.dispose();}
    winners.forEach(w=>w.dispose());paper.dispose();
  }};
}

export function Podium(){
  const camera=useLens(), result=useGame(s=>s.result);
  const show=useMemo(()=>ceremony((result?.standings??entrants).slice(0,3).map(r=>r.color)),[result]);
  useLayoutEffect(()=>()=>show.dispose(),[show]);
  useFrame((_,dt)=>show.update(camera,dt));
  return <><hemisphereLight args={['#d0eaff','#ffe7ce',.68]}/><primitive object={show.stage}/></>;
}
