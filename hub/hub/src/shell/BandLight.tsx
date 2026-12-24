// The box of the light under the pointer (bandLight.ts), behind everything on a page that shows the look's picture clear
// (kit/page.ts `wallpaper`). It draws nothing by itself and is not there for a finger, in Performance mode, in
// forced colours or for a person who saves data; a look without a lit picture (tokens.css --page-light) gets no listener.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useMedia } from '@kit/media';
import { usePerf } from '@kit/perf';
import { followPointer } from './bandLight';
import { saveData } from './preload';
import s from './AppShell.module.css';

const drawnLook = () => `${document.documentElement.getAttribute('data-hx-look') ?? ''} ${document.documentElement.getAttribute('data-hx-theme') ?? ''}`;
const subscribeLook = (onChange: () => void): (() => void) => {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hx-look', 'data-hx-theme'] });
  return () => mo.disconnect();
};
const none = () => '';

export function BandLight() {
  const box = useRef<HTMLDivElement>(null);
  const look = useSyncExternalStore(subscribeLook, drawnLook, none);
  const mouse = useMedia('(hover: hover) and (pointer: fine)');
  const plain = useMedia('(forced-colors: active), (prefers-reduced-data: reduce)');
  const perf = usePerf().on;
  const on = mouse && !plain && !perf && !saveData();
  useEffect(() => {
    const host = box.current;
    const area = host?.parentElement;
    if (!on || !host || !area) return;
    const picture = getComputedStyle(document.documentElement).getPropertyValue('--page-light').trim();
    if (!picture || picture === 'none') return;
    return followPointer(area, host, { band: s.band!, on: s.bandOn! });
  }, [on, look]);
  return on ? <div ref={box} className={s.bandLight} aria-hidden="true" /> : null;
}
