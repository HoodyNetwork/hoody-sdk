// A file's or folder's name under its icon (the Icons view): two lines at most, cut in the middle, the ending never broken
// (tileLines.ts). The whole name stands in its tooltip. Its direction is the name's own, not the page's.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { middleName } from '../kind';
import { tileLines } from './tileLines';
import s from './tileName.module.css';

let pen: CanvasRenderingContext2D | null | undefined;
/** Whether a text fits on one line of this element; null where nothing can be measured. */
function ruler(el: HTMLElement, width: number): ((text: string) => boolean) | null {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return null;
  const css = getComputedStyle(el);
  const font = css.font || `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  if (pen.font !== font) pen.font = font;
  const space = Number.parseFloat(css.letterSpacing) || 0;
  return (text) => pen!.measureText(text).width + space * text.length <= width - 1;
}

export function TileName({ name, title }: { name: string; title: string }): ReactNode {
  const box = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState<{ name: string; lines: readonly string[] } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let wide = 0;
    const put = (again = false) => {
      const width = el.clientWidth;
      if (width === 0 || (width === wide && !again)) return;
      wide = width;
      const fits = ruler(el, width);
      if (!fits) return;
      const lines = tileLines(name, fits);
      setCut((was) => (was?.name === name && was.lines.length === lines.length && was.lines.every((x, i) => x === lines[i]) ? was : { name, lines }));
    };
    put();
    // The text's own font can arrive after the first drawing.
    const again = () => put(true);
    document.fonts?.addEventListener('loadingdone', again);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => put());
    watch?.observe(el);
    return () => { document.fonts?.removeEventListener('loadingdone', again); watch?.disconnect(); };
  }, [name]);
  const lines = cut?.name === name ? cut.lines : null;
  return (
    <span ref={box} dir="auto" className={s.name} title={title}>
      {lines ? <><span className={s.line}>{lines[0]}</span>{lines[1] ? <><wbr /><span className={s.line}>{lines[1]}</span></> : null}</> : middleName(name)}
    </span>
  );
}
