import {SNOW_ICE_ZONES} from '../game/snowCourse';
﻿import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { collisionWindow, roadSections } from './collisions';
import { vehicleFrame } from '../game/runtime';
import { CuboidCollider, RigidBody, TrimeshCollider, useBeforePhysicsStep } from '@react-three/rapier';
import * as T from 'three';
import {
  CHECKPOINTS,
  CHECKPOINT_PROGRESS,
  roadHalfWidthAt,
  trackFrame,
  TRACK_LENGTH,
  TRACK_CLOSED,
  HAS_JUMP,
  START,
  ROAD_WIDTH,
  RUN_OFF,
} from '../game/track';
import { BRIDGE_DECK_SEGMENTS, BRIDGE_SUPPORTS, TRACK_BARRIERS } from '../game/trackBarriers';
import { jumpRampGeometry, JUMP_STRIPES, BOOST_JUMP } from '../game/trackFeatures';
import { useGame } from '../game/store';
import { Kit, white } from './kit';
import { pavement } from './surface';
import { rubber, rubberShader } from './circuitSurface';
import { receiveGroundLight, receiveWorldLight, type Shader } from './light';
import type { WorldAssets } from './assets';

export function roadside(k: Kit, town: boolean, jungle=false) {
  const wood = jungle?'#8d7c66':'#99714f';
  for (const {
    position,
    yaw,
    halfExtents: [w, h, d],
    kind,
    side,
  } of TRACK_BARRIERS) {
    k.at(new T.Vector3(...position), yaw);
    if (kind === 'challenge') {
      k.box(0, 0, 0, w * 2, h * 2, d * 2, white, side === 1 ? 20 : 21, Math.PI);
      k.box(0, h, 0, w * 2, 0.09, d * 2, '#d03d28');
    } else {
      const bridge = kind === 'bridge',
        color = bridge ? wood : town ? '#66554c' : '#c0c5b9';
      for (const s of [-1, 1]) {
        k.box(0, 0, s * d * 0.81, w * 2, h * 2, 0.24, bridge ? wood : '#544e47', 25);
        k.box(-side * w * 0.61, s * h * 0.53, 0, w * 0.76, h * 0.46, d * 2, color, bridge ? 25 : 0);
      }
      if (!bridge) k.box(0, -0.23, 0, w * 1.8, 0.83, d * 1.99, town ? '#c3aa92' : TRACK_CLOSED?'#908a7d':'#72859d', 2);
      k.box(-side * w * 0.66, h * 0.79, 0, w * 0.7, 0.105, d * 2, bridge ? jungle?'#779338':'#daa16d' : TRACK_CLOSED?'#f4e6cc':'#f7fcff');
    }
  }
  for (const {
    position,
    yaw,
    halfExtents: [w, h, d],
  } of BRIDGE_DECK_SEGMENTS)
    k.at(new T.Vector3(...position), yaw).box(0, 0, 0, w * 2, h * 2, d * 2, wood, 25);
  for (const { position, rotation, scale } of BRIDGE_SUPPORTS)
    k.at(new T.Vector3(...position), rotation).box(0, 0, 0, ...scale, wood, 25);
  for (let i = 0; i < TRACK_LENGTH / 10; i++) {
    const t = (i * 10) / TRACK_LENGTH,
      f = trackFrame(t),
      w = roadHalfWidthAt(t);
    if (Math.abs(f.point.z) < 38 && TRACK_CLOSED) continue;
    k.at(f.point, f.yaw);
    const turn = trackFrame(t + 13 / TRACK_LENGTH).tangent.dot(f.right);
    for (const s of [-1, 1]) {
      const x = s * (w + 1.47);
      if (i % 2 === 0) {
        k.box(x, 0.55, 0, 0.19, 1.3, 0.19, '#f7ead5');
        k.box(x, 0.97, 0, 0.2, 0.31, 0.2, s === 1 ? '#d6341e' : '#27353a');
      }
      if (i % 3 === 0) k.box(s * (w + 0.81), -0.027, 0, 0.49, 0.06, 0.77, '#d5c6ad', 22);
      if (s * turn < -0.12 && i % 2 === 0) k.box(x, 1.81, 0, 2, 1.04, 0.12, white, s === 1 ? 20 : 21, Math.PI);
      if (i % 9 === 2 && i > 5 && i % 29 !== 7) k.box(s * (w + 2), 0.67, 0, 0.24, 1.44, 5, white, 5 + (i % 4));
      if (i < 5 || i % 29 === 7) {
        k.box(s * (w + 2.65), 0.53, 2.8, 0.22, 1.25, 9.9, white, 5 + (i % 3));
        for (let j = 0; j < 3; j++)
          k.card(s * (w + 3.15), 0.9, j * 2.8, 2.7, 2, 19, Math.PI * 0.5, j === 1 ? '#a2abc9' : white);
      }
    }
  }
  k.at(START.point, START.yaw);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 28; i++)
      k.box(
        ((i - 13.5) * ROAD_WIDTH) / 28,
        0.028,
        j * 0.4,
        ROAD_WIDTH / 28,
        0.012,
        0.4,
        (i + j) % 2 ? '#20272c' : white,
      );
  for (const s of [-1, 1]) {
    k.box(s * (ROAD_WIDTH / 4 + 1.87), 6.22, 0, ROAD_WIDTH / 2 - 2.62, 0.95, 0.33, white, 26);
    k.box(s * (ROAD_WIDTH / 2 + 0.6), 3, 0, 0.33, 6.1, 0.36, '#c4442d');
  }
  k.box(0, 6.22, 0, 6.4, 1.04, 0.4, white, 6, Math.PI);
  k.box(0, 5.44, 0, 4, 0.61, 0.38, '#1e262c');
  if (TRACK_CLOSED)
    for (const { position, yaw, slope } of JUMP_STRIPES)
      k.at(new T.Vector3(...position), yaw).box(0, 0, 0, BOOST_JUMP.width - 0.5, 0.018, 0.46, '#e3d9b4', 0, 0, -slope);
}
function Signals({ circuit }: { circuit: boolean }) {
  const cp = useGame((s) => s.telemetry.checkpoint);
  const lit = useGame((s) =>
    s.status === 'countdown'
      ? Math.min(5, 8 - 2 * s.countdown)
      : s.status === 'running' && s.telemetry.elapsed < 2.2
        ? 6
        : 0,
  );
  const next = TRACK_CLOSED ? (cp + 1) % CHECKPOINTS.length : Math.min(cp + 1, CHECKPOINTS.length - 1);
  const ref = useRef<T.Group>(null);
  const gates = useMemo(() => {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), CHECKPOINTS.length * 3);
    const m = new T.Object3D();
    CHECKPOINTS.forEach(({ point, right, yaw }, i) => {
      const w = roadHalfWidthAt(CHECKPOINT_PROGRESS[i]) + (circuit ? RUN_OFF + .32 : 1);
      for (let j = 0; j < 3; j++) {
        m.position.copy(point).addScaledVector(right, (j - 1) * w);
        m.position.y += j === 1 ? 6.85 : 3.4;
        m.rotation.y = yaw;
        m.scale.set(j === 1 ? w * 2 + 0.16 : 0.16, j === 1 ? 0.22 : 6.83, 0.21);
        m.updateMatrix();
        mesh.setMatrixAt(i * 3 + j, m.matrix);
      }
    });
    return mesh;
  }, [circuit]);
  useEffect(() => {
    const col = new T.Color();
    for (let i = 0; i < gates.count; i++) {
      const j = Math.floor(i / 3);
      gates.setColorAt(i, col.set(next === j ? '#ffbd28' : j > 0 && j <= cp ? '#60807a' : '#fff5dc'));
    }
    gates.instanceColor!.needsUpdate = true;
  }, [cp, next, gates]);
  useEffect(
    () => () => {
      gates.geometry.dispose();
      (gates.material as T.Material).dispose();
      gates.dispose();
    },
    [gates],
  );
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = camera.position.distanceToSquared(START.point) < 18000;
  });
  return (
    <>
      <primitive object={gates} />
      <group ref={ref} position={START.point} rotation={[0, START.yaw, 0]}>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} position={[(i - 2) * 0.76, 5.44, -0.205]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[0.217, 16]} />
            <meshBasicMaterial color={lit === 6 ? '#45ff91' : i < lit ? '#ff2114' : '#425056'} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}
