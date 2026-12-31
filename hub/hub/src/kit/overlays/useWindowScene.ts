import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { openCount } from './shared';
import { windowArea, windowAreas, type WindowSceneName } from './windowAreas';
import './windowSky.css';

export const InWindow = createContext(false);

type Kind = 'ordinary' | 'small' | 'drawer' | 'danger';

export function useWindowScene(isOpen: boolean, kind: Kind, scene?: WindowSceneName) {
  const router = useRouter({ warn: false });
  const parent = useContext(InWindow);
  const [stacked, setStacked] = useState(false);
  // A sibling opened by a page action also sits above the current window. Sample
  // before useOverlayStack registers this opening, never on a busy or error render.
  const sample = () => setStacked(openCount('drawer') + openCount('over') + openCount('dialog') + openCount('sheet') > 0);
  useLayoutEffect(() => {
    if (isOpen) sample();
  }, [isOpen]);
  // A window that closes as this one opens (one leads to the other) is still counted above: its count goes with the
  // effects' cleanups, which have all run here, and this window is not counted yet. Then this one stands alone.
  useEffect(() => {
    if (isOpen) sample();
  }, [isOpen]);

  const area = windowArea(router?.state.location.pathname ?? '');
  const name = kind === 'danger' ? 'delete' : scene ?? area;
  const low = parent || stacked;
  return {
    name,
    sign: windowAreas[area][0],
    low,
    root: {
      'data-window-scene': name,
      'data-window-kind': kind,
      'data-window-sky': windowAreas[name][1],
      'data-window-low': low ? '' : undefined,
    },
  };
}
