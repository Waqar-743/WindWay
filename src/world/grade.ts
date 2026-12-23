import * as T from 'three';

/**
 * The game's film look, built into every material instead of a costly full-screen pass.
 * It uses the same shoulder as the sky photographs, a little contrast, cool shade and warm sunlight.
 */
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = sqrt( 1. - exp( -1.25 * toneMappingExposure * max( color, 0. ) ) );
    c = mix( c, c * c * ( 3. - 2. * c ), .3 );
    float l = dot( c, vec3( .2126, .7152, .0722 ) );
    c = mix( vec3( l ), c, .95 ) * mix( vec3( .965, .995, 1.05 ), vec3( 1.025, 1., .965 ), smoothstep( .1, .75, l ) );
    return clamp( c * c, 0., 1. );
  }`,
);
export const filmLook = T.CustomToneMapping;
