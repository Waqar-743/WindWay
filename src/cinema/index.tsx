import { useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getRespawnPose, RIDE_HEIGHT } from '../game/vehiclePhysics';
import { chasePose } from '../vehicle/camera';
import { TRACK_CLOSED, CHECKPOINT_PROGRESS, TRACK_LENGTH, trackFrame, MAP_PATH } from '../game/track';
import { entrants, gridSlot, PLAYER_SLOT } from '../game/grid';
import { activeTier } from '../game/renderTier';
import { useGame } from '../game/store';
import { driver, ease } from './driver';
import { mapById, type GameMap } from '../game/maps';
import { setGridTime, starter } from './motion';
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

function flyover(map:string){
  // Sample once, including the downhill approach to the open snow grid.
  // Stop above Town's 6.2 m tram wires and inside the jungle road corridor.
  const snow=!TRACK_CLOSED, town=map==='town', jungle=map==='jungle';
  const span=snow?62:jungle?44:town?59:94;
  const end=gridSlot(snow?0:PLAYER_SLOT).distance+(snow?9:-8);
  const high=snow?28:jungle?17:town?26:41;
  const path:T.Vector3[]=[], focus:T.Vector3[]=[];
  for(let i=0;i<=64;i++){
    const u=i/64, distance=end+(snow?1:-1)*span*(1-u);
    const f=trackFrame(distance/TRACK_LENGTH);
    const look=trackFrame((distance+(snow?-1:1)*(18+(1-u)*(snow?4:25)))/TRACK_LENGTH);
    const side=snow?-19:jungle?2:town?5:19;
    path.push(f.point.addScaledVector(f.right,side*(1-u)-2*sin(PI*u)));
    f.point.y+=high+( (town?8:5)-high )*ease(u);
    if(snow)look.point.addScaledVector(look.right,9*(1-u));
    focus.push(look.point);
    look.point.y+=.7;
  }
  return (t:number,camera:T.PerspectiveCamera,target:T.Vector3)=>{
    const frame=64*(1.48*t-.48*t*t),i=Math.min(63,Math.floor(frame));
    camera.position.lerpVectors(path[i],path[i+1],frame-i);
    target.lerpVectors(focus[i],focus[i+1],frame-i);
  };
}

function steeringWheel(){
  const wheel=new T.InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.18),new T.MeshStandardMaterial(),16);
  const part=new T.Object3D();
  let index=0;
  function piece(x:number,y:number,z:number,w:number,h:number,d:number,color:string){
    part.position.set(x,y,z);part.scale.set(w,h,d);part.updateMatrix();
    wheel.setMatrixAt(index,part.matrix);
    wheel.setColorAt(index++,new T.Color(color));
  }
  piece(0,0,0,.284,.118,.047,'#191f2a');
  piece(0,.005,-.026,.118,.072,.008,'#557d8d');
  for(const s of [-1,1]){
    piece(.133*s,0,0,.036,.17,.055,'#0d121f');
    piece(.09*s,.026,-.029,.026,.026,.014,'#ee3b2c');
    piece(.09*s,-.02,-.029,.029,.029,.014,'#ffce44');
  }
  for(let i=0;i<8;i++)piece((i-3.5)*.014,.052,-.026,.011,.008,.007,i<4?'#45ffcf':i<6?'#ffcb34':'#ff492c');
  wheel.frustumCulled=false;
  return wheel;
}

/** Film length in seconds. The pass around the cars and the climb into the seat run in slow motion. */
const LENGTH=15;
function slowMotion(s:number){
  if(s<3)return s;
  if(s<5.2)return 3+(s-3)*1.4/2.2;
  if(s<8.8)return s-.8;
  if(s<11.3)return 8+(s-8.8)*1.8/2.5;
  return s-1.5;
}

