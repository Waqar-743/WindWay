import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import './landing.css';
import F1Preview from './F1Preview';
import { RouteMap } from './RouteMap';
import Route3DShowcase from './Route3DShowcase';
import { GAME_CARS } from './config';
import { installSiteMotion } from './siteMotion';

type MapId = 'alpine' | 'jungle' | 'snow' | 'town';
type Pack = 'cartoon-pack' | 'jungle-pack' | 'snow-pack' | 'branding';

export interface LandingStoryProps {
  selectedMap: string;
  selectedLevel?: number;
  levelSelector?: React.ReactNode;
  selectedCarName: string;
  reducedMotion?: boolean;
  onChooseMap: (id: string) => void;
  onExploreMap: (id: string) => void;
  onStartMap: (id: string) => void;
  onGarage: () => void;
}

interface RoadStory {
  id: MapId;
  number: string;
  code: string;
  name: string;
  region: string;
  coordinates: string;
  pack: Pack;
  discipline: string;
  difficulty: 1 | 2 | 3;
  title: string;
  short: string;
  description: string;
  surface: string;
  facts: { value: string; label: string }[];
  details: { icon: string; title: string; description: string }[];
  cast: { icon: string; pack?: Pack; label: string }[];
}

const BASE = import.meta.env.BASE_URL;

const ROAD_STORIES: RoadStory[] = [
  {
    id: 'alpine', number: '01', code: 'ALP', name: 'The alpine loop', region: 'Windway Valley', coordinates: '46° 34′ N / 09° 52′ E',
    pack: 'cartoon-pack', discipline: 'Circuit · 1 lap', difficulty: 1, title: 'Open valley. Technical heart.',
    short: 'Village streets, timber crossings and a fast lap beneath the peaks.',
    description: 'A flowing circuit through the original Windway Valley. Link fast sweepers with the tighter village section, stay precise over two timber bridges and commit to the golden boost jump. The scenery invites you to breathe out; the stopwatch does not.',
    surface: 'Alpine asphalt · valley bridges',
    facts: [{ value: '01', label: 'Complete lap' }, { value: '08', label: 'Ordered gates' }, { value: 'Boost', label: 'On-road jump' }],
    details: [
      { icon: 'wooden-bridge', title: 'Timber over water', description: 'Square the car before the bridge. The approach is quick, the rails are solid and the river is never a shortcut.' },
      { icon: 'jump-ramp', title: 'Commit to the jump', description: 'The on-road ramp rewards a clean entry with extra speed and airtime. Settle the chassis before you turn back in.' },
    ],
    cast: [{ icon: 'eagle-soaring', label: 'Alpine airspace' }, { icon: 'mountain-goat', label: 'Ridge residents' }, { icon: 'wild-haired-driver', label: 'Your road crew' }],
  },
  {
    id: 'jungle', number: '02', code: 'CNP', name: 'Canopy Run', region: 'Jungle Reserve', coordinates: '03° 08′ S / 60° 01′ W',
    pack: 'jungle-pack', discipline: 'Circuit · 2 laps', difficulty: 2, title: 'Two laps. Zero idle moments.',
    short: 'Shaded switchbacks, river water and a dense tropical racing line.',
    description: 'The valley opens up; the jungle closes in. Canopy Run strings together shaded corners, narrow riverside sections and a warm marigold launch ramp. Two laps turn discovery into rhythm: learn the road first, then take the time back.',
    surface: 'Dense canopy · golden river',
    facts: [{ value: '02', label: 'Full laps' }, { value: '08', label: 'Gates each lap' }, { value: 'Dense', label: 'Tropical canopy' }],
    details: [
      { icon: 'stop-station', title: 'Read the clearing', description: 'The ranger station marks a brief opening in the canopy. Keep the exit clean; wildlife stays beyond the racing line.' },
      { icon: 'boost-ramp', title: 'Marigold launch', description: 'Line up early and approach straight. The ramp sits on the circuit, ready to turn a settled entry into a fast flight.' },
    ],
    cast: [{ icon: 'toucan', label: 'Canopy spotters' }, { icon: 'lion', label: 'Reserve locals' }, { icon: 'waqar', label: 'Jungle road crew' }],
  },
  {
    id: 'snow', number: '03', code: 'FBA', name: 'Frostbite Ascent', region: 'Whiteout Ridge', coordinates: '46° 51′ N / 09° 31′ E',
    pack: 'snow-pack', discipline: 'Expert · summit climb', difficulty: 3, title: 'A mountain measured in nerve.',
    short: 'Low-grip switchbacks on a relentless one-way climb to the summit.',
    description: 'No return lap. No easy descent. Frostbite Ascent climbs through 6.44 km of exposed switchbacks, packed snow and changing grip. Read eight ice zones, thread fifteen snow-block hurdles and make each of the sixteen gates count on the way above the cloud line.',
    surface: '362 m gain · Nordic village & glaciers',
    facts: [{ value: '6.44', label: 'Kilometres' }, { value: '+362', label: 'Metres climbed' }, { value: '16', label: 'Gates to summit' }],
    details: [
      { icon: 'ice-warning', title: 'Grip is a moving target', description: 'Blue ice reduces braking and lateral response. Slow down before the surface changes, then use small, deliberate inputs.' },
      { icon: 'slalom-gate', title: 'Find the passing lane', description: 'Solid snow blocks alternate across the route. Read the gap two turns ahead instead of charging the centre.' },
    ],
    cast: [{ icon: 'polar-bear', pack: 'branding', label: 'Glacier polar bears' }, { icon: 'mountain-hut', label: 'Nordic village homes' }, { icon: 'summit-trophy', label: 'The summit reward' }],
  },
  {
    id: 'town', number: '04', code: 'OLD', name: 'Old Town', region: 'Foundry Quarter', coordinates: 'Market Square',
    pack: 'cartoon-pack', discipline: 'Street circuit · 1 lap', difficulty: 2, title: 'Last light on Market Square.',
    short: 'A street sprint past brick hotels, iron fences and old motor shops.',
    description: 'Leave the square under amber light. Watch the gaps between shopfronts for the next bend and brake early on the approach to the factory district.',
    surface: 'Weathered asphalt · city streets',
    facts: [{ value: '01', label: 'Complete lap' }, { value: '08', label: 'Ordered gates' }, { value: '1936', label: 'Corner café' }],
    details: [
      { icon: 'checkpoint', title: 'Mind the kerb', description: 'Use the iron lamps to judge the edge of the street.' },
      { icon: 'jump-ramp', title: 'Market straight', description: 'Take the ramp before the road bends into the old factory district.' },
    ],
    cast: [{ icon: 'wild-haired-driver', label: 'Street crew' }],
  },
];

