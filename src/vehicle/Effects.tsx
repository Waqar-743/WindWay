import {useMemo,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {vehicleFrame as car} from '../game/runtime';
import {useGame} from '../game/store';
import {RIDE_HEIGHT} from '../game/vehiclePhysics';
import {ROAD_WIDTH,TRACK_POINTS,TRACK_SEGMENTS} from '../game/track';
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
  const map=smokeMap();
  const mist=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map,transparent:true,opacity:0.52,depthWrite:false}),64);
  const fire=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({toneMapped:false}),96);
  const trail=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(192*6*3),3).setUsage(T.DynamicDrawUsage);
  trail.setAttribute('position',vertices);trail.setDrawRange(0,0);
  const marks=new T.Mesh(trail,new T.MeshBasicMaterial({side:T.DoubleSide,color:'#171d28',transparent:true,opacity:0.54,depthWrite:false}));
  const flames=flameMap();
  const flame=new T.Mesh(flameShape(),new T.MeshBasicMaterial({map:flames,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending}));
  const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xffa040,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
  flame.visible=glow.visible=false;
  group.add(mist,fire,marks,flame,glow);
  for(const m of group.children)m.frustumCulled=false;
  const pool=Array.from({length:96},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0,color:0,hot:false}));
  const ends=[new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const left=new T.Vector3(),right=new T.Vector3();
  let cursor=0,segment=0,connected=false,timer=0,lastPerfect=false,lastKick=0;
  function stamp(mesh:T.InstancedMesh,color:number){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    o.updateMatrix(); mesh.setColorAt(mesh.count,tint.setHex(color));mesh.setMatrixAt(mesh.count++,o.matrix);
  }
  function update(camera:T.Camera,delta:number){
    const {status,settings,telemetry,selectedMap}=useGame.getState();
    group.visible=settings.effects&&!settings.reducedMotion;
    if(!group.visible||status!=='running')return;
    const dt=Math.min(0.05,delta),p=car.position,s=Math.sin(car.yaw),c=Math.cos(car.yaw);
    const ground=p.y-RIDE_HEIGHT,perfect=telemetry.launch==='perfect';
    const wet=selectedMap==='jungle',snow=selectedMap==='snow';
    const frame=TRACK_POINTS[Math.min(TRACK_SEGMENTS-1,Math.floor(telemetry.progress*TRACK_SEGMENTS))];
    const grass=frame && Math.abs((p.x-frame.point.x)*frame.right.x+(p.z-frame.point.z)*frame.right.z)>ROAD_WIDTH/2;
    const skidding=car.drifting&&car.grounded&&Math.abs(car.speed)>5;
    const burst=perfect&&!lastPerfect,contact=car.shake>0.19&&car.shake>lastKick;
    lastPerfect=perfect;lastKick=car.shake;
    fire.count=mist.count=0;timer+=dt;
    if(burst||contact){
      for(let i=0;i<(burst?32:14);i++){
        const q=pool[cursor++%pool.length],a=i*2.4;
        q.life=1;q.hot=true;q.color=burst?(i%2?0xffdf58:0xfffce0):0xff9033;
        q.p.set(p.x-s*1.9,ground+0.38,p.z-c*1.9);
        q.v.set(Math.sin(a)*7,Math.random()*4,Math.cos(a)*7);
      }
    }
    if(timer>(activeTier.richMaterials?0.021:0.035)){
      timer=0;
      for(let i=0;i<2;i++){
        const side=i?0.82:-0.82;
        left.set(p.x+c*(side-0.135)-s*2.1,ground+0.046,p.z-s*(side-0.135)-c*2.1);
        right.copy(left);right.x+=c*0.27;right.z-=s*0.27;
        if(car.grounded && Math.abs(car.speed)>5 && (skidding||snow||wet||grass)){
          const q=pool[cursor++%pool.length];
          q.life=1;q.hot=false;q.color=snow?0xeefaff:grass?0xc9b580:wet?0xbfe4ef:0xe9e9e3;
          q.p.lerpVectors(left,right,0.5);q.v.set(c*side,wet?1.65:0.93,-s*side);
        }
        const a=ends[i*2],b=ends[i*2+1];
        if(skidding&&connected&&a.distanceToSquared(left)<25){
          const k=(segment++%192)*6;
          vertices.setXYZ(k,a.x,a.y,a.z);vertices.setXYZ(k+1,b.x,b.y,b.z);vertices.setXYZ(k+2,left.x,left.y,left.z);
          vertices.setXYZ(k+3,left.x,left.y,left.z);vertices.setXYZ(k+4,b.x,b.y,b.z);vertices.setXYZ(k+5,right.x,right.y,right.z);
          vertices.needsUpdate=true;trail.setDrawRange(0,Math.min(segment,192)*6);
        }
        a.copy(left);b.copy(right);
      }
      connected=skidding;
    }
    for(const q of pool){
      if(q.life<=0)continue;
      q.life=Math.max(0,q.life-dt*(q.hot?2.1:1.32));
      q.p.addScaledVector(q.v,dt);o.position.copy(q.p);
      if(q.hot){
        q.v.y-=dt*8;o.rotation.set(0,car.yaw,0);o.scale.set(0.036,0.035,0.29).multiplyScalar(q.life);stamp(fire,q.color);
      }else{
        o.quaternion.copy(camera.quaternion);o.scale.setScalar((2.2-q.life*1.74)*Math.sqrt(q.life));stamp(mist,q.color);
      }
    }
    flame.visible=glow.visible=car.boosting||(telemetry.charge??0)>0;
    if(flame.visible){
      const flicker=0.86+Math.random()*0.28,power=car.boosting?1:(telemetry.charge??0)*0.45;
      flame.position.set(p.x-s*2.62,ground+0.62,p.z-c*2.62);
      flame.rotation.y=car.yaw;flame.scale.set(0.62*(0.6+power*0.4),0.62*(0.6+power*0.4),2.5*power*flicker);
      glow.position.copy(flame.position);glow.scale.setScalar(1.25*power*flicker);
      o.rotation.set(0,car.yaw,0);
      if(car.boosting)for(let i=0;i<14;i++){
        const z=((telemetry.elapsed*29+i*3.7)%10)-5,x=(i%2?1:-1)*(2+i%4);
        o.position.set(p.x+s*z+c*x,ground+0.4+i%3*0.53,p.z+c*z-s*x);
        o.scale.set(0.012,0.014,1.1);stamp(fire,perfect?0xffdb63:0xfff9df);
      }
    }
    for(const mesh of clouds){
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;}
    }
    marks.visible=segment>0;
  }
  const clouds=[mist,fire];
  fire.count=mist.count=0;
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