function sequence(paint:string,map:string,arrow:boolean){
  const start=getRespawnPose(0,true), origin=new T.Group(), target=new T.Vector3();
  const chase=chasePose(start.position,start.yaw);
  origin.position.copy(start.point);origin.rotation.y=start.yaw;origin.updateMatrix();
  const hero=driver(paint,paint,true),fly=flyover(map);
  hero.root.rotation.order='YXZ';
  const road=new T.Group(), wheel=steeringWheel();
  road.rotation.x=-Math.asin(start.tangent.y);
  origin.add(road);road.add(hero.root,wheel);
  let begin=-1,previous=-1,lastStep=-1,done=false;
  let title:Titles|undefined;
  function finish(){
    if(done)return;
    done=true;
    setGridTime(-1);
    useGame.getState().finishIntro();cue('end');
  }
  function update(camera:T.PerspectiveCamera,scene:T.Scene){
    if(done)return;
    const now=performance.now();
    if(previous<0){
      hero.visor.material.envMap=scene.environment;
      hero.visor.material.needsUpdate=true;
    }else if(begin<0){
      // First draw can spend a second compiling shaders on an integrated GPU.
      // Hold the opening composition until that draw has completed.
      begin=now;
      title?.play();
    }
    const t=begin<0?0:slowMotion(Math.min(LENGTH,(now-begin)/1000));
    setGridTime(t);
    const portrait=camera.aspect<1;
    const dz=arrow?.13:0, shake=starter(t)*.029;
    wheel.visible=t<13;
    wheel.position.set(0,.662+shake,.311+dz);
    wheel.rotation.set(.24,0,t>11.1?.25*sin((t-11.1)*4.2):0);
    if(previous<2.87&&t>=2.87)cue('grid');
    if(previous<4.32&&t>=4.32)cue('whoosh',true);
    if(previous<7.26&&t>=7.26)cue('visor',true);
    if(previous<8.83&&t>=8.83)cue('step',true);
    if(previous<10.85&&t>=10.85)cue('seat');
    if(previous<11.16&&t>=11.16)cue('engine');
    if(previous<12.1&&t>=12.1)cue('whoosh');
    // Let the driver approach in the wide shot, so the first close-up
    // already has a compiled skin and a warm visor reflection.
    const walk=Math.min(1,(t-5.5)/2.5);
    const d=2.03*walk*(1.14-.14*Math.max(0,walk));
    const x=-1.36+.21*ease((walk-.63)/.37), z=2.08-d+dz*.45;
    hero.root.visible=t<13;
    if(t<8){
      const stop=ease((walk-.76)/.24);
      hero.root.position.set(x,.015,z);
      hero.root.rotation.y=PI-stop*PI*.5;
      const reach=ease((t-6.23)/.67)-ease((t-7.3)/.58);
      hero.pose(t,d+5.8,1-stop,reach,ease((t-6.91)/.35),0,-.32*stop);
      if(t>=5.5 && Math.floor(d/.58)>lastStep){lastStep=Math.floor(d/.58);cue('step',true);}
    }else if(hero.root.visible)hero.climb(t-8,arrow,shake);
    previous=t;
    let fov=52;
    if(t<3){
      fly(t/3,camera,target);
      fov=portrait?68:52;
    }else if(t<4.4){
      const u=(t-3)/1.4, a=.08+1.22*u;
      camera.position.set(-4.45*sin(a),1.28-.83*ease(u),-5.65*cos(a));
      target.set((portrait?-.38:-.9)*(1-u),.5,(portrait?1.4:3.55)*(1-u)**2);
      fov=portrait?78:49;
    }else if(t<5.5){
      const u=(t-4.4)/1.1;
      camera.position.set(2.04-.85*u,.53-.28*u,2.1+1.57*u);
      target.set(.8-.56*ease(u),.41-.14*u,1.52+.6*u);
      fov=portrait?78:45;
    }else if(t<6.65){
      const u=(t-5.5)/1.15;
      camera.position.set(x-.54+.29*u,.52+.39*u,z-4.08+.74*u);
      target.set(x+.09,.9,z);fov=portrait?43:36;
    }else if(t<8){
      const u=(t-6.65)/1.35,a=1.18-1.27*ease(u);
      camera.position.set(x-.91*sin(a),1.56+.12*u,z-.91*cos(a));
      target.set(x-.035,1.605,z-.045);fov=portrait?60:39;
    }else if(t<9.8){
      const u=(t-8)/1.8;
      camera.position.set(-2.7+.94*u,1.56+.95*u,2.69-.97*u);
      target.set(-.71+.41*u,.91+.57*ease(u),.05+dz);
      fov=portrait?58:43;
    }else if(t<11.05){
      const u=(t-9.8)/1.25,drop=ease((u-.24)/.58);
      camera.position.set(1.37-.68*u,2.49-.62*drop,1.59-1.24*u+dz);
      target.set(-.13*(1-u),1.5-.64*drop,.06+dz);
      fov=portrait?66:42;
    }else{
      // Pull back outside the intake before centring on the race camera.
      const u=ease((t-11.78)/1.67), arc=sin(PI*u), v=ease((t-11.05)/.98);
      const lateral=portrait?.55:1;
      camera.position.set(((-.49-.26*v)*(1-u)-1.88*arc)*lateral,1.29+shake+(RIDE_HEIGHT+2.1-1.29)*u+1.2*arc,-.54-.25*v-6.41*u);
      const focus=portrait?.43: .86;
      target.set((portrait?.025:-.08)*(1-u),.72+shake+(RIDE_HEIGHT+.05-.72)*u,focus+(10-focus)*(portrait?u*u:u));
      fov=52+(portrait?26:9)*(1-u);
    }
    if(t>=13.45){
      camera.position.copy(chase.position);target.copy(chase.target);fov=chase.fov;
    }else if(t>=3){
      camera.position.applyMatrix4(origin.matrix);
      target.applyMatrix4(origin.matrix);
    }
    camera.lookAt(target);
    lens(camera,fov,.045,camera.far);
    if(t>=13.5)finish();
  }
  return {origin,update,finish,setTitle(animation:Titles){title=animation;},dispose(){
    title?.cancel();
    setGridTime(-1);hero.dispose();
    wheel.dispose();wheel.geometry.dispose();wheel.material.dispose();
  }};
}

