import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { GAME_CARS, rivalPath } from './config';
import CarVisual from './CarVisual';
import WorldStage from '../world';
import { filmLook } from '../world/grade';
import { loadWorld } from '../world/assets';
import { Podium, RaceIntro } from '../cinema';
import { mapById } from './maps';
import Vehicle, { ChaseCamera, DrivingEffects } from './Vehicle';
import { useGame } from './store';
import { START } from './track';
import { getRenderQuality } from '../utils/renderQuality';
import ViewerErrorBoundary from '../components/PanoramicViewer/ViewerErrorBoundary';
import TrackLoader from './TrackLoader';
import { mobileResolution, phoneClock, phoneDetail, readDetail, rememberDetail } from './mobilePerformance';
import { activeTier, tierProfile } from './renderTier';

// Desktop Auto retains its conservative resize policy.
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

// In manual mode Fiber accepts elapsed seconds. Its fixed-step Rapier subscriber,
// the interpolated chase camera and all visual effects see the same clock.
function PhoneFrames({ running }: { running: boolean }) {
  const get = useThree(s => s.get);
  useLayoutEffect(() => {
    if (!running) return;
    let id: number, tick = phoneClock(performance.now());
    const reset = () => { tick = phoneClock(performance.now()); };
    const frame = (now: number) => {
      const state = get();
      if (state.frameloop !== 'never') return;
      const delta = tick(now);
      if (delta && !document.hidden) state.advance(state.clock.elapsedTime + delta);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', reset);
    return () => { cancelAnimationFrame(id); document.removeEventListener('visibilitychange', reset); };
  }, [get, running]);
  return null;
}

const viewScales = [1, .83, .67, .55];

function PhoneQuality({ storageKey, initial }: { storageKey: string; initial: number }) {
  const gl = useThree(s => s.gl);
  const sample = useMemo(() => phoneDetail(initial), [initial, storageKey]);
  const scene = useThree(s => s.scene);
  const saved = useRef(initial);
  useLayoutEffect(() => {
    saved.current = activeTier.detail = initial;
    activeTier.distanceScale = viewScales[initial];
    gl.domElement.dataset.detail = String(initial);
    if (scene.fog instanceof THREE.Fog) scene.fog.far = activeTier.drawDistance * activeTier.distanceScale;
    return () => {
      activeTier.detail = 0; activeTier.distanceScale = 1;
      delete gl.domElement.dataset.detail;
    };
  }, [gl, scene, initial, storageKey]);
  useFrame((_, delta) => {
    if (!storageKey || useGame.getState().status !== 'running') return;
    const detail = sample.sample(delta);
    if (activeTier.detail !== detail) {
      activeTier.detail = detail;
      gl.domElement.dataset.detail = String(detail);
    }
    const next = sample.nextDrive();
    if (next !== saved.current) {
      saved.current = next;
      rememberDetail(storageKey, next);
    }
    const target = viewScales[detail];
    activeTier.distanceScale = Math.max(target, activeTier.distanceScale - .18 * delta);
    if (scene.fog instanceof THREE.Fog) scene.fog.far = activeTier.drawDistance * activeTier.distanceScale;
  }, -1);
  return null;
}

function Showcase() {
  const page = useGame((state) => state.page);
  const selectedCar = useGame((state) => state.selectedCar); const paint = useGame((state) => state.paint);
  const { camera, invalidate, size } = useThree(); const transitioning = useRef(true);
  const desired = useRef(new THREE.Vector3()); const target = useRef(START.point.clone().add(new THREE.Vector3(0, 0.6, 0)));
  const ready = useCallback(() => useGame.getState().setReady(true), []);
  useEffect(() => {
    desired.current.copy(START.point).add(new THREE.Vector3(page === 'garage' ? 6.4 : 12, page === 'garage' ? 2.3 : 7, page === 'garage' ? 4.9 : 17));
    transitioning.current = true;
    if (camera instanceof THREE.PerspectiveCamera) { camera.fov = 40; camera.updateProjectionMatrix(); }
    invalidate();
  }, [page, camera, invalidate]);
  // Keep the car centred in the space beside the garage panel.
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || page !== 'garage' || size.width < size.height) return;
    camera.setViewOffset(size.width, size.height, size.width * 0.15, 0, size.width, size.height);
    return () => { camera.clearViewOffset(); };
  }, [camera, page, size]);
  useFrame((_, delta) => {
    if (transitioning.current) {
      camera.position.lerp(desired.current, 1 - Math.exp(-Math.min(delta, 0.05) * 5)); camera.lookAt(target.current);
      if (camera.position.distanceTo(desired.current) < 0.04) transitioning.current = false;
    }
  });
  return <>
    <group position={[START.point.x, START.point.y + 0.04, START.point.z]} rotation={[0, START.yaw, 0]}>
      <CarVisual carId={selectedCar} paint={paint} onReady={ready} />
    </group>
    <OrbitControls target={target.current} enabled={page === 'garage'} autoRotate={page === 'garage'} autoRotateSpeed={0.45} enablePan={false} enableDamping dampingFactor={0.08} minDistance={6.2} maxDistance={22} minPolarAngle={0.28} maxPolarAngle={Math.PI / 2.08} />
  </>;
}

