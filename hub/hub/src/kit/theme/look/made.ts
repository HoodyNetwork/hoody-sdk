// A document's own look as tokens. A v3 document's `look` (kit/theme/v3/contract.ts lookNode) is the seeds of
// kit/theme/derive.ts under other names; this turns it back into seeds and into one whole token map per half, over
// Hoody's own tokens (tokens.gen.json). Read by the sheet (css.ts) and the contrast check (contrast.ts). Pure.
import { lum, oklch } from '../colour';
import { derive, HOODY_SEEDS, type Mode } from '../derive';
import { fromLab, hexOf, inGamutLch, rgbOf } from '../lab';
import type { ThemeSeeds } from '../schema';
import GEN from '../tokens.gen.json';
import type { Json } from '../v3/walk';

export const HOODY: Readonly<Record<Mode, Readonly<Record<string, string>>>> = GEN.hoody;

/** The seeds of a look a document names or writes out: its own, or Hoody's for {builtin: "hoody"}. Null for "account" or
 *  none: the person's own Style draws then. The seeds are the document's words; derive() refuses any value outside its
 *  lists. */
export function madeSeeds(look: Json | undefined): ThemeSeeds | null {
  if (!look || typeof look !== 'object' || Array.isArray(look)) return null;
  if ('builtin' in look) return HOODY_SEEDS;
  if (!('colours' in look)) return null;
  const l = look as unknown as { colours: ThemeSeeds['colours']; shape: ThemeSeeds['shape']; type: ThemeSeeds['type']; spacing: ThemeSeeds['density']; motion: ThemeSeeds['motion']; depth: ThemeSeeds['depth']; chrome: ThemeSeeds['layout'] };
  return { v: 1, colours: l.colours, shape: l.shape, type: l.type, density: l.spacing, motion: l.motion, depth: l.depth, layout: l.chrome };
}

export interface MadeHalf {
  /** The ground this half really has: Hoody's tokens of that ground fill what the seeds do not set (status colours,
   *  shadows, the scheme), so a look that is dark in its light half gets the colours made for dark. */
  readonly ground: Mode;
  /** Every token of the half: Hoody's of that ground, with the derived ones over them. */
  readonly tokens: ReadonlyMap<string, string>;
}

/** The menu's ground in a half whose page turned (a dark page in the light half, or the reverse) while the menu's colour
 *  was left out, so it is still Hoody's of the other kind: the page's own ground, as far from it as Hoody's menu is from
 *  Hoody's page. */
function menuBeside(page: string, ground: Mode): string {
  const own = HOODY_SEEDS.colours[ground];
  const [L, C, H] = oklch(rgbOf(page));
  const step = oklch(rgbOf(own.sidebar))[0] - oklch(rgbOf(own.ground))[0];
  return hexOf(fromLab(inGamutLch(Math.min(1, Math.max(0, L + step)), C, H)));
}

/** One half of a made look; throws on a seed outside the lists. */
export function madeHalf(seeds: ThemeSeeds, half: Mode): MadeHalf {
  let c = seeds.colours[half];
  const ground: Mode = lum(rgbOf(c.ink)) > lum(rgbOf(c.ground)) ? 'dark' : 'light';
  if (ground !== half && c.sidebar.toLowerCase() === HOODY_SEEDS.colours[half].sidebar.toLowerCase()) c = { ...c, sidebar: menuBeside(c.ground, ground) };
  const tokens = new Map(Object.entries(HOODY[ground]));
  for (const [n, v] of derive({ ...seeds, colours: { light: c, dark: c } }, ground)) tokens.set(n, v);
  return { ground, tokens };
}
