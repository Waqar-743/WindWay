import * as T from 'three';

const { sin, cos, PI, acos, atan2 } = Math;
const ink = '#151e32', rubber = '#080f1c', ivory = '#fff6df', steel = '#8393a8';
export function ease(t:number) {
  t = Math.min(1, Math.max(0,t));
  return t*t*(3-2*t);
}

// Profiles are measured in mm above the sole. The final two fields are the
// fore/aft displacement and the blend into the adjacent joint.
type Ring = [number,number,number,string?,number?,number?];

// Seconds from the cut to the sidepod, then car-local coordinates in metres.
// Repeated positions give us a stationary contact while the pelvis moves.
type Keys = [number,number,number,number][];
function sample(keys:Keys,t:number,out:T.Vector3) {
  let i=1;
  while(i<keys.length-1 && t>keys[i][0])i++;
  const a=keys[i-1], b=keys[i], u=ease((t-a[0])/(b[0]-a[0]));
  return out.set(a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,a[3]+(b[3]-a[3])*u);
}
const pelvis:Keys=[
  [0,-1.15,.93,.05],[.5,-.99,.86,.035],[1.22,-.58,1.31,.02],
  [1.69,-.26,1.39,-.045],[2.16,-.035,1.16,-.07],[2.8,0,.19,.19],
  [2.94,0,.155,.19],[3.12,0,.17,.19],
];
const leading:Keys=[
  [0,-1.12,.09,.18],[.19,-1.12,.09,.18],[.58,-.85,.82,.18],
  [.83,-.52,.77,.12],[1.29,-.52,.77,.12],[1.55,-.36,1.19,.08],
  [1.81,-.07,1.14,-.045],[2.15,-.065,.42,-.02],[2.6,-.065,.28,.47],
];
const trailing:Keys=[
  [0,-1.19,.09,-.12],[.8,-1.19,.09,-.12],[1.16,-1,.54,-.12],
  [1.47,-.66,.79,-.11],[1.68,-.61,.79,-.11],[1.95,-.35,1.14,-.08],
  [2.17,.062,1.05,.02],[2.48,.065,.35,.12],[2.8,.065,.26,.5],
];

