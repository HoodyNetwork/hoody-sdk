// A live picture in a small frame. The browser's screen takes the size of the frame that shows it, so a tile would shrink the
// real screen (326 x 181, seen on hoody.com) under the agent that works in it. Here it always gets the size its window was
// started with (inside/start.ts), drawn smaller or larger as a whole, so no edge of the window is cut off.
import { useCallback, useState, type ReactNode } from 'react';
import { SCREEN } from './inside/start';
import s from './wall.module.css';

export function Small({ children }: { children: ReactNode }) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const box = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const watch = new ResizeObserver(([entry]) => {
      const { width = 0, height = 0 } = entry?.contentRect ?? {};
      if (width && height) setSize({ width, height });
    });
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const scale = size ? Math.min(size.width / SCREEN.width, size.height / SCREEN.height) : 1;
  return <div ref={box} className={s.small}>
    {size && <div style={{ inlineSize: SCREEN.width, blockSize: SCREEN.height, left: (size.width - SCREEN.width * scale) / 2, transform: `scale(${scale})` }}>{children}</div>}
  </div>;
}
