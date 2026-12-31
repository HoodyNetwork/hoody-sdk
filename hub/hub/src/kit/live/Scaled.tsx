// A desktop in a small place. The real screen takes the size of the frame that shows it, so a small frame would shrink it under
// everybody who works on it. Under `from` pixels of width the frame keeps that width and is drawn smaller as a whole.
import { useCallback, useState, type ReactNode } from 'react';
import s from './live.module.css';

export function Scaled({ from, children }: { from: number; children: ReactNode }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const box = useCallback((node: HTMLDivElement | null) => {
    if (!node) return undefined;
    const read = (width: number, height: number) => { if (width && height) setSize({ width, height }); };
    read(node.clientWidth, node.clientHeight);
    if (typeof ResizeObserver !== 'function') return undefined;
    const watch = new ResizeObserver(([row]) => { if (row) read(row.contentRect.width, row.contentRect.height); });
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const scale = size && size.width < from ? size.width / from : 1;
  return (
    <div ref={box} className={s.scaled}>
      <div style={size && scale !== 1 ? { inlineSize: size.width / scale, blockSize: size.height / scale, transform: `scale(${scale})` } : { inlineSize: '100%', blockSize: '100%' }}>{children}</div>
    </div>
  );
}
