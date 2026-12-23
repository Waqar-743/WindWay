import * as T from 'three';
import {trackFrame,roadHalfWidthAt,nearestTrackPoint,seededRandom, TRACK_LENGTH} from '../game/track';
import {Kit,white} from './kit';
import {terrain,height,grid} from './surface';
import {paint} from './paint';
import {lightAt} from './light';

export function stationFrame(){
  const f=trackFrame(.975);
  const point=f.point.clone().addScaledVector(f.right,-29);
  point.y=0;
  return {point,yaw:f.yaw+Math.PI/2}
}
function outpost(k:Kit){
  const {point,yaw}=stationFrame();k.at(point,yaw);
  k.box(0,1,0,13,3,9.6,'#84634b',2);
  k.box(0,4.18,-.66,12.6,3.9,7.8,'#dc9d55',25);
  for(const s of [-1,1]){
    k.box(0,6.5,s*2.83,14.6,.33,6.28,'#265047',25,0,s*.31);
    for(const x of [-4.6,-2,2,4.6])k.box(x,4.2,s*3.99-.66,1.72,1.95,.19,white,28)
  }
  for(const x of [-6,-3,3,6])k.box(x,4,4.68,.24,4.1,.24,'#59402d');
  k.box(0,3.93,3.27,1.65,3.33,.25,'#423a29',25);
  k.box(0,5.65,4.85,6.77,1.44,.19,white,15);
  k.box(0,2.54,4.25,13,.39,2,'#67422e');
  for(let j=0;j<7;j++)k.box(0,2.39-j*.27,5.42+j*.33,3.1,.31,.53,'#b78f63',25)
}
function falls(k:Kit){
  const r=seededRandom(72);
  k.at(new T.Vector3(160,-1,0));
  for(let j=0;j<54;j++){
    const z=r()*55-27,h=25+r()*9-Math.abs(z)*.36;
    k.box(-5+r()*8,h*.42,z,12,h*1.42,8+r()*11,j%3?'#a3b4bb':'#93b08c',27,r(),0,.1,'rock');
    k.card(3,h*.84,z,9,7,31,1.57)
  }
  const water=paint(256,256,c=>{
    c.fillStyle='#88d8ce';c.fillRect(0,0,256,256);
    for(let i=0;i<450;i++){c.fillStyle=i%2?'#efffff66':'#ffffff39';c.fillRect(r()*256,r()*256,1+r()*5,8+r()*90)}
  });
  const material=new T.MeshStandardMaterial({map:water,side:T.DoubleSide,roughness:.18});
  material.onBeforeCompile=s=>{
    s.uniforms.time=k.breeze;
    s.vertexShader='uniform float time;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv.y+=time*.88;')
  }
  k.add(new T.Mesh(grid(38,20,(i,j)=>{
    const t=j/20;
    return [160+16*t+.48*Math.sin(i*2.1),24-25*t*t,i*.38-7.2,i/16,-t*t*3]
  }),material));
  for(let j=0;j<35;j++)k.box(16+r()*4,1+r(),r()*16-8,4,1+r()*2,3,'#d9fff6',0,r(),0,0,'rock')
}
function animals(k:Kit){
  // All animals share a single draw, with local motions encoded per body part.
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshLambertMaterial(),96);
  const obj=new T.Object3D(),motion=new Float32Array(96*2);let i=0;
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,c:string,roll=0,sway=0,phase=0){
    obj.position.copy(k.point(x,y,z));obj.scale.set(w,h,d);obj.rotation.set(0,0,roll);obj.updateMatrix();
    motion[i*2]=sway;motion[i*2+1]=phase;mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i++,new T.Color(c))
  }
  mesh.geometry.setAttribute('motion',new T.InstancedBufferAttribute(motion,2));
  mesh.material.onBeforeCompile=s=>{
    s.uniforms.time=k.breeze;
    s.vertexShader='uniform float time;attribute vec2 motion;\n'+s.vertexShader.replace('#include <project_vertex>',`
    vec4 part=instanceMatrix*vec4(transformed,1.);
    part.x+=motion.x*sin(time*1.8+motion.y);
    part.y+=motion.x*cos(time*1.8+motion.y)*.45;
    vec4 mvPosition=modelViewMatrix*part;gl_Position=projectionMatrix*mvPosition;`)
  }
  const grey='#837c75',dark='#272729';
  k.at(new T.Vector3(107,-1,-12));
  oval(0,2.4,0,2.16,1.66,1.3,grey);
  for(const s of [-1,1]){
    for(const x of [-1.19,1.18])oval(x,1,s*.73,.47,1.48,.46,'#736f69');
    oval(1.35,2.93,s*.84,.95,1.26,.36,'#686260',.24,.1);
    oval(2.52,3.1,s*.5,.098,.098,.098,dark);
    oval(2.86,2.12,s*.45,.66,.09,.1,'#ffecca',-.32)
  }
  oval(1.94,2.84,0,.97,1.13,.93,grey);
  for(let j=0;j<7;j++)oval(2.63+j*.095,2.67-j*.35,0,.36-.026*j,.48,.34-.02*j,grey,.2,j*.043);
  for(const t of [.057,.367,.65,.916]){
    const f=trackFrame(t),p=f.point.clone().addScaledVector(f.right,12);
    k.at(p);k.box(0,4,0,.51,9,.51,'#614536',25,0,0,0,'trunk');
    k.box(0,4.47,0,4,.21,.25,'#614536');k.card(0,8,0,7,6,35);
    oval(-1.23,5,0,.34,.5,.34,dark,.27);
    oval(-1,5.15,.14,.2,.31,.24,'#ffeeae');
    oval(-.99,5.43,0,.32,.31,.31,dark,0,.04);
    oval(-.45,5.43,0,.52,.17,.14,'#ffa624',-.12,.04);
    oval(-.03,5.38,0,.13,.14,.13,'#342e2c',0,.04);
    oval(-1.61,4.74,0,.49,.09,.125,dark,.53);
    const fur='#633a21';
    oval(1.18,5,0,.4,.58,.38,fur);
    oval(1.19,5.55,0,.41,.38,.33,fur,0,.05);
    oval(1.19,5.5,.2,.31,.26,.19,'#ecb77d',0,.05);
    for(const s of [-1,1]){
      oval(1.19+s*.29,4.86,.15,.126,.48,.14,fur,s*.29);
      oval(1.19+s*.38,5.56,0,.14,.15,.12,fur,0,.05);
      oval(1.19+s*.12,5.56,.369,.043,.054,.032,dark,0,.05)
    }
    for(let j=0;j<5;j++)oval(1.49+.28*Math.sin(j*.8),4.66-j*.26,-.16,.078,.24,.08,fur,.62*Math.cos(j*.8),j*.045,j*.12)
  }
  mesh.count=i;k.add(mesh)
}
export function jungle(k:Kit,dense:boolean,ambient:boolean){
  terrain(k,false,true);outpost(k);falls(k);animals(k);
  const station=stationFrame(),r=seededRandom(307);
  const ruin=trackFrame(.417),site=ruin.point.clone().addScaledVector(ruin.right,-21);
  k.at(site,ruin.yaw+Math.PI/2);
  for(let i=0;i<6;i++)k.box(0,i*.51-1,0,22-i,1,14-i,'#908564',2);
  for(let i=-2;i<=2;i++){
    const h=i===-2?3:7;
    k.box(i*3.8,h*.5+2,0,2.3,h,2.3,'#817f62',2);
    k.box(i*3.8,h+2,0,3,.78,3,'#637045',2);
    k.card(i*3.8,h+2.76,0,3,2,30)
  }
  k.box(1.9,10,0,15,1.4,3,'#888163',2);
  for(let i=0;i<1580;i++){
    const t=r(),f=trackFrame(t),side=r()<.5?-1:1,d=roadHalfWidthAt(t)+4.5+57*r()**1.9;
    const p=f.point.clone().addScaledVector(f.right,side*d),n=nearestTrackPoint(p.x,p.z);
    if(Math.abs(p.z)<30||p.distanceToSquared(station.point)<196||p.distanceToSquared(site)<176||n.distance<roadHalfWidthAt(n.progress)+4)continue;
    p.y=height(p.x,p.z,false,n)-.56;
    k.at(p,f.yaw);const h=13+r()*16;
    if(i%4===0){
      k.tree(0,-.3,0,h*.72,true)
    }else{
      k.tree(0,-.4,0,h,false);
      if(d<22){
        k.card(-side*2.4,1.3,.6,4.4,3.1,30,.4);
        for(let j=0;j<3;j++)k.box(-side*(2+r()*2),h*.5,j*.42,.028,3+r()*6,.028,'#5d6240',0,0,0,r()*.16)
      }
    }
  }
  for(let i=0;i<TRACK_LENGTH*(dense?2:1.25);i++){
    const t=r(),f=trackFrame(t),s=r()<.5?-1:1,d=roadHalfWidthAt(t)+2+r()*6;
    const p=f.point.clone().addScaledVector(f.right,d*s);
    if(Math.abs(p.z)<35)continue;
    k.at(p,f.yaw);const h=1+r()*3;
    k.card(0,h*.44-.25,0,h*1.63,h,i%2?31:30,r()*3);
    k.card(-s*1,.54,0,2.6,1.56,18,r()*3)
  }
  if(ambient){
    const shaft=paint(128,256,c=>{
      let glow=.5;
      for(let x=0;x<128;x++){
        glow+=(r()-glow)*.09;
        const g=c.createLinearGradient(0,0,0,256),a=.17*Math.sin(Math.PI*x/128)**2*glow;
        g.addColorStop(0,'rgba(255,240,200,0)');g.addColorStop(.3,'rgba(255,240,200,'+a+')');g.addColorStop(1,'rgba(255,240,200,0)');
        c.fillStyle=g;c.fillRect(x,0,1,256)
      }
    });
    const mat=new T.MeshBasicMaterial({map:shaft,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide});
    const beams=new T.InstancedMesh(new T.PlaneGeometry(),mat,26),obj=new T.Object3D();let shafts=0;
    for(let j=0;j<26;j++){
      const f=trackFrame(j/26);obj.position.copy(f.point);obj.position.y+=10;
      obj.scale.set(5+r()*8,26,1);obj.rotation.set(0,f.yaw,-.54);obj.updateMatrix();
      // Sunbeams only show under a roof of leaves, never in open sky.
      if(lightAt(obj.position).sky<.6)beams.setMatrixAt(shafts++,obj.matrix)
    }beams.count=shafts;k.add(beams)
  }
}
