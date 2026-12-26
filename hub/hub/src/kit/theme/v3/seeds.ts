// v1 seeds to a v3 document. v1 seeds say `density: regular|roomy` (kit/theme/schema.ts:26,43-51), which is the
// look's SPACING (padding scale), not table density (normal|compact, DataTable.tsx:393). The conversion keeps it as
// its own look axis, `look.spacing`, and never sets layout density (v1 seeds have no say over tables). v1
// `look.layout` maps to v3 `look.chrome`.
import type { ThemeSeeds } from '../schema';
import { CURRENT } from './catalogue';
import type { Json } from './walk';

export function lookFromV1(s: ThemeSeeds): Json {
  return {
    colours: s.colours as unknown as Json,
    shape: s.shape as unknown as Json,
    type: s.type as unknown as Json,
    spacing: s.density,
    motion: s.motion,
    depth: s.depth,
    chrome: { navPick: s.layout.navPick, headerGround: s.layout.headerGround },
  };
}

/** A v1 kept theme as a v3 document: its look, everything else follows the account ("account"), density untouched. */
export function documentFromV1(name: string, s: ThemeSeeds): Json {
  return { v: 3, cv: CURRENT.cv, name, reason: 'Made before whole-Hub themes.', look: lookFromV1(s), nav: 'account', layout: 'account', tiles: [], own: [] };
}
