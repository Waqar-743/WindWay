import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier as simplify } from 'meshoptimizer';
import { Matrix4, Matrix3, Vector3 } from 'three';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const models = [
  ['mclaren-mcl38', 'f1_2024_mclaren_mcl38.glb'],
  ['mercedes-w14', 'f1_2023_mercedes_amg_w14_e_performance_s1.glb'],
];
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, simplify.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const skip = /decal|number|sponsor|steer|^sw_|carbon4|led|lcd|indicator|alpha|tag_drs|cockpit_metal_dark|glass/i;

for (const [id, file] of models) {
  const src = (await io.read(resolve(root, 'img/3d-Model', file))).getRoot();
  const {min,max} = getBounds(src.listScenes()[0]);
  const center = new Vector3(0,min[1],(max[2]+min[2])/2);
  const scale = 5.8/(max[2]-min[2]);
  const wheels = new Map();
  for (const n of src.listNodes()) {
    const match = n.getName().match(/^WHEEL_(LF|RF|LR|RR)_/);
    if (match) wheels.set(n,match[1]);
  }
  if (wheels.size !== 4) throw Error('Missing wheel pivots');
  for (const race of [false,true]) {
    const doc = new Document(), scene = doc.createScene();
    doc.getRoot().getAsset().extras = src.getAsset().extras;
    doc.getRoot().setExtras(src.getExtras());
    const buffer = doc.createBuffer();
    const groups = new Map();
    for (const node of src.listNodes()) {
      let parent = node;
      while (parent && !wheels.has(parent)) parent = parent.getParentNode();
      if (parent && wheels.get(parent)!=='LF') continue;
      for (const p of node.getMesh()?.listPrimitives()??[]) {
        const name = p.getMaterial().getName();
        if (skip.test(name)) continue;
        const key = parent ? 'rubber' : /paint|halo|tcam/i.test(name) ? 'paint' : 'carbon';
        if (!groups.has(key)) groups.set(key,{positions:[],normals:[],indices:[]});
        const {positions,normals,indices} = groups.get(key);
        const pos = p.getAttribute('POSITION').getArray(), norm = p.getAttribute('NORMAL').getArray();
        const matrix = new Matrix4().fromArray(node.getWorldMatrix());
        const normal = new Matrix3().getNormalMatrix(matrix);
        const offset = parent ? new Vector3().fromArray(parent.getWorldTranslation()) : center;
        const v = new Vector3(), base = positions.length/3;
        for(let i=0;i<pos.length;i+=3){
          v.fromArray(pos,i).applyMatrix4(matrix).sub(offset).multiplyScalar(scale);
          positions.push(v.x,v.y,v.z);
          v.fromArray(norm,i).applyNormalMatrix(normal);
          normals.push(v.x,v.y,v.z);
        }
        for(const i of p.getIndices().getArray()) indices.push(i+base);
      }
    }
    for(const [key,{positions,normals,indices}] of groups){
      const target = (race ? {paint:3600,carbon:6500,rubber:740} : {paint:14500,carbon:30000,rubber:2400})[key];
      const points = new Float32Array(positions);
      const [idx] = simplify.simplify(new Uint32Array(indices),points,3,target*3,0.15,['Permissive','Prune']);
      const [remap,count] = simplify.compactMesh(idx);
      const attribute = data => {
        const result = new Float32Array(count*3);
        for(let i=0;i<remap.length;i++) if(remap[i]<count)
          for(let j=0;j<3;j++) result[remap[i]*3+j]=data[i*3+j];
        return doc.createAccessor().setBuffer(buffer).setType('VEC3').setArray(result);
      };
      const material = doc.createMaterial(key).setExtras({paintable:key==='paint'})
        .setBaseColorFactor(key==='paint'?[1,1,1,1]:[0.025,0.032,0.043,1]);
      const prim = doc.createPrimitive().setAttribute('POSITION',attribute(points)).setAttribute('NORMAL',attribute(normals))
        .setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(new Uint16Array(idx))).setMaterial(material);
      const mesh = doc.createMesh(key).addPrimitive(prim);
      if(key==='rubber'){
        for(const [node,corner] of wheels){
          const pivot = new Vector3().fromArray(node.getWorldTranslation()).sub(center).multiplyScalar(scale);
          const wheel = doc.createNode(corner).setMesh(mesh).setTranslation(pivot.toArray())
            .setExtras({part:'wheel',corner:corner.toLowerCase()});
          if(corner[0]==='R') wheel.setRotation([0,1,0,0]);
          if(corner[1]==='R') wheel.setScale([1.26,1,1]);
          scene.addChild(wheel);
        }
      } else scene.addChild(doc.createNode(key).setMesh(mesh));
    }
    await doc.transform(weld(),meshopt({encoder:MeshoptEncoder,level:'medium'}));
    const bytes=await io.writeBinary(doc);
    const decoded=(await io.readBinary(bytes)).getRoot();
    const triangles=decoded.listNodes().reduce((t,n)=>t+(n.getMesh()?.listPrimitives()[0].getIndices().getCount()??0)/3,0);
    console.log(id,race,bytes.length,triangles,getBounds(decoded.listScenes()[0]));
    if(bytes.length>(race?180000:800000)||triangles>(race?14000:60000)) throw Error('Over budget');
    const output=resolve(root,'public/models',id,race?'race.glb':file);
    await mkdir(dirname(output),{recursive:true});
    await writeFile(output,bytes);
  }
}


