// Drawing: the picture of a place that is empty, waits or is done: one of the Hub's illustrations (kit/illus), or a ready-made
// Bot on whole pixels (shapes.ts). It explains what the place is for; it never stands beside dense work (a table, a terminal, settings rows).
// Always decoration for assistive technology: the words beside it say the same, and no drawing holds a word.
// A page passes it to EmptyState's `picture`, with the one drawing it shows, so the data loads with that page.
// At most 2 KB of source each; what needs more is a scene in its page's folder (HUB-GUIDE.md "Drawings and scenes").
// A ready-made Bot also stands beside its own words, and there it may do its one thing, one time (`play`).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Illustration } from '../illus/Illustration';
import { machine, type Art, type HelperTone } from './shapes';
import s from './Drawing.module.css';

export interface DrawingProps {
  /** What to draw: one of the kit's `art…` exports. */
  art: Art;
  /** Page pixels for one drawing pixel. Whole numbers only, so every pixel stays a square: where the place is too narrow for it,
   *  the drawing takes the next smaller whole number that fits (Drawing.module.css). 2 (the default) for every drawing that
   *  explains a place, so all of them have one grain; 3 for one that stands alone in a wide place. A ready-made Bot: 1 is 48 px, 2 is 96 px, 3 is 144 px and, in a page part under 600 px, 96 px again, so the
   *  words beside it keep most of a phone's width. */
  grain?: 1 | 2 | 3;
  /** Let the drawing do its one thing (Part.once), one time, when it has come into view. Without it the picture stands still. */
  play?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** Page pixels for one drawing pixel: the same in every drawing that explains a place, at every width, so all of them have one grain. */
const GRAIN = 2;

/** The boxes of a shape as one path; a shape that begins with M is a path already. */
export function drawingPath(d: string): string {
  if (d.startsWith('M')) return d;
  const n = d.split(' ');
  let path = '';
  for (let i = 0; i + 3 < n.length; i += 4) path += `M${n[i]} ${n[i + 1]}h${n[i + 2]}v${n[i + 3]}h-${n[i + 2]}z`;
  return path;
}

/** `playing`: whether what a drawing does once is under way. `own`: the light of the helper these parts belong to; a shape
 *  that has none asks for none. */
function draw(parts: Art['parts'], playing: boolean, own: HelperTone = 'orange') {
  return parts.map((part, i) => {
    const p = 'computer' in part ? machine(part) : part;
    if ('of' in p) return <g key={i} transform={`translate(${p.at[0]} ${p.at[1]})`}>{p.keep ? <g className={s.keep}>{draw(p.of, playing, p.own)}</g> : draw(p.of, playing, p.own)}</g>;
    const tone = s[p.tone === 'own' ? own : p.tone];
    const move = p.move ?? (playing ? p.once : undefined);
    return <path key={i} className={move ? `${tone} ${s[move]}` : tone} d={drawingPath(p.d)} />;
  });
}

/** Whether a `play` picture has come into view. Once true it stays true, so nothing plays a second time. Where the browser
 *  cannot tell, it stays false, and the picture stands still. */
function useSeen(wanted: boolean) {
  const picture = useRef<SVGSVGElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!wanted || !picture.current || typeof IntersectionObserver === 'undefined') return;
    const eye = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      eye.disconnect();
      setSeen(true);
    }, { threshold: 0.9 });
    eye.observe(picture.current);
    return () => eye.disconnect();
  }, [wanted]);
  return { picture, seen: wanted && seen };
}

/** Draw one of the kit's pictures at its own size. */
export function Drawing({ art, grain = GRAIN, play = false, className }: DrawingProps) {
  const { picture, seen } = useSeen(play);
  const [width, height] = art.size;
  if (art.illus) return <Illustration name={art.illus} px={height * grain} {...(className ? { className } : {})} />;
  return (
    <svg
      ref={picture}
      viewBox={`0 0 ${width} ${height}`}
      width={width * grain}
      height={height * grain}
      style={{ '--drawing-w': width } as CSSProperties}
      className={className ? `${s.drawing} ${className}` : s.drawing}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      data-drawing=""
      data-drawing-mirror={art.mirror ? '' : undefined}
      data-drawing-bright={art.bright ? '' : undefined}
      data-drawing-large={grain === 3 && art.bright ? '' : undefined}
    >
      {draw(art.parts, seen)}
    </svg>
  );
}