// The player's detailed car and both light rival cars start decoding while the driver picks a route.
export function preloadGrid(carId = useGame.getState().selectedCar) {
  for (const car of GAME_CARS) {
    useGLTF.preload(import.meta.env.BASE_URL + rivalPath(car.path), false, true);
    if (car.id === carId) useGLTF.preload(import.meta.env.BASE_URL + car.path, false, true);
  }
}

function ContextMonitor({ tier }: { tier: string }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    gl.domElement.dataset.tier = tier;
    const lost = (event: Event) => { event.preventDefault(); useGame.getState().pause(); useGame.getState().setError('The graphics engine needs a fresh start. Your saved cars and records are safe.'); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => gl.domElement.removeEventListener('webglcontextlost', lost);
  }, [gl, tier]);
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
  const phoneAuto = device.phone && quality === 'auto';
  const storageKey = 'windway-detail-v1-' + map.id;
  const initial = useMemo(() => phoneAuto && device.shadows ? readDetail(storageKey, device.budget ? 2 : 0) : 3,
    [phoneAuto, device, storageKey, runId]);
  const profile = useMemo(() => tierProfile(quality, device, initial), [quality, device, initial]);
  const paced = !!device.phone && status === 'running';
  activeTier.phone = !!device.phone;
  activeTier.richMaterials = profile.richMaterials; activeTier.ambient = profile.ambient;
  const racing = page === 'race' || page === 'results' || (['settings', 'howto'].includes(page) && returnPage === 'race' && status === 'paused');
  useEffect(() => { if (racing) preloadGrid(); }, [racing]);
  useEffect(() => { loadWorld(map.id); }, [map.id]);
  const error = useCallback((issue: Error) => useGame.getState().setError(issue.message || 'The valley could not load. Please try again.'), []);
  return <><ViewerErrorBoundary key={`${attempt}-${selectedMap}`} resetKey={`${attempt}-${selectedMap}`} onError={error}>
    <Canvas
      shadows={profile.shadows ? 'soft' : false} dpr={profile.dpr[1]}
      frameloop={paced ? 'never' : ['paused', 'recovering'].includes(status) || ['map', 'settings', 'howto'].includes(page) ? 'demand' : 'always'}
      camera={{ fov: 42, near: 0.1, far: map.id === 'snow' ? 4500 : map.id === 'alpine' ? 1200 : 900, position: [START.point.x + 12, START.point.y + 7, START.point.z + 17] }}
      gl={{ antialias: profile.antialias, powerPreference: 'high-performance', stencil: false, toneMapping: filmLook, toneMappingExposure: 1.05 }}
    >
      <ContextMonitor tier={profile.tier} />
      {device.phone && <PhoneFrames running={paced} />}
      {device.phone && quality !== 'high'
        ? <PhoneQuality key={runId} storageKey={phoneAuto && device.shadows ? storageKey : ''} initial={initial} />
        : <AdaptiveResolution range={profile.dpr} />}
      <Suspense fallback={null}>
        <Physics key={selectedLevel} gravity={[0, -18, 0]} timeStep={1 / 60} paused={status !== 'running'} interpolate>
          <WorldStage mapId={map.id} profile={profile} />
          {racing ? <Vehicle key={runId} /> : <Showcase />}
        </Physics>
        {status === 'intro' && <RaceIntro key={`intro-${runId}`} />}{page === 'results' && <Podium />}
        {racing && <><ChaseCamera key={`camera-${runId}`} /><DrivingEffects key={`effects-${runId}`} /></>}
      </Suspense>
    </Canvas>
  </ViewerErrorBoundary><SceneLoading /></>;
}
