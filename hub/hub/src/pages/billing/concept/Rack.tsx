import { useId } from 'react';

type P = readonly [number, number];
const pt = ([x, y]: P) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const poly = (...ps: P[]) => 'M' + ps.map(pt).join(' L') + 'Z';

// Isometric cabinet: front face from F along FRONT, side face from L to F, height H.
const L: P = [12, 38];
const F: P = [40, 52];
const FRONT: P = [62, -31];
const H = 100;
const at = (a: number, y: number): P => [F[0] + a * FRONT[0], F[1] + a * FRONT[1] + y];
const R: P = at(1, 0);
const B: P = [L[0] + FRONT[0], L[1] + FRONT[1]];
const down = ([x, y]: P, d = H): P => [x, y + d];

/** One rack unit on the front face, `y` from the cabinet top, `h` tall: a bezel, status lights, drive bays and vents. */
function Unit({ y, h, lit, light, edge, face, seg }: { y: number; h: number; lit: boolean; light: string; edge: string; face: string; seg: string }) {
  const a0 = 0.07, a1 = 0.93;
  const bays = h > 12 ? 4 : 0;
  return (
    <g>
      <path d={poly(at(a0, y), at(a1, y), at(a1, y + h), at(a0, y + h))} fill={seg} stroke={edge} strokeWidth="0.8" />
      <path d={'M' + pt(at(a0, y + 0.6)) + ' L' + pt(at(a1, y + 0.6))} stroke={light} opacity=".45" strokeWidth="0.8" />
      {/* status lights */}
      <path d={'M' + pt(at(0.12, y + h / 2)) + ' L' + pt(at(0.16, y + h / 2))} stroke={lit ? 'var(--hx-acc)' : light} strokeWidth="2.2" strokeLinecap="round" />
      <path d={'M' + pt(at(0.2, y + h / 2)) + ' L' + pt(at(0.215, y + h / 2))} stroke={light} strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
      {/* drive bays on the taller units */}
      {Array.from({ length: bays }, (_, i) => {
        const a = 0.3 + i * 0.1;
        return <path key={'b' + i} d={poly(at(a, y + 2.5), at(a + 0.08, y + 2.5), at(a + 0.08, y + h - 2.5), at(a, y + h - 2.5))} fill={face} stroke={edge} strokeWidth="0.6" />;
      })}
      {/* vents */}
      {Array.from({ length: bays ? 6 : 12 }, (_, i) => {
        const a = (bays ? 0.72 : 0.36) + i * 0.035;
        return <path key={'v' + i} d={'M' + pt(at(a, y + 2.2)) + ' L' + pt(at(a, y + h - 2.2))} stroke={edge} strokeWidth="1.1" />;
      })}
    </g>
  );
}

/** A small isometric server rack: a cabinet with rack-mounted machines. An illustration, never a count of hosts. */
export function Rack({ graphite = false }: { graphite?: boolean } = {}) {
  const prefix = useId();
  const face = 'var(--hx-verdict-bg)';
  const edge = graphite ? 'var(--hx-verdict-muted)' : 'var(--hx-verdict-hatch)';
  const seg = 'var(--hx-verdict-seg)';
  const light = 'var(--hx-verdict-ink)';
  const id = (name: string) => 'url(#' + prefix + name + ')';
  // top to bottom: 1U, 2U, 1U, 2U, 1U (heights in drawing units), with a gap between units
  const units = [8, 15, 8, 15, 8, 8];
  let y = 7;
  const placed = units.map((h, i) => {
    const u = { y, h, lit: !graphite && (i === 1 || i === 3) };
    y += h + 3.5;
    return u;
  });
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 120 168" fill="none" width="100%">
      <defs>
        <linearGradient id={prefix + 'lid'} x2="0.9" y2="0.6">
          <stop stopColor={graphite ? light : 'var(--hx-acc)'} />
          <stop offset="1" stopColor={graphite ? edge : 'var(--hx-acc-edge)'} />
        </linearGradient>
        <linearGradient id={prefix + 'side'} x2="0" y2="1">
          <stop stopColor={seg} />
          <stop offset="1" stopColor={face} />
        </linearGradient>
      </defs>
      {/* floor shadow */}
      <path d={poly(down(L, H + 4), down(F, H + 4), down(R, H + 4), down(B, H + 4))} fill={face} opacity=".14" />
      {/* side panel with perforation */}
      <path d={poly(L, F, down(F), down(L))} fill={id('side')} stroke={edge} />
      {Array.from({ length: 9 }, (_, i) => {
        const t = 0.18 + i * 0.08;
        const x = L[0] + t * (F[0] - L[0]);
        const yy = L[1] + t * (F[1] - L[1]);
        return <path key={i} d={`M${x.toFixed(1)} ${(yy + 10).toFixed(1)}v${H - 20}`} stroke={edge} strokeWidth="0.8" strokeDasharray="1.5 2.5" />;
      })}
      {/* front frame */}
      <path d={poly(F, R, down(R), down(F))} fill={face} stroke={edge} />
      {placed.map((u, i) => <Unit key={i} {...u} light={light} edge={edge} face={face} seg={seg} />)}
      {/* top */}
      <path d={poly(L, F, R, B)} fill={id('lid')} stroke={edge} />
      <path d={'M' + pt(L) + ' L' + pt(F) + ' L' + pt(R)} stroke={light} opacity=".6" />
      {/* feet */}
      <path d={'M' + pt(down(F)) + 'v4 M' + pt(down(R)) + 'v4 M' + pt(down(L)) + 'v4'} stroke={edge} strokeWidth="2" />
    </svg>
  );
}
