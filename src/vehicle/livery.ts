import { receiveWorldLight } from '../world/light';
import { finishGrain, sidewall } from './finish';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function teamTrim(team: number, paint: string, number: string, headZ: number, rival: boolean) {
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
  const foilCount = foil.index!.count;
  const geometry = mergeGeometries([foil,lamp,head]);
  foil.dispose(); lamp.dispose(); head.dispose();
  const props = {map,side:T.DoubleSide};
  const material = rival ? new T.MeshLambertMaterial(props) :
    new T.MeshStandardMaterial({...props, roughness:.29, metalness:.12});
  const pulse = {value:0};
  material.customProgramCacheKey = () => rival ? 'grid-trim' : 'driver-trim';
  material.onBeforeCompile = shader => {
    shader.uniforms.pulse = pulse;
    shader.fragmentShader = 'uniform float pulse;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      // SphereGeometry faces forward (+Z) at u=.25. Keep the visor in the helmet atlas.
      vec2 lens = abs((vMapUv - vec2(.25,.248)) / vec2(.196,.045));
      float visor = 1. - smoothstep(.9, 1., max(lens.x, lens.y + .34*lens.x*lens.x));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.012,.052,.093),visor);
      if (vMapUv.x>1.5) {
        if (pulse<0.) discard;
        vec2 led = fract(vMapUv*vec2(3.,5.))-.5;
        diffuseColor.rgb = vec3(.17,.002,.001);
        totalEmissiveRadiance = vec3(2.,.085,.013)*pulse*(1.-smoothstep(.28,.5,length(led)));
      }
    `);
    if (!rival) shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= visor*.2;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor += visor*.72;');
    receiveWorldLight(shader);
  };
  return { mesh:new T.Mesh(geometry, material), emptyCount, foilCount, pulse };
}

// The GLBs use quantized coordinates normalized independently for each part.
function panelCoordinates(shader: T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = 'varying vec3 panel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\npanel = position;');
  shader.fragmentShader = 'varying vec3 panel;\n'+shader.fragmentShader;
}

export function lacquer(paint: string, team: number, rich: boolean, rival: boolean) {
  const props = {color:paint, roughness:rich ? .31 : .225, metalness:.24, envMapIntensity:.94};
  const material = rich ? new T.MeshPhysicalMaterial({...props,clearcoat:.88,clearcoatRoughness:.115}) :
    new T.MeshStandardMaterial(props);
  material.customProgramCacheKey = () => rival ? 'grid-paint' : rich ? 'clearcoat-paint' : 'driver-paint';
  material.onBeforeCompile = shader => {
    panelCoordinates(shader);
    shader.uniforms.team = {value:team};
    shader.fragmentShader = 'uniform float team;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
      float band = abs(abs(panel.x) - .048 - team*.01 - .05*panel.z);
      float stripe = abs(panel.z + abs(panel.x)*(.7+team*.2) - .18);
      float a = max(.0001,.55*fwidth(band)), b = max(.0001,.55*fwidth(stripe));
      diffuseColor.rgb = mix(vec3(.008,.016,.03), diffuseColor.rgb,
        min(smoothstep(.015-a,.015+a,band),smoothstep(.038-b,.038+b,stripe)));
      diffuseColor.rgb = mix(vec3(1.,.94,.78), diffuseColor.rgb,
        min(smoothstep(.006-a,.006+a,band),smoothstep(.017-b,.017+b,stripe)));
    `);
    if (!rival) {
      shader.uniforms.grain = {value:finishGrain()};
      shader.fragmentShader = 'uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        float flake = texture2D(grain,(panel.xz + panel.y*vec2(.61,.83))*3.8).r - .5;
        metalnessFactor += .16*flake;
        roughnessFactor -= .065*flake;
        diffuseColor.rgb *= 1. + .12*flake;
      `);
    }
    // Three accumulates the clear layer separately from reflectedLight.
    if (rich) shader.fragmentShader = shader.fragmentShader.replace('#include <transmission_fragment>', `
      #include <transmission_fragment>
      clearcoatSpecularDirect *= baked.r;
      clearcoatSpecularIndirect *= baked.g * (.35 + .65 * baked.r);
    `);
    receiveWorldLight(shader);
  };
  return material;
}

export function carbonFibre() {
  const material = new T.MeshStandardMaterial({color:0x222732,roughness:.37,metalness:.23,envMapIntensity:.76});
  material.customProgramCacheKey = () => 'carbon-suspension';
  material.onBeforeCompile = shader => {
    panelCoordinates(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      // Outboard links in the axle bays are part of the same mesh as the floor.
      float arm = smoothstep(.088,.14,abs(panel.x)) * (1.-smoothstep(.105,.155,min(abs(panel.z-.53),abs(panel.z+.75))))
                * smoothstep(-.19,-.15,panel.y) * (1.-smoothstep(-.045,.01,panel.y));
      vec2 twill = vec2(panel.x+panel.z+.64*panel.y, panel.x-panel.z-.85*panel.y)*395.;
      vec2 footprint = fwidth(twill);
      float resolved = 1.-smoothstep(1.8,4.5,max(footprint.x,footprint.y));
      float weave = resolved*sin(twill.x)*sin(twill.y);
      diffuseColor.rgb = mix(diffuseColor.rgb*(1.+.62*weave),vec3(.115,.13,.15),arm);
      roughnessFactor += .065*weave + .09*arm;
      metalnessFactor += .52*arm;
    `);
    receiveWorldLight(shader);
  };
  return material;
}