const TICKER = ['Four worlds', '24 challenges', 'Two machines', 'Free in your browser', 'Offline on Android', 'Drift · Boost · Climb', 'Beat your own best'];

const FEATURES = [
  { code: 'PHYSICS', title: 'Grip you can feel', text: 'Surface-dependent traction: asphalt bites, packed snow slides and blue ice punishes a heavy right foot.' },
  { code: 'MOMENTUM', title: 'Drift, boost, fly', text: 'Hold the handbrake to rotate the car, hit on-road boost ramps for airtime and land it back on the racing line.' },
  { code: 'RECOVERY', title: 'Never game over', text: 'Miss a corner and you return to your last earned gate. The clock keeps running, so every mistake still counts.' },
];

const CONTROLS = [
  { keys: ['W', 'A', 'S', 'D'], label: 'Drive & steer' },
  { keys: ['SPACE'], label: 'Handbrake drift' },
  { keys: ['R'], label: 'Back to road' },
  { keys: ['C'], label: 'Switch camera' },
  { keys: ['ESC'], label: 'Pause' },
];

const delay = (index: number, step = 90): CSSProperties => ({ '--d': `${index * step}ms` } as CSSProperties);

function Illustration({ pack, name, className = '', alt = '' }: { pack: Pack; name: string; className?: string; alt?: string }) {
  return <img src={`${BASE}${pack}/${name}.svg`} alt={alt} className={className} loading="lazy" decoding="async" draggable={false} width="256" height="256" />;
}

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg className="wl-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={diagonal ? 'M6 18 18 6M8 6h10v10' : 'M4 12h16m-6-6 6 6-6 6'} stroke="currentColor" strokeWidth="2" strokeLinecap="square" /></svg>;
}

