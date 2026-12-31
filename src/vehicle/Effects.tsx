import {useMemo,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {vehicleFrame as car} from '../game/runtime';
import {useGame} from '../game/store';
import {RIDE_HEIGHT} from '../game/vehiclePhysics';
import {createRoadProbe} from './road';
import {receiveWorldLight} from '../world/light';
import {activeTier} from '../game/renderTier';

function smokeMap(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffffff');g.addColorStop(0.45,'#ffffff99');g.addColorStop(1,'#ffffff00');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(c);
}

/** Boost flame: white at the pipe, then amber, fading out at the tip. */
function flameMap(){
  const c=document.createElement('canvas');c.width=128;c.height=32;
  const ctx=c.getContext('2d')!,image=ctx.createImageData(128,32);
  for(let y=0;y<32;y++)for(let x=0;x<128;x++){
    const along=x/127,across=Math.abs(y-15.5)/15.5,width=0.92*Math.sqrt(1-along)*Math.min(1,0.45+along*4);
    const body=Math.max(0,1-across/Math.max(0.01,width)),core=Math.max(0,body-along*0.75),i=(y*128+x)*4;
    image.data.set([255,110+145*core,20+225*core*core,255*Math.min(1,body*1.7)*(1-along)**0.6],i);
  }
  ctx.putImageData(image,0,0);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}
/** Three blades around the exhaust axis plus a glow at the pipe, pointing backwards from the origin. */
function flameShape(){
  const at:number[]=[],uv:number[]=[];
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,x=Math.cos(a)*0.5,y=Math.sin(a)*0.5;
    at.push(-x,-y,0,x,y,0,x,y,-1,-x,-y,0,x,y,-1,-x,-y,-1);uv.push(0,0,0,1,1,1,0,0,1,1,1,0);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(at,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return shape;
}

function effects(){
  const group=new T.Group(),o=new T.Object3D(),tint=new T.Color();
  const map=smokeMap(), road=createRoadProbe();
  const opacity=new T.InstancedBufferAttribute(new Float32Array(64),1).setUsage(T.DynamicDrawUsage);
  const haze=new T.MeshLambertMaterial({map,transparent:true,depthWrite:false});
  haze.customProgramCacheKey=()=> 'wheel-mist';
  haze.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float density; varying float fade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nfade=density;');
    shader.fragmentShader='varying float fade;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a *= fade;');
    receiveWorldLight(shader);
  };
  const mist=new T.InstancedMesh(new T.PlaneGeometry(),haze,64);
  mist.geometry.setAttribute('density',opacity);
  const fire=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  }),96);
  const clouds=[mist,fire];
  for(const mesh of clouds){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(mesh.count*3),3).setUsage(T.DynamicDrawUsage);
    mesh.count=0;
  }
  const trail=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(192*6*3),3).setUsage(T.DynamicDrawUsage);
  const stamps=new T.BufferAttribute(new Float32Array(192*6*2),2).setUsage(T.DynamicDrawUsage);
  trail.setAttribute('position',vertices);trail.setAttribute('uv',stamps);trail.setDrawRange(0,0);
  const clock={value:0};
  const rubber=new T.MeshBasicMaterial({side:T.DoubleSide,color:'#10141a',transparent:true,opacity:.29,depthWrite:false});
  rubber.forceSinglePass=true;
  rubber.customProgramCacheKey=()=> 'rubber-trail';
  rubber.onBeforeCompile=shader=>{
    shader.uniforms.timeNow=clock;
    shader.vertexShader='varying vec2 mark;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nmark=uv;');
    shader.fragmentShader='uniform float timeNow; varying vec2 mark;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
        diffuseColor.a *= (1.-smoothstep(.6,1.,abs(mark.x)))*(1.-smoothstep(3.,8.,timeNow-mark.y));
      `);
  };
  const marks=new T.Mesh(trail,rubber);
  const flames=flameMap();
  const flame=new T.Mesh(flameShape(),new T.MeshBasicMaterial({map:flames,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending}));
  const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xffa040,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
  flame.visible=glow.visible=false;
  group.add(mist,fire,marks,flame,glow);
  for(const m of group.children)m.frustumCulled=false;
  const pool=Array.from({length:96},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0,rate:0,color:0,hot:false,size:0,alpha:0,angle:0}));
  const ends=[new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const left=new T.Vector3(),right=new T.Vector3(),screen=new T.Vector3();
  const inverse=new T.Quaternion();
  let cursor=0,segment=0,connected=false,timer=0,lastPerfect=false,lastKick=0,lastMark=-10;
  let onKerb=false,wasGrounded=true,vertical=0,cooldown=0;
  function stamp(mesh:T.InstancedMesh,color:number,alpha:number){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    tint.setHex(color);
    if(mesh===mist)opacity.setX(mesh.count,alpha);
    else tint.multiplyScalar(alpha);
    o.updateMatrix();mesh.setColorAt(mesh.count,tint);mesh.setMatrixAt(mesh.count++,o.matrix);
  }
  function update(camera:T.Camera,delta:number){
    const {status,settings,telemetry,selectedMap}=useGame.getState();
    group.visible=settings.effects&&!settings.reducedMotion && status==='running';
    if(!group.visible)return;
    const dt=Math.min(.06,delta),p=car.position,s=Math.sin(car.yaw),c=Math.cos(car.yaw);
    const ground=p.y-RIDE_HEIGHT,perfect=telemetry.launch==='perfect',speed=Math.abs(car.speed);
    const wet=selectedMap==='jungle',snow=selectedMap==='snow';
    road.update(p,car.yaw,telemetry.progress);
    const grass=road.offRoad && !snow && selectedMap!=='circuit';
    const skidding=car.drifting&&car.grounded&&speed>5;
    const marking=skidding&&!grass&&!snow;
    const burst=perfect&&!lastPerfect,contact=car.shake>.12&&car.shake>lastKick;
    const landed=!wasGrounded && vertical < -2;
    const bump=(road.onKerb&&!onKerb) || (wasGrounded && car.velocity.y-vertical>.85);
    const scrape=car.grounded && !snow && !grass && speed>18 && (bump||landed);
    onKerb=road.onKerb;wasGrounded=car.grounded;vertical=car.velocity.y;
    lastPerfect=perfect;lastKick=car.shake;
    inverse.copy(camera.quaternion).invert();
    fire.count=mist.count=0;timer+=dt;cooldown-=dt;clock.value+=dt;
    if(burst||((contact||scrape)&&cooldown<=0)){
      cooldown=.18;
      const count=burst?(activeTier.detail>=2?12:22):activeTier.ambient?13:7;
      for(let i=0;i<count;i++){
        const q=pool[cursor++%pool.length],side=(Math.random()-.5)*1.2;
        const across=side*7,along=car.speed*(.12+.31*Math.random());
        q.life=1;q.hot=true;q.rate=2.6+Math.random()*2;
        q.color=burst?(i%2?0xffdf58:0xfffce0):i%3?0xff9835:0xffdf91;
        q.p.set(p.x-s*1.9+c*side,ground+(burst?.42:.11)-1.9*road.slope,p.z-c*1.9-s*side);
        q.v.set(c*across+s*along,.72+Math.random()*(burst?4:2.1)+road.slope*along,c*along-s*across);
      }
    }
    const interval=activeTier.ambient ? .021 : activeTier.detail>=2 ? .075 : .046;
    if(!marking)connected=false;
    if(timer>=interval){
      timer=Math.min(timer-interval,interval);
      for(let i=0;i<2;i++){
        const side=i?.8:-.8;
        left.set(p.x+c*(side-.15)-s*2.18,ground+.042-2.18*road.slope,p.z-s*(side-.15)-c*2.18);
        right.copy(left);right.x+=c*.30;right.z-=s*.30;
        if(car.grounded && speed>5 && (skidding||snow||wet||grass)){
          const q=pool[cursor++%pool.length],pace=Math.min(1,speed/38);
          const spray=wet&&!grass,spread=side*(.6+Math.random()*1.4),wake=car.speed*(.14+Math.random()*.21);
          q.life=1;q.hot=false;q.rate=spray?2.65:snow?1.96:1.47;
          q.color=snow?0xe6f3ff:grass?0xb9a071:spray?0xb9d4e5:0xdddcd7;
          q.alpha=(spray?.36:snow?.44:.5)*(.48+pace*.52);
          q.size=(.68+Math.random()*.44)*(spray?1.22:snow?1.44:1.86);
          q.angle=Math.random()*6.28;
          q.p.lerpVectors(left,right,Math.random());
          q.v.set(c*spread+s*wake,(spray?2.7:snow?1.7:1)*(.6+pace*Math.random())+road.slope*wake,c*wake-s*spread);
        }
        const a=ends[i*2],b=ends[i*2+1];
        if(marking&&connected&&a.distanceToSquared(left)<25){
          const k=(segment++%192)*6;
          vertices.setXYZ(k,a.x,a.y,a.z);vertices.setXYZ(k+1,b.x,b.y,b.z);vertices.setXYZ(k+2,left.x,left.y,left.z);
          vertices.setXYZ(k+3,left.x,left.y,left.z);vertices.setXYZ(k+4,b.x,b.y,b.z);vertices.setXYZ(k+5,right.x,right.y,right.z);
          for(let j=0;j<6;j++)stamps.setXY(k+j,j===0||j===2||j===3?-1:1,clock.value);
          lastMark=clock.value;
          stamps.needsUpdate=vertices.needsUpdate=true;trail.setDrawRange(0,Math.min(segment,192)*6);
        }
        a.copy(left);b.copy(right);
      }
      connected=marking;
    }
    for(let i=0;i<pool.length;i++){
      const q=pool[i];
      if(q.life<=0)continue;
      q.life=Math.max(0,q.life-dt*q.rate);
      q.p.addScaledVector(q.v,dt);o.position.copy(q.p);
      o.quaternion.copy(camera.quaternion);
      if(q.hot){
        q.v.y-=dt*12;
        screen.copy(q.v).applyQuaternion(inverse);
        o.rotateZ(Math.atan2(screen.y,screen.x));
        o.scale.set(.13+.035*Math.hypot(screen.x,screen.y),.041,1);
        stamp(fire,q.color,q.life*q.life);
      }else{
        const age=1-q.life,size=q.size*(.26+age);
        q.v.y-=dt*(wet?5:snow?2:.52);
        o.rotateZ(q.angle+age*.48);
        o.scale.set(size,size*.84,1);
        stamp(mist,q.color,q.alpha*Math.min(1,age*10)*q.life*q.life);
      }
    }
    flame.visible=glow.visible=car.boosting||(telemetry.charge??0)>0;
    if(flame.visible){
      const flicker=0.86+Math.random()*0.28,power=car.boosting?1:(telemetry.charge??0)*0.45;
      flame.position.set(p.x-s*2.62,ground+0.62,p.z-c*2.62);
      flame.rotation.y=car.yaw;flame.scale.set(0.62*(0.6+power*0.4),0.62*(0.6+power*0.4),2.5*power*flicker);
      glow.position.copy(flame.position);glow.scale.setScalar(1.25*power*flicker);
      if(car.boosting && activeTier.ambient)for(let i=0;i<14;i++){
        const z=((telemetry.elapsed*29+i*3.7)%10)-5,x=(i%2?1:-1)*(2+i%4);
        o.position.set(p.x+s*z+c*x,ground+0.4+i%3*0.53,p.z+c*z-s*x);
        o.quaternion.copy(camera.quaternion);
        o.rotateZ(Math.atan2(ground+.4+i%3*.53-camera.position.y,-x));
        o.scale.set(.39,.022,1);stamp(fire,perfect?0xffdb63:0xfff9df,.5);
      }
    }
    if(mist.count)opacity.needsUpdate=true;
    for(let i=0;i<clouds.length;i++){
      const mesh=clouds[i];
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;}
    }
    marks.visible=clock.value-lastMark<8;
  }

  return {group,update,dispose(){
    map.dispose();flames.dispose();glow.material.dispose();
    for(const m of clouds)m.dispose();
    for(const m of [mist,fire,marks,flame]){m.material.dispose();m.geometry.dispose();}
  }};
}

export function DrivingEffects(){
  const fx=useMemo(effects,[]);
  useEffect(()=>()=>fx.dispose(),[fx]);
  useFrame(({camera},delta)=>fx.update(camera,delta));
  return <primitive object={fx.group}/>;
}