export function tyres(rival = false) {
  const material = new T.MeshStandardMaterial({color:0x242527,roughness:.81,envMapIntensity:.57});
  const blur = {value:0}, heat = {value:0};
  material.customProgramCacheKey = () => rival ? 'grid-rubber' : 'driver-rubber';
  material.onBeforeCompile = shader => {
    panelCoordinates(shader);
    Object.assign(shader.uniforms,{blur,heat});
    if (!rival) {
      Object.assign(shader.uniforms,{letters:{value:sidewall()},grain:{value:finishGrain()}});
      // Use the rotated wheel offset to keep the caliper fixed to the upright.
      shader.vertexShader = 'varying vec2 axle;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        axle = (mat3(instanceMatrix)*position).yz;
      `);
      shader.fragmentShader = 'varying vec2 axle;\n'+shader.fragmentShader;
    }
    shader.fragmentShader = 'uniform float blur, heat; uniform sampler2D letters, grain;\n'+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        float r = length(panel.yz);
        float aa = max(.002,fwidth(r)*.55);
        float rim = 1.-smoothstep(.668-aa,.668+aa,r);
        float disc = 1.-smoothstep(.073-aa,.073+aa,abs(r-.48));
        float polished = 1.-smoothstep(.012-aa,.012+aa,abs(r-.65));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.048,.056,.069)+disc*.072,rim);
        diffuseColor.rgb += vec3(.49,.41,.27)*(polished + 1.-smoothstep(.09,.108,r));
        metalnessFactor = .72*rim;
        roughnessFactor -= .42*rim;
        float tread = smoothstep(.937,.99,r);
        float track = tread*(1.-smoothstep(.29,.44,abs(panel.x)));
        float ring = 1.-smoothstep(.008-aa,.008+aa,abs(r-.89));
        // Four mirrored W monograms avoid another texture fetch on the grid cars.
        ${rival ? `
          vec2 glyph = abs(panel.yz);
          float span = min(glyph.x,glyph.y);
          float edge = abs(span-.075);
          float ink = abs(max(glyph.x,glyph.y)-.74-edge*1.5);
          float label = (1.-smoothstep(.026,.026+aa*3.,ink))*(1.-smoothstep(.14,.16,span));
        ` : 'float label = texture2D(letters, vec2(-panel.z,panel.y)*.5+.5).a;'}
        label = mix(label, .23*(1.-smoothstep(.035,.075,abs(r-.80))),blur);
        diffuseColor.rgb += vec3(.94,.61,.126)*(ring*.82 + label);
        diffuseColor.rgb *= 1. + .33*track;
        roughnessFactor -= .27*track;
        ${rival ? '' : `
          float scrub = texture2D(grain,vec2(panel.x*1.35,(panel.y+panel.z)*.09)).r-.5;
          diffuseColor.rgb *= 1.+scrub*tread*.52;
          roughnessFactor += scrub*tread*.16;
        `}
      `);
    if (!rival) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        float caliper = smoothstep(.128,.158,axle.y) * (1.-smoothstep(.063,.094,abs(axle.x)));
        float friction = 1.-smoothstep(.004,.084,abs(r-.487));
        float hot = heat * friction * (1.-caliper);
        totalEmissiveRadiance += vec3(1.28*hot,.058*hot*hot,.002*hot);
      `);
    receiveWorldLight(shader);
  };
  return {material,blur,heat};
}
