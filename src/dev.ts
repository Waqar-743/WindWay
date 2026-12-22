import { useGame } from './game/store';

/** Development-only shortcuts: ?go starts a race, &skipIntro goes straight to the lights, &page=garage opens a page. */
const query = new URLSearchParams(window.location.search);
Object.assign(window, { useGame });
if (query.has('three')) void import('@react-three/fiber').then((fiber) => Object.assign(window, { roots: fiber._roots }));
if (query.has('skipIntro')) useGame.setState({ introSeen: useGame.getState().selectedMap });
if (query.has('page')) useGame.getState().navigate(query.get('page') as Parameters<ReturnType<typeof useGame.getState>['navigate']>[0]);
if (query.has('go')) setTimeout(() => useGame.getState().startRace(), 300);
