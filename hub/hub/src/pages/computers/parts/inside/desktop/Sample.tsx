// The sample only, never in a real build: nothing answers a desktop's made-up address there, so a still Linux desktop on Hoody's
// own wallpaper lies over the frame. Desktop 1 has a project open (as the Overview's picture), every other one has nothing open.
import { fixtureModeActive } from '@core';
import { useEffect, useState } from 'react';
import d from './desktop.module.css';

type Pieces = typeof import('./fixtures.pieces');

export function SampleDesktop({ url }: { url: string }) {
  const [pieces, setPieces] = useState<Pieces | null>(null);
  const on = __HUB_FIXTURES__ && fixtureModeActive();
  useEffect(() => {
    if (!__HUB_FIXTURES__ || !on) return undefined;
    let live = true;
    void import('./fixtures.pieces').then((p) => { if (live) setPieces(p); });
    return () => { live = false; };
  }, [on]);
  if (!pieces) return null;
  const open = /-desktop-1\./.test(url);
  return (
    <div className={d.sample} aria-hidden="true">
      <img className={d.wall} src={pieces.WALL} alt="" />
      {open ? <img className={d.windows} src={pieces.WINDOWS} alt="" /> : null}
      <span className={d.tasks}>{open ? <img src={pieces.TASKS} alt="" /> : <i />}<img src={pieces.CLOCK} alt="" /></span>
    </div>
  );
}
