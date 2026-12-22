import { useEffect, useRef, useState } from 'react';
import { DIFFICULTY, type Difficulty } from './difficulty';
import { GAME_MAPS, mapById, type GameMap } from './maps';

export default function RacePicker({ initial, initialDifficulty, close, onStart }: {
  initial: string; initialDifficulty: Difficulty; close: () => void;
  onStart: (route: GameMap['id'], difficulty: Difficulty) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [route, setRoute] = useState(mapById(initial).id);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog className="race-picker" ref={dialog} aria-labelledby="picker-title" onCancel={close}>
    <button className="picker-close" aria-label="Close" onClick={close}>×</button>
    <p className="ww-eyebrow">Windway / Eight-car race</p>
    <h2 id="picker-title">Choose your road</h2>
    <div className="picker-maps">{GAME_MAPS.map(map =>
      <button key={map.id} aria-pressed={map.id === route} onClick={() => setRoute(map.id)}>
        <img src={import.meta.env.BASE_URL + 'site/route-' + map.id + '-800.webp'} alt="" />
        <strong>{map.name}</strong>
        <small>{map.mode === 'ascent' ? 'Summit climb' : map.laps === 1 ? '1 lap' : '2 laps'}</small>
      </button>)}</div>
    <fieldset><legend>AI difficulty</legend>
      {(Object.keys(DIFFICULTY) as Difficulty[]).map(level => <button key={level} aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}>{level}</button>)}
    </fieldset>
    <div className="picker-foot"><span>Gold boxes give 100 pts + boost, shield or item. Press F or tap Fire.</span>
      <button className="ww-button ww-primary" onClick={() => onStart(route, difficulty)}>Start Race ↗</button></div>
  </dialog>;
}
