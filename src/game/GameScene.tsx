import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useProgress } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import CarVisual from './CarVisual';
import OldTown from './OldTown';
import World from './World';
import JungleWorld from './JungleWorld';
import SnowWorld from './SnowWorld';
import { currentMap, mapById } from './maps';
import Vehicle, { ChaseCamera, DrivingEffects } from './Vehicle';
import { useGame } from './store';
import { START } from './track';
import { renderedVehicle, vehicleFrame } from './runtime';
import { getRenderQuality } from '../utils/renderQuality';
import ViewerErrorBoundary from '../components/PanoramicViewer/ViewerErrorBoundary';
import TrackLoader from './TrackLoader';
import { mobileResolution } from './mobilePerformance';
import SceneAtmosphere from './SceneAtmosphere';
import { activeTier, tierProfile } from './renderTier';

/**
 * Auto lowers resolution if a phone cannot keep up, but every canvas resize is itself a hitch.
 * So it only steps down, after two slow 3-second windows in a row, at most three times per
 * drive, and never climbs back up mid-race (that see-saw was a visible stop-start).
 */
function AdaptiveResolution({ range }: { range: [number, number] }) {
  const setDpr = useThree((state) => state.setDpr);
  const getRendererState = useThree((state) => state.get);
  const sample = useRef({ warmup: 0, seconds: 0, frames: 0, slow: 0, steps: 0 });
  useEffect(() => { sample.current = { warmup: 0, seconds: 0, frames: 0, slow: 0, steps: 0 }; setDpr(range[1]); }, [range, setDpr]);
  useFrame((_, delta) => {
    const value = sample.current;
    if (range[0] === range[1] || value.steps >= 3 || useGame.getState().status !== 'running') { value.seconds = 0; value.frames = 0; return; }
    value.warmup += delta;
    if (value.warmup < 4) return;
    value.seconds += delta; value.frames++;
    if (value.seconds < 3) return;
    const currentDpr = getRendererState().viewport.dpr;
    const next = mobileResolution(currentDpr, value.frames / value.seconds, 0, range[1], range[0]);
    value.seconds = 0; value.frames = 0;
    value.slow = next.dpr < currentDpr ? value.slow + 1 : 0;
    if (value.slow < 2) return;
    value.slow = 0; value.steps++;
    setDpr(Math.max(range[0], Math.round(currentDpr * 0.85 * 100) / 100));
  });
  return null;
}

function Sunlight({ shadows, shadowMapSize }: { shadows: boolean; shadowMapSize: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []); const follow = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const state = useGame.getState();
    const p = state.page === 'race' || state.page === 'results' ? renderedVehicle(follow).position : START.point;
    target.position.copy(p); target.updateMatrixWorld();
    light.current?.position.set(p.x + 35, p.y + 65, p.z + 24);
  });
  return <>
    <hemisphereLight args={[currentMap.id === 'snow' ? '#cce4f7' : currentMap.id === 'jungle' ? '#b8e0d2' : '#c4dff2', currentMap.id === 'snow' ? '#5a7894' : currentMap.id === 'jungle' ? '#244b35' : '#7b9468', currentMap.id === 'alpine' ? 1.08 : 0.92]} />
    <directionalLight position={[-34, 24, -52]} color={currentMap.id === 'snow' ? '#9bc8e8' : currentMap.id === 'jungle' ? '#7ec4a8' : '#96c2e3'} intensity={0.52} />
    <directionalLight ref={light} target={target} color={currentMap.id === 'snow' ? '#fff6e5' : '#ffefd2'} intensity={currentMap.id === 'snow' ? 2.65 : currentMap.id === 'jungle' ? 3.35 : 3.1} castShadow={shadows}
      shadow-mapSize={[shadowMapSize, shadowMapSize]} shadow-camera-left={-28} shadow-camera-right={28}
      shadow-camera-top={28} shadow-camera-bottom={-28} shadow-camera-near={1} shadow-camera-far={150}
      shadow-bias={-0.0002} shadow-normalBias={0.04} shadow-radius={2.4} />
    <primitive object={target} />
  </>;
}

