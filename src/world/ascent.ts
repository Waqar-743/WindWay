import * as T from 'three';
import { trackFrame, TRACK_POINTS, TRACK_SEGMENTS, roadHalfWidthAt, seededRandom, nearestTrackPoint } from '../game/track';
import {SNOW_HURDLES,SNOW_ICE_ZONES} from '../game/snowCourse';
import { Kit,white } from './kit';
import { grid,mountains } from './surface';
import { paint,grain } from './paint';
const orange='#ff5315', iron='#34445b';
const {smoothstep,lerp}=T.MathUtils;

// Sample the whole slope in world space so consecutive bends share one hillside.
function massif(k:Kit){
  const tex=paint(256,256,c=>{
    c.fillStyle='#f8fbff'; c.fillRect(0,0,256,256);grain(c,39)
  });
  const mat=new T.MeshLambertMaterial({map:tex,side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float incline=abs((vec4(normalize(vNormal),0.)*viewMatrix).y);
    float seam=sin(vMapUv.y*5.+vMapUv.x*2.)*.08+texture2D(map,vMapUv*.21).r*.32;
    diffuseColor.rgb*=mix(vec3(.16,.19,.26),vec3(1.),smoothstep(.82,1.12,incline+seam));`)
  }
  function place(g:T.BufferGeometry){
    const m=new T.Mesh(g,mat);m.receiveShadow=true;g.computeBoundingSphere();m.userData.cell=g.boundingSphere;k.add(m)
  }
  for(let a=-3;a<3;a++)for(let b=-6;b<4;b++){
    const cx=a*180+90,cz=b*180+90;
    const local=TRACK_POINTS.filter(({point:p})=>Math.abs(cx-p.x)<246&&Math.abs(cz-p.z)<246);
    place(grid(30,30,(i,j)=>{
      const x=cx-90+i*6,z=cz-90+j*6;
      let d=125*125,y=0,delta=0;
      for(const {point:p} of local){
        const dist=(p.x-x)**2+(p.z-z)**2;
        if(dist<d){d=dist;y=p.y;delta=p.z-z}
      }
      d=Math.sqrt(d);
      const rough=8*Math.sin(.077*x+.1*z)+4*Math.sin(.13*x-.29*z)+3*Math.sin(.37*x+.17*z);
      const base=(650-z)*.227-36-180*smoothstep(Math.abs(x),300,490)-240*smoothstep(-z,904,1070);
      const cliff=smoothstep(d,16,40)*Math.tanh(delta/12)*(17+rough*.53);
      const h=lerp(y-1.03+cliff,base+rough*1.6,smoothstep(d,38,120));
      return [x,h,z,x/9,z/9,.86,.92,1]
    }))
  }
  for(const side of [-1,1]){
    place(grid(5,TRACK_SEGMENTS,(i,j)=>{
      const {point,right}=TRACK_POINTS[j],d=[0,.75,1.6,3,6,9][i];
      const p=point.clone().addScaledVector(right,side*(roadHalfWidthAt(j/TRACK_SEGMENTS)+d));
      const h=[0,.21,.53,.38,-.15,-2.9][i]+Math.sin(j*.85)*Math.min(.2,d*.1);
      return [p.x,p.y+h,p.z,p.x/5,p.z/5,i===0?.45:.95,i===0?.61:.98,1]
    }))
  }
  mountains(k,true);
}

function lodge(k:Kit){
  k.box(0,1,0,10,6,8,'#ae947e',2);
  k.box(0,4.9,0,10.2,3.4,8.2,'#874533',25);
  for(const s of [-1,1]){
    k.box(s*2.4,6.3,0,5.4,2.2,8,'#8d533a',25,0,0,-s*.44);
    k.box(s*2.95,7.15,0,6.8,.4,10,iron,0,0,0,-s*.44);
    k.box(s*2.95,7.51,0,6.85,.51,10.1,white,0,0,0,-s*.44,'round');
    for(const x of [-3,0,3])k.box(x,4.8,s*4.15,1.5,1.8,.21,white,4);
    k.box(0,3.8,s*4.5,10,.3,1.6,'#442923');
    k.box(0,4.3,s*5.2,10,.65,.15,'#754332',25);
  }
  k.box(3.4,7.55,1,1,3,1,'#ad7d6b',1)
}
export function ascent(k:Kit,dense:boolean){
  massif(k);
  const r=seededRandom(471),lots:T.Vector3[]=[];
  for(let i=0;i<26;i++){
    const t=.009+i*.039,f=trackFrame(t),s=i%2?1:-1,p=f.point.clone().addScaledVector(f.right,17*s);
    if(nearestTrackPoint(p.x,p.z).distance<15)continue;
    lots.push(p);k.at(p,f.yaw-s*Math.PI/2);lodge(k)
  }
  for(let i=0;i<(dense?2400:1500);i++){
    const t=r()*.979,f=trackFrame(t),s=r()>.5?1:-1,d=9+r()**1.5*28;
    const p=f.point.clone().addScaledVector(f.right,d*s);
    if(lots.some(l=>l.distanceToSquared(p)<92))continue;
    const n=nearestTrackPoint(p.x,p.z);
    if(n.distance<9||n.distance>18&&p.z>n.point.z)continue;
    p.y=n.point.y-2+T.MathUtils.smoothstep(n.distance,16,40)*8;
    k.at(p,r()*6).tree(0,0,0,7+10*r(),true,dense&&d<15)
  }
  for(const {position,yaw,halfExtents:[w,h,d]} of SNOW_HURDLES){
    k.at(new T.Vector3(...position),yaw);
    k.box(0,0,0,w*2,h*2,d*2,'#d2e9fb',0,0,0,0,'round');
    k.box(0,.64,0,w*2,.25,d*2,white,0,0,0,0,'round');
    for(const s of [-1,1]){
      k.box(s*w*.79,.45,-d+.13,.14,2.35,.14,orange);
      k.box(s*w*.79,1.22,-d+.13,.15,.18,.15,white);
      k.box(s*w*.79,1.53,-d+.13,.29,.24,.29,orange);
    }
    k.box(0,.13,-d,.98,.68,.05,orange);
    for(const s of [-1,1])k.box(s*.18,.13,-d-.04,.14,.53,.035,white,0,0,0,s*.55)
  }
  for(const [start,end] of SNOW_ICE_ZONES)for(const s of [-1,1]){
    for(let t=start-.005;t<end;t+=.002){
      const f=trackFrame(t);k.at(f.point,f.yaw);
      const x=s*(roadHalfWidthAt(t)+.9);
      k.box(x,1.28,0,.15,2.55,.15,'#13659b');
      k.box(x,2.38,0,.18,.22,.18,white);
      if(t===start-.005){
        k.box(x,2.79,0,1.44,1.44,.12,'#1461a4',0,0,0,.785);
        for(let j=0;j<3;j++)k.box(x,2.79,-.07,.109,1.32,.03,white,0,0,0,j*Math.PI/3)
      }
    }
  }
  for(const t of [.045,.245,.54,.78,.963]){
    const f=trackFrame(t),ends=[-1,1].map(s=>f.point.clone().addScaledVector(f.right,17*s));
    for(const p of ends){
      k.at(p,f.yaw);k.box(0,7,0,.52,21,.52,iron);k.box(0,17.4,0,.75,.55,4,iron)
    }
    const a=ends[0].clone(),b=ends[1].clone();
    a.y+=17;b.y+=17;k.beam(a,b,.096,iron);
    for(const q of [.29,.75]){
      k.at(a.clone().lerp(b,q),f.yaw);
      k.box(0,-1.3,0,.14,2.6,.14,iron);
      k.box(0,-3,0,2.6,2.43,2.23,'#d53e29',0,0,0,0,'round');
      k.box(0,-2.72,0,2.64,1.19,2.25,'#39546a',28);
      k.box(0,-1.79,0,2.7,.17,2.3,white)
    }
  }
  const finish=trackFrame(.99);
  k.at(finish.point,finish.yaw);
  for(const s of [-1,1]){
    k.box(s*6,3.5,0,.81,7,1,orange);
    for(let j=0;j<12;j++){
      const t=.977+.00175*j,f=trackFrame(t);
      k.at(f.point,f.yaw);k.box(7*s,3,0,.09,6,.09,iron);
      k.box(7*s,5.35,.91,.075,1.27,1.8,j%2?orange:white,j%2?0:26)
    }
    k.at(finish.point,finish.yaw);
  }
  k.box(0,7,0,13,1.9,.8,white,26);
  k.box(0,7,-.42,7,1.94,.1,white,15,Math.PI);
  const dust=new T.BufferGeometry(),p=[];
  for(let i=0;i<(dense?1900:980);i++)p.push(r()*90,r()*25,r()*90);
  dust.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const mat=new T.PointsMaterial({size:.059,transparent:true,opacity:.72,depthWrite:false});
  mat.onBeforeCompile=s=>{
    s.uniforms.time=k.breeze;
    s.vertexShader='uniform float time;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    vec3 span=vec3(90.,25.,90.);
    vec3 transformed=cameraPosition+mod(position-cameraPosition+vec3(time*7.,sin(position.z+time)-time,1.9*time),span)-span*.5;`)
  }
  const cloud=new T.Points(dust,mat);cloud.frustumCulled=false;k.add(cloud)
}