export function driver(suit:string, helmet:string, detail:boolean) {
  const root = new T.Group(), bones:T.Bone[]=[];
  function joint(parent:T.Bone|null,x:number,y:number) {
    const b=new T.Bone();
    b.position.set(x,y,0);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const hip=joint(null,0,.94), chest=joint(hip,0,.16), head=joint(chest,0,.46);
  const xyz:number[]=[], colors:number[]=[], indices:number[]=[], weights:number[]=[], faces:number[]=[];
  const color=new T.Color();
  function loft(b:T.Bone,x:number,rows:Ring[],next=b,segments=detail?20:10, stripe=false) {
    const start=xyz.length/3;
    let fabric=suit;
    const tailored:Ring[]=[];
    for(const ring of rows){
      const last=tailored[tailored.length-1];
      if(last && ring[3] && ring[3]!==fabric && ring[0]-last[0]>8){
        tailored.push([ring[0]-2,ring[1],ring[2],fabric,ring[4],ring[5]]);
      }
      tailored.push(ring);
      if(ring[3])fabric=ring[3];
    }
    fabric=suit;
    tailored.forEach(([y,w,d,c,z=0,blend=0],row)=>{
      if(c) fabric=c;
      for(let i=0;i<segments;i++){
        const a=i*PI*2/segments;
        xyz.push((x+w*sin(a))*.001,y*.001,(z+d*cos(a))*.001);
        const side=x?Math.sign(x)*sin(a):Math.abs(sin(a));
        color.set(stripe && fabric===suit && side>.87 ? side>.98 ? ivory : ink : fabric);
        colors.push(color.r,color.g,color.b);
        indices.push(bones.indexOf(b),bones.indexOf(next),0,0);
        weights.push(1-blend,blend,0,0);
        const j=start+row*segments+i,k=start+row*segments+(i+1)%segments;
        if(row)faces.push(j-segments,k-segments,j,k-segments,k,j);
      }
    });
  }
  loft(hip,0,[[866,1,1,suit],[890,148,99],[940,178,127],[999,168,118,suit],[1020,163,113],
    [1022,169,119,ink],[1065,164,115,ink,0,.23],[1068,158,111,ivory,0,.25],
    [1073,158,112,suit,0,.27],[1092,165,117,suit,0,.4],[1104,157,111,suit,0,.5],
    [1130,163,116,suit,0,.7],[1210,179,121,suit,3,1],[1320,204,137,suit,7,1],
    [1355,212,135,suit,6,1],[1358,212,135,ivory,6,1],[1374,212,132,ivory,5,1],
    [1376,212,131,ink,5,1],[1420,215,117,ink,0,1],[1444,205,105,suit,0,1],[1470,145,93,suit,0,1],[1489,70,65,suit,0,1]],chest,28,true);
  loft(chest,0,[[1462,104,98,ink],[1511,102,95],[1514,103,96,ivory],[1521,102,95],[1523,89,83,ink],[1590,80,75]]);
  // Storm flap, clasp, embroidered bars and an offset chest patch.
  loft(chest,0,[[1115,5,3,ink,114],[1210,5,4,ink,125],[1320,5,4,ink,144],[1355,5,4,ink,141],[1420,5,4,ink,117]]);
  loft(hip,0,[[1026,31,8,steel,118],[1060,31,8,steel,115]]);
  for(let i=0;i<3;i++)loft(chest,-67,[[1280+i*15,42-i*8,7,ivory,137],[1289+i*15,42-i*8,7,ivory,138]]);
  loft(chest,82,[[1275,30,9,ink,128],[1324,34,10,ink,130],[1326,33,9,ivory,130],[1334,33,9,ivory,130]]);
  const limbs=[-1,1].map(s=>{
    const leg=joint(hip,s*.092,0), shin=joint(leg,0,-.435), boot=joint(shin,0,-.425);
    const arm=joint(chest,s*.219,.307), elbow=joint(arm,0,-.316), hand=joint(elbow,0,-.267);
    const legStart=faces.length;
    loft(shin,s*92,[[134,52,57,ink],[197,57,61],[225,55,59,suit],[245,60,65],[338,75,83,suit,-9],[390,75,79],[451,67,70,ink],[505,74,79,ink,5,.5],[556,78,83,suit,5,1],[640,88,94,suit,4,1],[804,99,109,suit,0,1],[918,93,114,suit,0,1],[960,78,98,suit,0,1]],leg,16,true);
    loft(boot,s*92,[[1,1,2,rubber,54],[2,59,140,rubber,54],[20,62,145,rubber,54],[23,62,145,ivory,54],[30,62,144,ivory,54],[32,62,143,ink,54],[62,61,139,ink,53],[78,60,123,ink,41],[114,58,81,ink,3],[150,60,67,suit],[178,60,66,suit],[180,60,65,ink],[194,58,64]]);
    // Retain the thigh above the cockpit rim when the boot and calf disappear.
    const thigh=faces.splice(legStart+7*16*6);
    const legFaces=faces.splice(legStart);
    loft(elbow,s*219,[[817,39,42,ink],[867,46,48],[932,61,64,suit],[995,64,65],[1054,57,60],[1089,59,62,ink,0,.5],[1133,64,65,suit,0,1],[1210,73,77,suit,0,1],[1304,73,77,suit,0,1],[1306,73,77,ivory,0,1],[1323,73,77,ivory,0,1],[1325,74,78,ink,0,1],[1398,80,84,ink,0,1],[1440,69,73,suit,0,1],[1461,47,55,suit,0,1],[1474,2,2,suit,0,1]],arm,16,true);
    loft(hand,s*219,[[719,26,43,rubber],[740,37,52,ink],[786,39,50,ink],[811,43,48,suit],[828,45,49],[830,48,50,ivory],[840,49,51],[843,50,52,ink],[884,59,61],[886,59,61,ivory],[894,60,62],[896,49,53,ink]]);
    for(let i=0;i<4;i++){
      const y=660+Math.abs(i-2)*9,z=i*23-34;
      loft(hand,s*219,[[y,2,3,rubber,z],[y+6,14,11,rubber,z],[y+28,17,12,ink,z],[715,18,12,ink,z],[721,18,12,suit,z],[730,17,12,suit,z],[750,14,11,ink,z]],hand,8);
    }
    loft(hand,s*202,[[693,3,4,ink,61],[706,15,16,ink,60],[753,21,20,suit,45],[781,12,10,ink,34]],hand,10);
    return {s,leg,shin,boot,arm,elbow,hand,legFaces,thigh};
  });
  loft(head,0,[[1516,78,94,rubber,15],[1523,119,142,rubber,21],[1534,126,151,helmet,23],
    [1559,130,155,helmet,23],[1561,130,155,ivory,23],[1573,131,156,ivory,22],
    [1576,132,155,ink,21],[1590,134,154,ink,20],[1592,136,154,rubber,17],
    [1662,139,153,rubber,7],[1681,139,151,rubber,6],[1683,140,151,ivory,6],
    [1699,138,148,ivory,5],[1701,138,147,helmet,5],[1737,127,134,helmet,2],
    [1766,106,113],[1787,78,84],[1799,48,53],[1804,1,1]],head,detail?56:20);
  for(const s of [-1,1]){
    loft(head,s*29,[[1539,12,5,rubber,174],[1548,16,6,rubber,175],[1554,17,6,rubber,175]]);
    loft(head,s*137,[[1611,4,6,ink,15],[1624,9,22,ink,15],[1646,9,22,ink,15],[1658,4,6,ink,15]]);
    loft(head,s*144,[[1626,5,7,steel,15],[1642,5,7,steel,15]]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const torsoCount=faces.length;
  faces.push(...limbs[0].thigh,...limbs[1].thigh);
  const thighCount=faces.length;
  faces.push(...limbs[1].legFaces,...limbs[0].legFaces);
  geo.setIndex(faces);geo.computeVertexNormals();
  const skin=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.57}));
  // Fixed animation envelope avoids per-frame skinned bounds computation.
  skin.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.38);
  skin.castShadow=true;
  skin.add(hip);skin.bind(new T.Skeleton(bones));root.add(skin);
  const visor=new T.Mesh(new T.SphereGeometry(1,detail?48:18,10,.07,PI-.14,1.18,.72),
    new T.MeshPhongMaterial({color:'#67bdec',specular:'#ffedd4',shininess:55,reflectivity:.82,side:T.DoubleSide}));
  visor.scale.set(.145,.144,.172);visor.position.set(0,.074,.014);head.add(visor);
  const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:'#171426',transparent:true,opacity:.38,depthWrite:false}));
  shadow.rotation.x=-PI/2;shadow.scale.set(.34,.47,1);shadow.position.y=.012;root.add(shadow);

  function pose(t:number,distance=0,walk=0,reach=0,close=1,cheer=0,turn=0){
    const beat=distance/.58, swing=cos(PI*beat), breath=sin(t*2.7);
    const sway=.038*sin(PI*beat)*walk+.012*breath*(1-walk);
    const height=.934-.049*walk*(.5+.5*cos(2*PI*beat))-.022*cheer*(1+sin(t*5));
    hip.position.set(sway,height,0);
    hip.rotation.y=-.108*swing*walk;
    chest.rotation.set(.045+.018*breath,.22*swing*walk+turn*.45,-sway*.7);
    chest.position.y=.16+.005*breath;
    head.rotation.set(.024*breath+.1*reach-.16*cheer,turn*.55-.119*swing*walk+.07*sin(t*1.5),sway*.4);
    visor.rotation.x=-.35*(1-close);
    for(let i=0;i<2;i++){
      const {s,leg,shin,boot,arm,elbow,hand}=limbs[i];
      // Each support foot holds one world coordinate. Swing returns it
      // two strides ahead, with separate toe-off and heel-strike angles.
      const phase=(beat+i)%2, u=Math.max(0,phase-1);
      const dz=(.29-phase*.58+1.16*ease(u))*walk+s*.055*(1-walk)+s*.092*sin(hip.rotation.y);
      const dy=height-.08-.128*sin(PI*u)**2*walk;
      const dx=s*(.055*(1-walk)) - sway;
      const length=Math.min(.86,Math.hypot(dx,dy,dz));
      const bend=acos((length*length-.435**2-.425**2)/(2*.435*.425));
      leg.rotation.set(-atan2(dz,dy)-atan2(.425*sin(bend),.435+.425*cos(bend)),-hip.rotation.y,atan2(dx,dy),'YZX');
      shin.rotation.x=bend;
      boot.rotation.set(-leg.rotation.x-bend+.33*sin(2*PI*u)*walk,s*.09,-leg.rotation.z);
      const action=s===1?reach:0;
      const wave=sin(t*5+s*.56);
      arm.rotation.set((.12+s*.43*swing*walk)*(1-action-cheer)-action*(1.15-.14*close)-cheer*(2.49+.16*wave),-s*(action*.38+cheer*.13),s*(.125+.06*walk+.16*action-.69*cheer),'ZXY');
      elbow.rotation.x=-.31-.12*walk*(1+s*swing)-1.84*action-cheer*(.28+.17*wave);
      hand.rotation.set(-.1-.13*action,s*(.15+action*.89),s*.04);
    }
  }
  // Solve a two-link chain in car space. The pole chooses the side of the
  // elbow/knee. Convert the resulting orientations back into bone space.
  const down=new T.Vector3(0,-1,0), goal=new T.Vector3(), pole=new T.Vector3();
  const axis=new T.Vector3(), upper=new T.Vector3(), lower=new T.Vector3();
  const qa=new T.Quaternion(), qb=new T.Quaternion(), inv=new T.Quaternion();
  const shoulder=new T.Vector3(), chestQ=new T.Quaternion(), rest=new T.Vector3();
  const orientation=new T.Euler(0,0,0,'YXZ');
  function solve(a:T.Bone,b:T.Bone,end:T.Bone,parent:T.Quaternion,base:T.Vector3){
    const l1=-b.position.y,l2=-end.position.y;
    axis.copy(a.position).applyQuaternion(parent).add(base).sub(goal).negate();
    const d=Math.min(axis.length(),l1+l2-.0001);
    axis.normalize();
    const along=(d*d+l1*l1-l2*l2)/(2*d);
    pole.addScaledVector(axis,-axis.dot(pole)).normalize();
    upper.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-along*along)));
    lower.copy(axis).multiplyScalar(d).sub(upper);
    qa.setFromUnitVectors(down,upper.normalize());
    qb.setFromUnitVectors(down,lower.normalize());
    a.quaternion.copy(inv.copy(parent).invert()).multiply(qa);
    b.quaternion.copy(qa.invert()).multiply(qb);
    end.quaternion.copy(qb.invert()).multiply(inv.setFromEuler(orientation));
  }
  function climb(t:number,arrow:boolean,shake:number){
    const dz=arrow?.13:0, turn=ease((t-1.1)/1.17), sit=ease((t-2.15)/.72);
    const face=1.57*(1-turn), lean=.22+.85*ease(t/.5)-.42*ease((t-.78)/.53)-1.06*sit;
    root.rotation.y=0;root.position.set(0,shake,0);
    shadow.visible=t<1.16;
    shadow.position.set(-1.14,.025,0);
    shadow.material.opacity=.38*(1-ease((t-.73)/.43));
    sample(pelvis,t,hip.position);
    hip.position.z+=dz*(.45+.55*turn);
    hip.rotation.set(0,face,0);
    chest.position.y=.16;
    chest.rotation.set(lean,0,0);
    chestQ.copy(hip.quaternion).multiply(chest.quaternion);
    shoulder.copy(chest.position).applyQuaternion(hip.quaternion).add(hip.position);
    const glance=ease((t-2.89)/.45)-ease((t-3.5)/.6);
    head.rotation.set(.39*(1-sit)-lean+.085*sin(8*t)*glance,-.58*glance-.22*turn*(1-sit),.06*glance);
    visor.rotation.x=0;
    geo.setDrawRange(0,t<2.14?Infinity:t<2.38?thighCount+limbs[1].legFaces.length:t<2.55?thighCount:torsoCount);
    for(let i=0;i<2;i++){
      const {s,leg,shin,boot,arm,elbow,hand}=limbs[i];
      if(t<2.55){
        sample(i?trailing:leading,t,goal);
        goal.z+=dz*(.45+.55*turn);
        pole.set(sin(face)+s*.37*cos(face),.21,cos(face)-s*.37*sin(face));
        orientation.set(0,face*(1-ease((t-(i?1.62:1.25))/.48)),0);
        solve(leg,shin,boot,hip.quaternion,hip.position);
        const fold=ease((t-(i?2.28:2.03))/.18);
        leg.quaternion.slerp(inv.setFromEuler(orientation.set(-.19,0,0)),fold);
        shin.quaternion.slerp(inv.identity(),fold);
      }
      const grip=ease((t-(i?.06:0))/.51), wheel=ease((t-(i?2.29:2.21))/.49);
      const tuck=ease((t-2.22)/.25);
      arm.position.x=s*(.219-.07*tuck);
      goal.set(-.94,.86,-s*.25).lerp(rest.set(i?-.31:-.225,1.035,i?-.08:.15),grip);
      goal.x+=(i?.56:-.025)*turn*grip;
      if(i)goal.z+=.21*turn;
      goal.y+=.14*sin(PI*turn)+.09*sin(PI*wheel);
      // Clear the raised knee, then fold the arms forward inside the halo.
      const release=ease((t-1.07)/.32)-ease((t-1.81)/.36);
      if(!i){
        goal.z+=.27*release;
        goal.x-=.15*release;
        goal.y+=.38*release;
      }
      goal.x-=s*.105*sin(PI*wheel);
      goal.z-=.065*sin(PI*wheel);
      const steer=t>3.1?.25*sin((t-3.1)*4.2):0;
      goal.lerp(rest.set(s*.13*cos(steer),.66+s*.13*sin(steer),.235),wheel);
      goal.z+=dz;
      pole.set(s*cos(face)*(1.2-1.23*tuck),-.45-tuck,-sin(face)*s-.16);
      orientation.set(-.65-wheel*.7+.85*sin(PI*wheel),face,s*.28);
      solve(arm,elbow,hand,chestQ,shoulder);
    }
  }
  return {root,pose,climb,visor,dispose(){
    skin.skeleton.dispose();
    for(const mesh of [skin,visor,shadow]){mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