function Showcase() {
  const page = useGame((state) => state.page);
  const selectedCar = useGame((state) => state.selectedCar); const paint = useGame((state) => state.paint);
  const { camera, invalidate } = useThree(); const transitioning = useRef(true);
  const desired = useRef(new THREE.Vector3()); const target = useRef(START.point.clone().add(new THREE.Vector3(0, 0.6, 0)));
  const ready = useCallback(() => useGame.getState().setReady(true), []);
  useEffect(() => {
    desired.current.copy(START.point).add(new THREE.Vector3(page === 'garage' ? 8.2 : 12, page === 'garage' ? 3.6 : 7, page === 'garage' ? 6.5 : 17));
    transitioning.current = true;
    if (camera instanceof THREE.PerspectiveCamera) { camera.fov = 40; camera.updateProjectionMatrix(); }
    invalidate();
  }, [page, camera, invalidate]);
  useFrame((_, delta) => {
    if (transitioning.current) {
      camera.position.lerp(desired.current, 1 - Math.exp(-Math.min(delta, 0.05) * 5)); camera.lookAt(target.current);
      if (camera.position.distanceTo(desired.current) < 0.04) transitioning.current = false;
    }
  });
  return <>
    <group position={[START.point.x, START.point.y + 0.04, START.point.z]} rotation={[0, START.yaw, 0]}>
      {page === 'garage' && <>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
          <ringGeometry args={[3.22, 3.44, 72]} />
          <meshBasicMaterial color={paint} transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <ringGeometry args={[3.56, 3.62, 72]} />
          <meshBasicMaterial color="#f2a93b" transparent opacity={0.55} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
          <circleGeometry args={[3.22, 72]} />
          <meshStandardMaterial color="#1a1714" roughness={0.32} metalness={0.42} transparent opacity={0.62} />
        </mesh>
      </>}
      <CarVisual carId={selectedCar} paint={paint} onReady={ready} />
    </group>
    <OrbitControls target={target.current} enabled={page === 'garage'} autoRotate={page === 'garage'} autoRotateSpeed={0.45} enablePan={false} enableDamping dampingFactor={0.08} minDistance={6.2} maxDistance={22} minPolarAngle={0.28} maxPolarAngle={Math.PI / 2.08} />
  </>;
}

/**
 * three.js uploads a texture, mesh or shader the first time it appears on screen. At racing
 * speed new gates and scenery appear every few seconds, and each first upload froze the frame.
 * During the countdown everything is drawn once, unculled, so driving never waits on an upload.
 * Then objects that stayed still through the countdown stop recomputing their matrices every
 * frame; anything that later moves is noticed within half a second and returns to normal.
 */
function WarmUp() {
  const { gl, scene, camera } = useThree();
  const state = useRef<{ phase: 'wait' | 'watch' | 'frozen'; frames: number; poses: Map<THREE.Object3D, Float64Array> }>({ phase: 'wait', frames: 0, poses: new Map() });
  useEffect(() => () => { for (const object of state.current.poses.keys()) object.matrixAutoUpdate = true; scene.matrixAutoUpdate = true; }, [scene]);
  useFrame(() => {
    const value = state.current;
    if (value.phase === 'wait') {
      if (useGame.getState().status !== 'countdown') return;
      const saved: [THREE.Object3D, boolean, boolean][] = [];
      scene.traverse((object) => { saved.push([object, object.visible, object.frustumCulled]); object.visible = true; object.frustumCulled = false; });
      try { gl.compile(scene, camera); gl.render(scene, camera); }
      finally { for (const [object, visible, culled] of saved) { object.visible = visible; object.frustumCulled = culled; } }
      const car = vehicleFrame.rendered;
      scene.traverse((object) => {
        if (object === scene || !object.matrixAutoUpdate) return;
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) if (parent === car) return;
        value.poses.set(object, pose(object));
      });
      value.phase = 'watch'; value.frames = 0;
      return;
    }
    if (++value.frames < 30) return;
    value.frames = 0;
    for (const [object, before] of value.poses) {
      const moved = !samePose(object, before);
      if (value.phase === 'watch') {
        if (moved || !object.parent) value.poses.delete(object);
        else { object.updateMatrix(); object.matrixAutoUpdate = false; }
      } else if (moved || !object.parent) { object.matrixAutoUpdate = true; value.poses.delete(object); }
    }
    if (value.phase === 'watch') { scene.updateMatrix(); scene.matrixAutoUpdate = false; value.phase = 'frozen'; }
  });
  return null;
}

