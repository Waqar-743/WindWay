import { useEffect } from 'react';
import { useGame } from '../game/store';

/** Opening sequence. Mounted while status is 'intro'; owns the camera until finishIntro(). */
export function RaceIntro() {
  useEffect(() => { useGame.getState().finishIntro(); }, []);
  return null;
}

/** Closing 3D ceremony behind the results page. */
export function Podium() { return null; }