type Finish = 'dry' | 'wet' | 'ice' | 'track';
/**
 * The driving surface. Paint and wear come from the canvas map, stones and their relief from a photograph in world space.
 * Wet asphalt fills its hollows with mirror-like water; ice zones turn blue and glossy.
 */
function driving(assets: WorldAssets, finish: Finish) {
  const tiles = Math.round(TRACK_LENGTH / 14);
  const mask = SNOW_ICE_ZONES.map(([a, b]) => 'step(' + a.toFixed(4) + ',t)*step(t,' + b.toFixed(4) + ')').join('+') || '0.';
  const metres = finish === 'ice' ? 3.2 : finish === 'track' ? 2.4 : 3;
  const surface = {
    dry: 'float roughnessFactor = clamp(.38 + .62 * relief.b, .5, 1.); float relief_ = .85;',
    track: 'float roughnessFactor = clamp(.42 + .5 * relief.b, .5, .95); float relief_ = .8;',
    wet: `
      vec2 p = groundPoint.xz * vec2(.21, .17);
      float pool = sin(p.x + sin(p.y * .7)) + cos(p.y * 1.3 + sin(p.x)) + (worn - .5) * 5. + (.5 - stones) * .35;
      float water = smoothstep(.55, 1.5, pool);
      float roughnessFactor = mix(.34 + .3 * relief.b, .035, water);
      float relief_ = mix(.7, .03, water);
      diffuseColor.rgb *= mix(.78, .5, water);`,
    ice: `
      float t = vMapUv.y / ${tiles}.;
      float ice = ${mask};
      float roughnessFactor = mix(.8, .09, ice);
      float relief_ = mix(1., .16, ice);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.24, .56, .78), ice);`,
  }[finish];
  return (s: Shader) => {
    s.uniforms.grain = { value: assets.grain }; s.uniforms.detail = { value: assets.detail };
    if (finish === 'track') rubberShader(s);
    s.fragmentShader = 'uniform sampler2D grain, detail;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        vec2 spot = groundPoint.xz / ${metres.toFixed(1)};
        float stones = texture2D(grain, spot).r, worn = texture2D(grain, spot * .119 + .2).r;
        vec3 relief = texture2D(detail, spot).rgb;
        diffuseColor.rgb *= ${finish === 'ice' ? '(.8 + .4 * stones)' : '(.42 + 1.16 * stones) * (.66 + .68 * worn)'};
        ${surface}`)
      .replace('#include <normal_fragment_maps>', `
        vec2 tilt = (relief.rg * 2. - 1.) * relief_;
        normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0., tilt.y, 0.)).xyz);`);
    receiveGroundLight(s, finish === 'wet' || finish === 'ice');
  };
}
export function Course({ assets, town = false, alpine = false, snow=false, wet=false, circuit=false }: { assets: WorldAssets; town?: boolean; alpine?: boolean; snow?:boolean; wet?:boolean; circuit?:boolean }) {
  const { road, tex } = useMemo(() => {
    const result = pavement(town,snow,wet,circuit);
    if (circuit) rubber(result.road);
    return result;
  }, [town,snow,wet,circuit]);
  const sections = useMemo(() => roadSections(road), [road]);
  const walls = useMemo(() => collisionWindow([...TRACK_BARRIERS, ...BRIDGE_DECK_SEGMENTS]), [road]);
  const follow = () => walls.update(vehicleFrame.position.x, vehicleFrame.position.z);
  useFrame(follow);
  useBeforePhysicsStep(follow);
  const finish: Finish = snow ? 'ice' : wet ? 'wet' : circuit ? 'track' : 'dry';
  const compile = useMemo(() => driving(assets, finish), [assets, finish]);
  const ramp = useMemo(jumpRampGeometry, []);
  useEffect(
    () => () => {
      tex.dispose();
      road.dispose();
      ramp.dispose();
    },
    [tex, road, ramp],
  );
  return (
    <>
      <RigidBody type="fixed" colliders={false} friction={0.8}>
        {sections.map((args, i) => <TrimeshCollider key={i} args={args} friction={0.8} />)}
        <mesh geometry={road} receiveShadow userData={{ ground: true }}>
          <meshStandardMaterial
            map={tex}
            onBeforeCompile={compile}
            customProgramCacheKey={() => 'road-' + finish}
            envMapIntensity={finish === 'wet' ? 1 : 0.8}
            side={T.DoubleSide}
          />
        </mesh>
      </RigidBody>
      <RigidBody type="fixed" colliders={false} name="bridge-decks">
        {BRIDGE_DECK_SEGMENTS.map(({ id, position, yaw, halfExtents }, i) => (
          <CuboidCollider ref={walls.refs[TRACK_BARRIERS.length + i].bind}
            key={id}
            position={position}
            rotation={[0, yaw, 0]}
            args={halfExtents}
            friction={0.8}
            restitution={0}
          />
        ))}
      </RigidBody>
      <RigidBody type="fixed" colliders={false} name="barriers">
        {TRACK_BARRIERS.map(({ id, kind, position, yaw, halfExtents }, i) => (
          <CuboidCollider ref={walls.refs[i].bind}
            key={id}
            name={kind}
            position={position}
            rotation={[0, yaw, 0]}
            args={halfExtents}
            friction={0.2}
            restitution={0}
          />
        ))}
      </RigidBody>
      {HAS_JUMP && (
        <RigidBody type="fixed" colliders="trimesh">
          <mesh geometry={ramp} castShadow>
            <meshStandardMaterial color="#a8390f" roughness={0.62} envMapIntensity={0.5} side={T.DoubleSide} onBeforeCompile={receiveWorldLight} customProgramCacheKey={() => 'ramp'} />
          </mesh>
        </RigidBody>
      )}
      {alpine && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider position={[0, -1, -236]} args={[480, 1, 212]} friction={0.9} />
          <CuboidCollider position={[0, -1, 236]} args={[480, 1, 212]} friction={0.9} />
          <CuboidCollider position={[0, -6, 0]} args={[480, 1, 480]} />
        </RigidBody>
      )}
      <Signals circuit={circuit} />
    </>
  );
}
