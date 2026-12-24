// A shipped look read back as seeds: the twelve colour roles of each mode from the tokens that carry them (a see-through
// one laid on the ground; the line laid on the card, which is how a line seed is read), and the nearest seed values for
// shape, type, density, motion, depth and the current-row mark. Used by the generator (Hoody's own seeds fit the
// recipes) and by the tests (the seven looks as seeds, and what each loses). Pure.
import { colour, over, type TokenMap } from './colour';
import { hexOf } from './lab';
import { FACE_STACKS } from './recipes';
import { FACES, LINE_WEIGHTS, RADIUS, ROLES, SCALES, type Colours, type Role, type ThemeSeeds } from './schema';

/** The token that carries each role. */
export const ROLE_TOKENS: Readonly<Record<Role, string>> = {
  ground: '--hx-bg', sidebar: '--hx-sidebar', card: '--hx-card', raised: '--hx-raised', fill: '--hx-fill', ink: '--hx-ink', muted: '--hx-muted',
  line: '--hx-line', accent: '--hx-acc', onAccent: '--hx-acc-ink', link: '--hx-link', ok: '--hx-ok',
};

/** One mode's roles from a look's map. */
export function coloursOf(t: TokenMap): Colours {
  const ground = colour(t, '--hx-bg');
  const card = over(colour(t, '--hx-card'), ground);
  const out = {} as Record<Role, string>;
  for (const r of ROLES) {
    const c = colour(t, ROLE_TOKENS[r]);
    const laid = over(c, r === 'line' ? card : ground);
    out[r] = hexOf([laid[0], laid[1], laid[2]]);
  }
  return out;
}

const px = (t: TokenMap, name: string): number => {
  const m = /^(-?[\d.]+)(?:px)?$/.exec((t.get(name) ?? '').trim());
  return m ? Number(m[1]) : NaN;
};
const nearest = <T extends number>(list: readonly T[], v: number): T => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const faceOf = (t: TokenMap, name: string): (typeof FACES)[number] => {
  const v = (t.get(name) ?? '').trim();
  if (v === 'var(--font-mono)') return 'geist-mono';
  if (v === 'var(--font-text)') return 'geist';
  if (v === 'var(--font-head)') return 'oxanium';
  for (const f of FACES) if (v === FACE_STACKS[f] || v.startsWith(FACE_STACKS[f].slice(0, FACE_STACKS[f].indexOf(',')))) return f;
  return 'geist';
};

/** A look's two maps as the nearest seed set. */
export function seedsOf(light: TokenMap, dark: TokenMap): ThemeSeeds {
  const r1 = px(light, '--r-1');
  const cut = px(light, '--card-cut');
  // Hoody's cut corner keeps a 2 px control corner; a larger one is a round look.
  const corner = r1 > 2 ? 'round' : cut > 0 ? 'cut' : 'square';
  const shadow = (light.get('--sh-surface') ?? '').trim();
  const enter = (light.get('--dur-enter') ?? '').trim();
  return {
    v: 1,
    colours: { light: coloursOf(light), dark: coloursOf(dark) },
    shape: {
      corner,
      radius: corner === 'round' ? Math.min(RADIUS.most, Math.max(RADIUS.least, Math.round(r1))) : 6,
      lineWeight: nearest(LINE_WEIGHTS, px(light, '--bw')),
    },
    type: { scale: nearest(SCALES, Math.max(1, px(light, '--fs-md') / 13)), head: faceOf(light, '--font-head'), text: faceOf(light, '--font-text') },
    density: (light.get('--pad-card-y') ?? '').trim() === 'var(--sp-5)' ? 'roomy' : 'regular',
    motion: enter === '0ms' ? 'none' : 'full',
    depth: shadow === '0 0 #0000' ? 'flat' : 'soft',
    layout: { navPick: (light.get('--nav-pick') ?? '').trim() === 'var(--hx-ink)' ? 'solid' : 'plate', headerGround: 'card' },
  };
}