function pose(object: THREE.Object3D) {
  const { position: p, quaternion: q, scale: s } = object;
  return Float64Array.of(p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z);
}
function samePose(object: THREE.Object3D, b: Float64Array) {
  const { position: p, quaternion: q, scale: s } = object;
  return p.x === b[0] && p.y === b[1] && p.z === b[2] && q.x === b[3] && q.y === b[4] && q.z === b[5] && q.w === b[6] && s.x === b[7] && s.y === b[8] && s.z === b[9];
}

function ContextMonitor() {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const lost = (event: Event) => { event.preventDefault(); useGame.getState().pause(); useGame.getState().setError('The graphics engine needs a fresh start. Your saved cars and records are safe.'); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => gl.domElement.removeEventListener('webglcontextlost', lost);
  }, [gl]);
  return null;
}

function SceneLoading() {
  const ready = useGame((state) => state.ready); const error = useGame((state) => state.error);
  const page = useGame((state) => state.page), reducedMotion = useGame((state) => state.settings.reducedMotion);
  const selectedMap = useGame((state) => state.selectedMap); const map = mapById(selectedMap);
  const progress = useProgress((state) => state.progress);
  // The race has its own compact loader in the edge HUD; never cover its center.
  if (ready || error || page === 'race') return null;
  return <div className="scene-loadscreen"><TrackLoader label={`Getting ${map.region} ready`} progress={progress} reducedMotion={reducedMotion} /></div>;
}

export default function GameScene({ attempt }: { attempt: number }) {
  const page = useGame((state) => state.page); const status = useGame((state) => state.status);
  const returnPage = useGame((state) => state.returnPage); const runId = useGame((state) => state.runId);
  const quality = useGame((state) => state.settings.quality);
  const selectedMap = useGame((state) => state.selectedMap); const map = mapById(selectedMap);
  const selectedLevel = useGame(state => state.selectedLevel);
  const device = useMemo(getRenderQuality, []);
  const profile = useMemo(() => tierProfile(quality, device), [quality, device]);
  activeTier.richMaterials = profile.richMaterials; activeTier.ambient = profile.ambient;
  const low = !profile.dense;
  const racing = page === 'race' || page === 'results' || (['settings', 'howto'].includes(page) && returnPage === 'race' && status === 'paused');
  const error = useCallback((issue: Error) => useGame.getState().setError(issue.message || 'The valley could not load. Please try again.'), []);
  return <><ViewerErrorBoundary key={`${attempt}-${selectedMap}`} resetKey={`${attempt}-${selectedMap}`} onError={error}>
    <Canvas
      shadows={profile.shadows ? 'soft' : false} dpr={profile.dpr[1]}
      frameloop={['paused', 'recovering'].includes(status) || ['map', 'settings', 'howto', 'results'].includes(page) ? 'demand' : 'always'}
      camera={{ fov: 42, near: 0.1, far: map.id === 'snow' ? 4500 : map.id === 'alpine' ? 1200 : 900, position: [START.point.x + 12, START.point.y + 7, START.point.z + 17] }}
      gl={{ antialias: profile.antialias, powerPreference: 'high-performance', stencil: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
    >
      <SceneAtmosphere mapId={map.id} fogScale={profile.fogScale} />
      <ContextMonitor /><AdaptiveResolution range={profile.dpr} /><Sunlight shadows={profile.shadows} shadowMapSize={profile.shadowMapSize} />
      <Suspense fallback={null}>
        <Physics key={selectedLevel} gravity={[0, -18, 0]} timeStep={1 / 60} paused={status !== 'running'} interpolate>
          {map.id === 'town' ? <OldTown low={low} /> : map.id === 'snow' ? <SnowWorld low={low} /> : map.id === 'jungle' ? <JungleWorld low={low} /> : <World low={low} />}
          {racing ? <Vehicle key={runId} /> : <Showcase />}
        </Physics>
        {racing && <><ChaseCamera key={`camera-${runId}`} /><DrivingEffects key={`effects-${runId}`} /><WarmUp key={`warm-${runId}`} /></>}
      </Suspense>
    </Canvas>
  </ViewerErrorBoundary><SceneLoading /></>;
}