function BrandMark() {
  return <svg className="wl-brand-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30 16 9h5l-4 11h10l5-11h5l-8 21h-5l4-11H18l-5 11Z" fill="currentColor" /></svg>;
}

/** Splits a heading into masked words so each one can rise into place. */
function Words({ text, offset = 0 }: { text: string; offset?: number }) {
  return <>{text.split(' ').map((word, i) => <span key={`${word}-${i}`}>{i > 0 && ' '}<span className="wl-word"><span style={delay(i + offset, 70)}>{word}</span></span></span>)}</>;
}

/** Hooks live here so LandingStory itself stays a plain element factory. */
let introPlayed = false;
function MotionRoot({ className, reducedMotion, children }: { className: string; reducedMotion?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  // The intro sequence plays once per visit, not every time the visitor returns from the garage.
  const intro = useRef(!introPlayed && !reducedMotion);
  useEffect(() => { introPlayed = true; }, []);
  useEffect(() => (root.current ? installSiteMotion(root.current, { reducedMotion }) : undefined), [reducedMotion]);
  return <div ref={root} className={`${className}${intro.current ? ' has-intro' : ''}`}>{children}</div>;
}

function Difficulty({ level }: { level: number }) {
  return <span className="wl-difficulty" aria-label={`Difficulty ${level} of 3`}>{[1, 2, 3].map((bar) => <i key={bar} className={bar <= level ? 'on' : ''} />)}</span>;
}

function RoadChapter({ story, selected, reducedMotion, onStart, onExplore }: { story: RoadStory; selected: boolean; reducedMotion?: boolean; onStart: () => void; onExplore: () => void }) {
  return <article className={`wl-chapter wl-chapter-${story.id}`} id={`road-${story.id}`} aria-labelledby={`title-${story.id}`}>
    <div className="wl-chapter-banner" data-parallax>
      <img className="wl-chapter-shot" src={`${BASE}site/route-${story.id}.webp`} alt={`In-game view of ${story.name}`} width="1600" height="900" loading="lazy" decoding="async" draggable={false} />
      <span className="wl-chapter-number" aria-hidden="true">{story.number}</span>
      <div className="wl-chapter-headline">
        <p className="wl-kicker" data-reveal>World {story.number} <i /> {story.region} <i /> {story.coordinates}</p>
        <h2 id={`title-${story.id}`} data-reveal><Words text={story.name} /></h2>
        <p className="wl-chapter-title" data-reveal style={delay(3)}>{story.title}</p>
      </div>
      {selected && <span className="wl-selected-chip"><i />Selected for your next drive</span>}
    </div>

    <div className="wl-chapter-body">
      <div className="wl-chapter-copy">
        <p className="wl-body" data-reveal>{story.description}</p>
        <dl className="wl-chapter-facts">{story.facts.map((fact, i) => <div key={fact.label} data-reveal style={delay(i)}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
        <div className="wl-chapter-actions" data-reveal style={delay(2)}>
          <button type="button" className="wl-btn wl-btn-primary" onClick={onStart}><span>Drive this route</span><Arrow diagonal /></button>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={onExplore}><span>Route intel</span><Arrow /></button>
        </div>
        <ul className="wl-chapter-details">{story.details.map((detail, i) => <li key={detail.title} data-reveal style={delay(i)}><Illustration pack={story.pack} name={detail.icon} /><div><h3>{detail.title}</h3><p>{detail.description}</p></div></li>)}</ul>
      </div>
      <div className="wl-chapter-visuals">
        <figure className="wl-diorama" data-reveal>
          <Route3DShowcase id={story.id} reducedMotion={reducedMotion} />
          <figcaption><span><i />Live 3D diorama · hover to orbit</span><span>{story.surface}</span></figcaption>
          <span className="wl-corners" aria-hidden="true" />
        </figure>
        <div className="wl-chapter-map" data-reveal style={delay(1)}><RouteMap mapId={story.id} compact showTelemetry={false} /></div>
      </div>
    </div>

    <div className="wl-cast">
      <span className="wl-kicker">Locals of world {story.number}</span>
      <div>{story.cast.map((character, i) => <figure key={character.icon} data-reveal style={delay(i)}><Illustration pack={character.pack ?? story.pack} name={character.icon} alt={character.label} /><figcaption>{character.label}</figcaption></figure>)}</div>
      <a href={`${BASE}${story.pack}/`}>Open the {story.id === 'alpine' ? 'alpine' : story.id === 'snow' ? 'winter' : 'jungle'} art collection<Arrow diagonal /></a>
    </div>
  </article>;
}

export default function LandingStory({ selectedMap, levelSelector, selectedCarName, reducedMotion, onChooseMap, onExploreMap, onStartMap, onGarage }: LandingStoryProps) {
  const chosen = ROAD_STORIES.find((road) => road.id === selectedMap) ?? ROAD_STORIES[0];
  const [fast, grip] = GAME_CARS;
  return <MotionRoot className={`windway-landing landing-${chosen.id}`} reducedMotion={reducedMotion}>
    <div className="wl-intro" aria-hidden="true"><div className="wl-intro-inner"><BrandMark /><strong>WINDWAY</strong><span className="wl-intro-bar"><i /></span><small>Loading four worlds</small></div></div>
    <div className="wl-progress" aria-hidden="true"><span data-progress-bar /></div>
    <div className="wl-grain" aria-hidden="true" />
    <a className="wl-skip" href="#the-roads">Skip to the roads</a>

    <header className="wl-header" data-header data-hidden="false" data-solid="false">
      <a href="#windway-main" className="wl-brand" aria-label="Windway, back to the start"><BrandMark /><span>WINDWAY<small>Drive beyond the expected</small></span></a>
      <nav aria-label="Windway landing navigation">
        <a href="#the-roads"><span>Worlds</span></a>
        <a href="#gameplay"><span>Gameplay</span></a>
        <a href="#machines"><span>Machines</span></a>
        <a href="#first-drive"><span>Briefing</span></a>
        <a href="?mobile=1"><span>Android</span></a>
        <a href="#the-story"><span>Project</span></a>
      </nav>
      <div className="wl-header-actions">
        <a className="wl-source" href="https://github.com/Waqar-743/WindWay" target="_blank" rel="noreferrer" aria-label="Windway source code on GitHub"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.46-1.11-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" /></svg></a>
        <button type="button" className="wl-header-play" onClick={() => onStartMap(chosen.id)}><span>Play free</span></button>
      </div>
    </header>

    <main id="windway-main">
      <section className="wl-hero" aria-labelledby="windway-title" data-hero data-parallax>
        <div className="wl-hero-media" aria-hidden="true">
          <picture><source type="image/webp" srcSet={`${BASE}branding/windway-hero-jungle-640.webp 640w, ${BASE}branding/windway-hero-jungle-1024.webp 1024w, ${BASE}branding/windway-hero-jungle.webp 1672w`} sizes="100vw" /><img src={`${BASE}branding/windway-hero-jungle.jpg`} width="1672" height="941" alt="" loading="eager" {...{ fetchpriority: 'high' }} decoding="async" draggable={false} /></picture>
          <span className="wl-hero-shade" />
          <span className="wl-speedlines" />
          <span className="wl-scanlines" />
        </div>
        <div className="wl-hero-copy">
          <p className="wl-tag wl-enter" style={delay(1)}><span className="wl-live" />Season 01 <b>/</b> Now playable in your browser</p>
          <h1 id="windway-title" data-page-title tabIndex={-1}>
            <span className="wl-line"><span className="wl-enter" style={delay(2)}>Every road</span></span>
            <span className="wl-line"><span className="wl-enter" style={delay(3)}>has a <em>pulse.</em></span></span>
          </h1>
          <p className="wl-hero-intro wl-enter" style={delay(5)}>Four roads. Five racers. Choose your car and fight for first place.</p>
          <div className="wl-hero-actions wl-enter" style={delay(6)}>
            <button type="button" className="wl-btn wl-btn-primary wl-btn-xl wl-hero-drive" data-magnetic onClick={() => onStartMap(chosen.id)}><span>Start your drive</span><Arrow diagonal /></button>
            <button type="button" className="wl-btn wl-btn-ghost wl-btn-xl" onClick={onGarage} aria-label={`Choose your car. Selected car: ${selectedCarName}`}><span>Configure your car</span><Arrow /></button>
          </div>
          <ul className="wl-hero-badges wl-enter" style={delay(7)}><li>Free to play</li><li>No download</li><li>Offline on Android</li></ul>
        </div>
        <aside className="wl-hero-hud wl-enter" style={delay(8)} aria-label="Your next drive">
          <span className="wl-corners" aria-hidden="true" />
          <p className="wl-kicker">Next drive <i /> World {chosen.number}</p>
          <strong>{chosen.name}</strong>
          <dl><div><dt>Region</dt><dd>{chosen.region}</dd></div><div><dt>Format</dt><dd>{chosen.discipline}</dd></div><div><dt>Machine</dt><dd>{selectedCarName}</dd></div></dl>
          <a href={`#road-${chosen.id}`}>View route<Arrow /></a>
        </aside>
        <a className="wl-scroll-cue" href="#the-roads" aria-label="Scroll to the worlds"><span>Scroll</span><i /></a>
      </section>

      <div className="wl-ticker" aria-hidden="true"><div className="wl-ticker-track">{[...TICKER, ...TICKER].map((item, i) => <span key={i}>{item}<b>✦</b></span>)}</div></div>

      <section className="wl-stats" aria-label="Windway at a glance">
        {[{ value: 3, label: 'Worlds to master', pad: 2 }, { value: 18, label: 'Progressive challenges', pad: 2 }, { value: 2, label: 'Race-bred machines', pad: 2 }, { value: 6.44, label: 'Km summit climb', decimals: 2 }].map((stat, i) => <div key={stat.label} data-reveal style={delay(i)}>
          <strong data-count={stat.value} data-pad={stat.pad} data-decimals={stat.decimals}>{stat.decimals ? stat.value.toFixed(stat.decimals) : String(stat.value).padStart(stat.pad ?? 0, '0')}</strong>
          <span>{stat.label}</span>
        </div>)}
      </section>

      <section className="wl-route-picker" id="the-roads" aria-labelledby="roads-title">
        <div className="wl-section-heading">
          <p className="wl-kicker" data-reveal>Select your world <i /> 01—04</p>
          <h2 id="roads-title" data-reveal><Words text="Choose your" /><em><Words text="element." offset={2} /></em></h2>
          <p className="wl-lede" data-reveal style={delay(2)}>Every world changes more than the view. Read the surface, learn the rhythm and adapt your driving.</p>
        </div>
        <fieldset><legend className="wl-sr">Choose your road</legend><div className="wl-route-grid">{ROAD_STORIES.map((road, i) => <div className={`wl-route-card wl-route-card-${road.id}`} key={road.id} data-reveal style={delay(i, 120)}>
          <button type="button" data-tilt aria-pressed={chosen.id === road.id} onClick={() => onChooseMap(road.id)} aria-label={`Select ${road.name}`}>
            <span className="wl-route-media"><img src={`${BASE}site/route-${road.id}-800.webp`} alt="" width="800" height="450" loading="lazy" decoding="async" draggable={false} /></span>
            <span className="wl-route-top"><span className="wl-route-number">{road.number}</span><span className="wl-route-state">{chosen.id === road.id ? 'Selected' : 'Select'}</span></span>
            <span className="wl-route-label"><small>{road.code} <i /> {road.region}</small><strong>{road.name}</strong><span>{road.short}</span></span>
            <span className="wl-route-meta"><span>{road.discipline}</span><Difficulty level={road.difficulty} /></span>
          </button>
          <button type="button" className="wl-route-detail" onClick={() => onExploreMap(road.id)}>Route intelligence<Arrow diagonal /></button>
        </div>)}</div></fieldset>
        {levelSelector && <div className="wl-levels" data-reveal>{levelSelector}</div>}
      </section>

      <section className="wl-gameplay" id="gameplay" aria-labelledby="gameplay-title" data-pin data-steps={FEATURES.length}>
        <div className="wl-gameplay-stage">
          <div className="wl-gameplay-copy">
            <p className="wl-kicker">From the driver’s seat <i /> Live capture</p>
            <h2 id="gameplay-title">Built to be <em>driven.</em></h2>
            <ol className="wl-feature-list">{FEATURES.map((feature, i) => <li key={feature.code} className={`wl-feature wl-feature-${i}`}>
              <span className="wl-feature-index">0{i + 1}</span>
              <div><small>{feature.code}</small><h3>{feature.title}</h3><p>{feature.text}</p></div>
            </li>)}</ol>
            <div className="wl-gameplay-meter" aria-hidden="true"><span /></div>
          </div>
          <div className="wl-gameplay-film"><F1Preview reducedMotion={reducedMotion} /><span className="wl-corners" aria-hidden="true" /></div>
        </div>
      </section>

      <div className="wl-worlds">
        <div className="wl-section-heading wl-worlds-heading">
          <p className="wl-kicker" data-reveal>The worlds <i /> Field guide</p>
          <h2 data-reveal><Words text="Four roads." /><em><Words text="Four tempers." offset={2} /></em></h2>
        </div>
        {ROAD_STORIES.map((story) => <RoadChapter key={story.id} story={story} selected={chosen.id === story.id} reducedMotion={reducedMotion} onStart={() => onStartMap(story.id)} onExplore={() => onExploreMap(story.id)} />)}
      </div>

      <section className="wl-machines" id="machines" aria-labelledby="garage-title">
        <div className="wl-section-heading">
          <p className="wl-kicker" data-reveal>The garage <i /> Select your machine</p>
          <h2 id="garage-title" data-reveal><Words text="Two cars." /><em><Words text="Two temperaments." offset={2} /></em></h2>
          <p className="wl-lede" data-reveal style={delay(2)}>Pick a car and a finish, then feel the difference where it matters: turn-in, traction and the seconds between corners.</p>
        </div>
        <div className="wl-car-grid">{[
          { car: fast, image: 'car-mclaren', tag: 'Agile / instant', text: 'Lively acceleration and a quick response for drivers who like to place the nose with intent.' },
          { car: grip, image: 'car-mercedes', tag: 'Planted / precise', text: 'Higher grip and stronger braking for a composed, confident attack through faster bends.' },
        ].map(({ car, image, tag, text }, i) => <article className="wl-car" key={car.id} data-reveal style={delay(i, 140)}>
          <div className="wl-car-media"><img src={`${BASE}site/${image}.webp`} alt={`${car.name} in the Windway garage`} width="1000" height="562" loading="lazy" decoding="async" draggable={false} /><span className="wl-car-number" aria-hidden="true">{car.number}</span></div>
          <div className="wl-car-body">
            <p className="wl-kicker">{tag}</p>
            <h3>{car.name}</h3>
            <p>{text}</p>
            <dl className="wl-car-stats">{[
              { label: 'Top speed', value: `${Math.round(car.topSpeed * 3.6)} km/h`, ratio: car.topSpeed / 55 },
              { label: 'Acceleration', value: `${car.acceleration} m/s²`, ratio: car.acceleration / 18 },
              { label: 'Grip', value: `${car.grip} / 12`, ratio: car.grip / 12 },
            ].map((stat) => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd><span className="wl-bar"><i style={{ '--w': stat.ratio } as CSSProperties} /></span></div>)}</dl>
          </div>
        </article>)}</div>
        <div className="wl-machines-cta" data-reveal><button type="button" className="wl-btn wl-btn-primary wl-btn-xl" onClick={onGarage}><span>Enter the garage</span><Arrow diagonal /></button><span>Paint, compare and spin both cars in 3D.</span></div>
      </section>

      <section className="wl-first-drive" id="first-drive" aria-labelledby="first-drive-title">
        <div className="wl-section-heading">
          <p className="wl-kicker" data-reveal>Driver briefing <i /> 90 seconds to green</p>
          <h2 id="first-drive-title" data-reveal><Words text="Know the road." /><em><Words text="Then let go." offset={3} /></em></h2>
        </div>
        <div className="wl-briefing">
          <div className="wl-keys" data-reveal>{CONTROLS.map((control, i) => <div key={control.label} className="wl-key-row" style={delay(i, 110)}><span>{control.keys.map((key) => <kbd key={key} className={key === 'SPACE' ? 'wide' : ''}>{key}</kbd>)}</span><small>{control.label}</small></div>)}<p className="wl-keys-note">Touch steering and pedals appear automatically on phones and tablets.</p></div>
          <div className="wl-driving-notes">
            {[
              { tag: '01 / Objective', title: 'The gates tell the real story.', text: 'Pass every checkpoint in order. Complete the lap target in the valley and jungle, or clear the final summit gate on Frostbite Ascent.' },
              { tag: '02 / Progression', title: 'Six levels per world.', text: 'Each level narrows the road, adds gates and brings more obstacles. Every level keeps its own personal best.' },
              { tag: '03 / Recovery', title: 'A missed corner is not the end.', text: 'Return to your latest earned gate with R. The clock stays honest while you reset, so clean lines still win.' },
            ].map((note, i) => <article key={note.tag} data-reveal style={delay(i, 120)}><span>{note.tag}</span><h3>{note.title}</h3><p>{note.text}</p></article>)}
          </div>
        </div>
      </section>

      <section className="wl-origin" id="the-story" aria-labelledby="origin-title">
        <div className="wl-origin-copy">
          <p className="wl-kicker" data-reveal>The project <i /> Built in the open</p>
          <h2 id="origin-title" data-reveal><Words text="From looking at cars" /><em><Words text="to finding a line." offset={4} /></em></h2>
          <p className="wl-body" data-reveal>Windway began as a 3D car viewer and became a place to drive. One valley grew into four complete environments, each with its own route, hazards and pace.</p>
          <p className="wl-body" data-reveal>It remains an independent project: hand-built SVG characters, locally rendered worlds and a fascination with turning “what if?” into something you can play.</p>
          <a className="wl-signature" href="https://github.com/Waqar-743" target="_blank" rel="noreferrer" data-reveal>Waqar Ahmed<span>Creator & developer<Arrow diagonal /></span></a>
        </div>
        <div className="wl-faq">
          {[
            { title: 'Nothing to install', text: 'No account needed. WebGL renders everything in your browser, and game assets load only when you enter a driving scene.' },
            { title: 'Your records stay yours', text: 'Preferences and best times save locally on this device. Every world, car and level keeps its own record.' },
            { title: 'Independent by design', text: 'Windway is not an official Formula 1 game. Community car models are credited separately, with their original license terms preserved.', link: true },
          ].map((item, i) => <article key={item.title} data-reveal style={delay(i, 110)}><span>0{i + 1}</span><div><h3>{item.title}</h3><p>{item.text}</p>{item.link && <a href={`${BASE}MODEL_CREDITS.md`} target="_blank" rel="noreferrer">Model credits & licenses<Arrow diagonal /></a>}</div></article>)}
        </div>
      </section>

      <section className="wl-last-call" aria-labelledby="last-call-title">
        <div className="wl-last-call-bg" aria-hidden="true"><img src={`${BASE}site/route-${chosen.id}.webp`} alt="" width="1600" height="900" loading="lazy" decoding="async" draggable={false} /></div>
        <div className="wl-last-call-copy">
          <p className="wl-kicker" data-reveal>Engine ready <i /> World {chosen.number}</p>
          <h2 id="last-call-title" data-reveal><Words text="Make your" /><em><Words text="first move." offset={2} /></em></h2>
          <p className="wl-last-call-setup" data-reveal>{chosen.name} <span>/</span> {selectedCarName}</p>
          <button type="button" className="wl-btn wl-btn-primary wl-btn-xl" data-magnetic onClick={() => onStartMap(chosen.id)}><span>Let’s drive</span><Arrow diagonal /></button>
        </div>
        <div className="wl-last-call-route" data-reveal><RouteMap mapId={chosen.id} compact showTelemetry={false} /></div>
      </section>
    </main>

    <footer className="wl-footer">
      <div className="wl-footer-top">
        <p>Designed and developed by <a href="https://github.com/Waqar-743" target="_blank" rel="noreferrer">Waqar Ahmed</a>.<br />Four worlds. Five racers. Your next line.</p>
        <nav aria-label="Footer">
          <a href="https://github.com/Waqar-743/WindWay" target="_blank" rel="noreferrer">GitHub repository<Arrow diagonal /></a>
          <a href={`${BASE}MODEL_CREDITS.md`} target="_blank" rel="noreferrer">Model credits & licenses<Arrow diagonal /></a>
          <a href="?mobile=1">Android app preview<Arrow diagonal /></a>
          <a href="#windway-main">Back to the start<Arrow /></a>
        </nav>
      </div>
      <a className="wl-footer-wordmark" href="#windway-main" aria-label="Windway, back to the start" data-reveal>WINDWAY</a>
      <div className="wl-footer-base"><span>© Windway · Independent project</span><span>Not affiliated with Formula 1</span></div>
    </footer>
  </MotionRoot>;
}
