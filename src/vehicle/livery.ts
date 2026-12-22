import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function teamTrim(team: number, paint: string, number: string, headZ: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const cream = '#fff6d9', ink = '#101e30';
  ctx.fillStyle = paint; ctx.fillRect(0,0,1024,256);
  ctx.fillStyle = ink; ctx.fillRect(0,12,1024,104);
  ctx.fillStyle = cream;
  for (let i=0;i<team+2;i++) {
    ctx.save(); ctx.translate(16+i*33,0); ctx.transform(1,0,-0.36,1,40,0);
    ctx.fillRect(0,12,18,104); ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(250,26); ctx.lineTo(330,26); ctx.lineTo(324,80);
  ctx.lineTo(290,104); ctx.lineTo(256,80); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ink; ctx.font = '900 57px Arial'; ctx.fillText('W',263,79);
  ctx.fillStyle = cream; ctx.font = 'italic 900 88px Arial'; ctx.fillText('WINDWAY',350,96,432);
  ctx.fillRect(815,12,162,104);
  ctx.fillStyle = ink; ctx.font = 'italic 900 104px Arial'; ctx.fillText(number,834,102);
  ctx.fillStyle = cream; ctx.fillRect(0,132,1024,124);
  ctx.fillStyle = paint; ctx.fillRect(0,148,1024,18);
  ctx.fillStyle = ink; ctx.fillRect(0,176,1024,41);
  ctx.fillStyle = '#5698ae'; ctx.fillRect(0,179,1024,8);
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const foil = new T.PlaneGeometry(1.24+team*0.045,0.193,16,1);
  const {position,uv} = foil.attributes;
  for(let i=0;i<position.count;i++){
    const x = position.getX(i), y = position.getY(i), edge = Math.abs(x)*1.4;
    position.setXYZ(i,-x,0.895+y+edge**(team+1)*(team-1)*0.035,-2.92-y*0.65+edge*edge*0.07);
    uv.setY(i,0.5+uv.getY(i)*0.5);
  }
  foil.computeVertexNormals();
  const lamp = new T.PlaneGeometry(.14,.21).translate(0,.45,-2.94);
  for(let i=0;i<4;i++) lamp.attributes.uv.setX(i,2+lamp.attributes.uv.getX(i));
  const head = new T.SphereGeometry(.14,24,16).scale(1,1.05,1.13).translate(0,.84,headZ);
  const coords = head.attributes.uv;
  for(let i=0;i<coords.count;i++) coords.setY(i,coords.getY(i)*0.48);
  // Keep the helmet last so the driver can take its place during the film.
  const emptyCount = foil.index!.count + lamp.index!.count;
  const geometry = mergeGeometries([foil,lamp,head]);
  foil.dispose(); lamp.dispose(); head.dispose();
  const material = new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
  const pulse = {value:0};
  material.onBeforeCompile = shader => {
    shader.uniforms.pulse = pulse;
    shader.fragmentShader = 'uniform float pulse;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (vMapUv.x>1.5) {
        if (pulse<0.) discard;
        vec2 led = fract(vMapUv*vec2(3.,5.))-.5;
        diffuseColor.rgb = vec3(.2,.003,.001) + vec3(1.,.14,.05)*pulse*(1.-smoothstep(.28,.5,length(led)));
      }
    `);
  };
  return { mesh:new T.Mesh(geometry, material), emptyCount, pulse };
}

// Both shaders use the quantized, normalized local coordinates of the GLB.
export function lacquer(paint: string, team: number, rich: boolean) {
  const props = { color:paint, roughness:0.255, metalness:0.34, envMapIntensity:1.12, emissive:paint, emissiveIntensity:0.13 };
  const material = rich ? new T.MeshPhysicalMaterial({...props,clearcoat:0.7}) : new T.MeshStandardMaterial(props);
  material.onBeforeCompile = shader => {
    shader.uniforms.team = {value:team};
    shader.vertexShader = 'varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPoint = position;');
    shader.fragmentShader = 'varying vec3 localPoint; uniform float team;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
      float band = abs(abs(localPoint.x) - .048 - team*.01 - .05*localPoint.z);
      float stripe = abs(localPoint.z + abs(localPoint.x)*(.7+team*.2) - .18);
      if (band<.015 || stripe<.038) diffuseColor.rgb = vec3(.008,.016,.03);
      if (band<.006 || stripe<.017) diffuseColor.rgb = vec3(1.,.94,.78);
    `);
  };
  return material;
}

export function tyres() {
  const material = new T.MeshStandardMaterial({color:0x212330,roughness:0.86,envMapIntensity:0.42});
  const blur = {value:0}, heat = {value:0};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{blur,heat});
    shader.vertexShader = 'varying vec3 wheel;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwheel = position;');
    shader.fragmentShader = 'varying vec3 wheel; uniform float blur, heat;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
      float r = length(wheel.yz);
      if (r < .675) diffuseColor.rgb = vec3(.055,.069,.09);
      if (abs(r-.65)<.014 || r < .1) diffuseColor.rgb = vec3(.55,.49,.35);
      if (r>.73 && r<.88) {
        float dash = step(.48,cos(4.*atan(wheel.z,wheel.y)));
        float mask = abs(r-.8)<.038 ? mix(dash,.28,blur) : 0.;
        if(abs(r-.865)<.009) mask=.8;
        diffuseColor.rgb += vec3(.92,.66,.23)*mask;
      }
    `).replace('#include <emissivemap_fragment>', 'if (r>.41 && r<.55) totalEmissiveRadiance += vec3(3.,.24,.014)*heat;');
  };
  return {material,blur,heat};
}