type Titles={play():void;cancel():void};
function overlay(map:GameMap,finish:()=>void){
  const bars=document.createElement('div'), intro=document.createElement('div'), title=document.createElement('div');
  const skip=document.createElement('button'), laps=document.createElement('span');
  bars.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:999;background:linear-gradient(#081725 4%,transparent 4% 96%,#081725 96%);color:#fff7df;font-family:system-ui,sans-serif';
  // The whole lap draws itself above the name while the camera flies in.
  intro.style.cssText='position:absolute;left:max(4vw,env(safe-area-inset-left));bottom:12%;display:grid;justify-items:start;gap:10px';
  intro.innerHTML=`<svg viewBox="0 0 200 200" aria-hidden="true" style="width:min(38vh,44vw);overflow:visible;fill:none;stroke-linejoin:round;stroke-linecap:round"><path d="${MAP_PATH}" stroke="#103750" stroke-width="15"/><path d="${MAP_PATH}" stroke="#fff7df" stroke-width="8"/><path d="${MAP_PATH}" pathLength="1" stroke="#ffcf48" stroke-width="8" stroke-dasharray="1 1" stroke-dashoffset="1"/></svg>`;
  title.style.cssText='background:#103750;border:2px solid #fff7df;border-radius:9px;box-shadow:0 3px 0 #103750;display:flex;align-items:center;gap:.8em;padding:.32em .4em .32em .72em;font-size:clamp(16px,2.25vw,28px);font-weight:850;letter-spacing:-.025em';
  title.textContent=map.name;
  laps.style.cssText='background:#ffcf48;color:#103750;border-radius:5px;padding:.37em .55em;font-size:.67em;text-transform:uppercase;letter-spacing:.04em';
  laps.textContent=map.laps+' lap'+(map.laps===1?'':'s');
  title.append(laps);
  skip.type='button';
  skip.dataset.skipFilm='';
  skip.style.cssText='pointer-events:auto;position:absolute;right:calc(3vw + env(safe-area-inset-right));bottom:calc(5vh + env(safe-area-inset-bottom));min-width:44px;min-height:44px;padding:0 16px;background:#103750;border:2px solid #fff7df;color:#fff7df;border-radius:24px;font:750 16px system-ui;cursor:pointer;outline-color:#ffcf48;outline-offset:4px';
  skip.innerHTML='Skip <span aria-hidden="true" style="color:#ffcf48;font-size:19px;margin-left:5px">&#8594;</span>';
  skip.onclick=finish;
  skip.onfocus=()=>{skip.style.outline='3px solid #ffcf48';};
  skip.onblur=()=>{skip.style.outline='';};
  intro.append(title);bars.append(intro,skip);
  const route=intro.querySelector('path:last-child')!.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:2100,delay:200,easing:'ease-in-out',fill:'forwards'});
  route.pause();
  const animation=intro.animate([{opacity:0,transform:'translateX(-14px)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.82},{opacity:0}],{duration:2860,fill:'forwards'});
  animation.pause();
  document.body.append(bars);
  return {bars,animation:{play(){animation.play();route.play();},cancel(){animation.cancel();route.cancel();}}};
}

export function RaceIntro(){
  const paint=useGame(s=>s.paint), camera=useLens();
  const getRenderer=useThree(s=>s.get);
  const map=mapById(useGame(s=>s.selectedMap)),arrow=useGame(s=>s.selectedCar==='mercedes-w14');
  const film=useMemo(()=>{
    try {return sequence(paint,map.id,arrow);} catch(error){console.warn(error);return null;}
  },[paint,map,arrow]);
  // The race's adaptive resolution controller is paused during the film.
  // Exclude shader warmup and allow one downshift on slow desktop GPUs.
  const budget=useMemo(()=>({elapsed:0,frames:0,restore:0}),[]);
  useLayoutEffect(()=>{
    if(!film){useGame.getState().finishIntro();cue('end');return;}
    const finish=film.finish;
    let controls:ReturnType<typeof overlay>;
    try {controls=overlay(map,finish);film.setTitle(controls.animation);}
    catch(error){console.warn(error);finish();return film.dispose;}
    function key(e:KeyboardEvent){
      if(e.key==='Enter'||e.key==='Escape'||e.code==='Enter'||e.code==='Escape'||e.code==='NumpadEnter'){
        e.preventDefault();e.stopImmediatePropagation();finish();
      }
    }
    function hidden(){if(document.hidden)finish();}
    const timeout=setTimeout(finish,18500);
    window.addEventListener('keydown',key,true);
    document.addEventListener('visibilitychange',hidden);
    if(document.hidden||useGame.getState().settings.reducedMotion)finish();
    return ()=>{
      clearTimeout(timeout);
      controls.bars.remove();
      window.removeEventListener('keydown',key,true);
      document.removeEventListener('visibilitychange',hidden);
      if(budget.restore)getRenderer().setDpr(budget.restore);
      film.dispose();
    };
  },[film,map,budget,getRenderer]);
  useFrame(({scene,viewport,size,setDpr},delta)=>{
    if(!film)return;
    try {
      film.update(camera,scene);
      if(!budget.restore&&size.width>=1000&&viewport.dpr>.85&&useGame.getState().settings.quality==='auto'){
        if(delta>.25){budget.frames=budget.elapsed=0;return;}
        budget.frames++;budget.elapsed+=delta;
        if(budget.elapsed>=1.2){
          if(budget.frames/budget.elapsed<40){
            budget.restore=viewport.dpr;
            setDpr(Math.max(.85,viewport.dpr*.85));
          }
          budget.frames=budget.elapsed=0;
        }
      }
    } catch(error){console.warn(error);film.finish();}
  },-1);
  return film?<primitive object={film.origin}/>:null;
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
