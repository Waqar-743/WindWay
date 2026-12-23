import * as T from 'three';

/**
 * Light that was ray traced ahead of time for each map (see tools/bake).
 *
 * `volume` is a 3D grid over the whole map: red is how much sun reaches a point, green how much open sky.
 * It costs one texture read, works for anything that moves, and replaces dynamic shadows from scenery.
 * `ground` is a sharper top-down picture of the same two values for the road and the land beside it.
 */
export const worldLight = {
  volume: { value: null as T.Data3DTexture | null },
  volumeMin: { value: new T.Vector3() },
  volumeSize: { value: new T.Vector3(1, 1, 1) },
  ground: { value: null as T.Texture | null },
  /** x, z of the corner, then 1 / width, 1 / depth. */
  groundRect: { value: new T.Vector4(0, 0, 1, 1) },
};
export type Shader = { uniforms: Record<string, T.IUniform>; vertexShader: string; fragmentShader: string };

export const openVolume = new T.Data3DTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1);
openVolume.needsUpdate = true;
export const openGround = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
openGround.needsUpdate = true;
worldLight.volume.value = openVolume;
worldLight.ground.value = openGround;

/** The sky's soft light comes from the hemisphere light everywhere, so the slower environment lookup is skipped. */
const maps = T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

function apply(shader: Shader, read: string, mirror = true) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_fragment_begin>', `
      ${read}
      #include <lights_fragment_begin>
      reflectedLight.directDiffuse *= baked.r; reflectedLight.directSpecular *= baked.r;`)
    .replace('#include <lights_fragment_maps>', mirror ? maps : '')
    .replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse *= .2 + .8 * baked.g; reflectedLight.indirectSpecular *= baked.g * (.35 + .65 * baked.r);`);
}

/** Call from a Lambert, Standard or Physical material's onBeforeCompile, after your own edits. */
export function receiveWorldLight(shader: Shader) {
  Object.assign(shader.uniforms, { lightVolume: worldLight.volume, lightMin: worldLight.volumeMin, lightSize: worldLight.volumeSize });
  // The sample point sits a little in front of the surface, so walls do not read the darkness inside themselves.
  shader.vertexShader = 'varying vec3 lightPoint;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    vec4 lightWorld = vec4(transformed, 1.);
    vec3 lightNormal = normal;
    #ifdef USE_INSTANCING
      lightWorld = instanceMatrix * lightWorld;
      lightNormal = mat3(instanceMatrix) * lightNormal;
    #endif
    lightPoint = (modelMatrix * lightWorld).xyz + normalize(mat3(modelMatrix) * lightNormal + 1e-5) * 1.4;`);
  shader.fragmentShader = 'varying vec3 lightPoint; uniform highp sampler3D lightVolume; uniform vec3 lightMin, lightSize;\n' + shader.fragmentShader;
  apply(shader, 'vec2 baked = texture(lightVolume, (lightPoint - lightMin) / lightSize).rg;');
}

/**
 * Leaves cover each other many times over, so their light is worked out at the corners of each card instead of at every
 * pixel. `normal` is a GLSL expression for the direction the leaves face, in world space.
 */
export function receiveLeafLight(shader: Shader, normal: string) {
  Object.assign(shader.uniforms, { lightVolume: worldLight.volume, lightMin: worldLight.volumeMin, lightSize: worldLight.volumeSize });
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', `varying vec3 leafLight; uniform highp sampler3D lightVolume; uniform vec3 lightMin, lightSize;
      #include <lights_pars_begin>
      void main() {`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 leafPoint = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        leafPoint = instanceMatrix * leafPoint;
      #endif
      vec3 leafFacing = ${normal}, leafView = normalize(mat3(viewMatrix) * leafFacing);
      vec2 baked = textureLod(lightVolume, ((modelMatrix * leafPoint).xyz + leafFacing * 1.4 - lightMin) / lightSize, 0.).rg;
      leafLight = vec3(0.);
      #if NUM_HEMI_LIGHTS > 0
        leafLight += getHemisphereLightIrradiance(hemisphereLights[0], leafView) * (.2 + .8 * baked.g);
      #endif
      #if NUM_DIR_LIGHTS > 0
        leafLight += directionalLights[0].color * max(dot(leafView, directionalLights[0].direction), 0.) * baked.r;
      #endif
      leafLight *= RECIPROCAL_PI;`);
  shader.fragmentShader = 'varying vec3 leafLight;\n' + shader.fragmentShader
    .replace('#include <normal_fragment_begin>', 'vec3 normal = vec3(0., 0., 1.);')
    .replace('#include <normal_fragment_maps>', '').replace('#include <lights_lambert_fragment>', '').replace('#include <lights_fragment_begin>', '')
    .replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <aomap_fragment>', '')
    .replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * leafLight;\n#include <opaque_fragment>');
}

/**
 * The same for the road and the land, from the sharper top-down picture. Adds `groundPoint`, the world position.
 * Rough, dry surfaces pass mirror = false: they skip the reflection lookup, which nobody would see.
 */
export function receiveGroundLight(shader: Shader, mirror = true) {
  Object.assign(shader.uniforms, { lightGround: worldLight.ground, lightRect: worldLight.groundRect });
  shader.vertexShader = 'varying vec3 groundPoint;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    groundPoint = (modelMatrix * vec4(transformed, 1.)).xyz;`);
  shader.fragmentShader = 'varying vec3 groundPoint; uniform sampler2D lightGround; uniform vec4 lightRect;\n' + shader.fragmentShader;
  apply(shader, `
    vec2 lightUv = (groundPoint.xz - lightRect.xy) * lightRect.zw;
    vec2 baked = texture2D(lightGround, lightUv).rg;`, mirror);
}

/** Reads the stored light on the processor, for the camera's exposure and the sun's glare. */
export function lightAt(p: T.Vector3) {
  const volume = worldLight.volume.value!;
  const { data, width, height, depth } = volume.image as { data: Uint8Array; width: number; height: number; depth: number };
  if (width < 2) return { sun: 1, sky: 1 };
  const cell = (v: number, min: number, size: number, n: number) => T.MathUtils.clamp(Math.floor(((v - min) / size) * n), 0, n - 1);
  const min = worldLight.volumeMin.value, size = worldLight.volumeSize.value;
  const i = (cell(p.z, min.z, size.z, depth) * height + cell(p.y, min.y, size.y, height)) * width + cell(p.x, min.x, size.x, width);
  return { sun: data[i * 2] / 255, sky: data[i * 2 + 1] / 255 };
}
