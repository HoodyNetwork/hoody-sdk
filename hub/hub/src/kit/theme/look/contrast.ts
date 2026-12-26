// The one contrast check of a document's own colours, for the Hub's card (designer/v3adapter.ts) and for the `hoody`
// program. It says what is hard to read and never refuses: the person decides (AGENTS.md "A theme document's own things"). It measures the
// tokens as they are painted (made.ts, over Hoody's own status colours), not the twelve colours by themselves, with the
// reading of kit/theme/rules.ts (pairRatio) and its floor for text, 4.5:1. One note per kind and half, the worst pair's
// number. Pure; no language: the card words a note from its strings, lookNoteLine says the same in English.
import type { Mode } from '../derive';
import { pairRatio } from '../rules';
import { ROLES, type Role } from '../schema';
import type { Json } from '../v3/walk';
import { madeHalf, madeSeeds } from './made';

/** Text reads well from here on (WCAG AA). */
export const READS_WELL = 4.5;

const PAGE = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill', '--hx-input-bg'] as const;
interface Kind {
  /** The colour to change first. */
  readonly role: Role;
  readonly pairs: readonly (readonly [text: string, ground: string])[];
}
const on = (texts: readonly string[], grounds: readonly string[]) => texts.flatMap((t) => grounds.map((g) => [t, g] as const));

const KINDS = {
  'contrast-text': { role: 'ink', pairs: on(['--hx-ink', '--hx-heading'], PAGE) },
  'contrast-muted': { role: 'muted', pairs: on(['--hx-muted', '--hx-muted-text', '--hx-faint'], PAGE) },
  'contrast-link': { role: 'link', pairs: on(['--hx-link'], PAGE) },
  'contrast-ok': { role: 'ok', pairs: on(['--hx-ok'], PAGE) },
  'contrast-accent': { role: 'onAccent', pairs: on(['--hx-acc-ink', '--hx-acc-text-on'], ['--hx-acc']) },
  'contrast-menu': { role: 'sidebar', pairs: [...on(['--nav-text', '--nav-ink', '--nav-muted'], ['--hx-sidebar']), ['--nav-pick-ink', '--nav-pick']] },
  'contrast-status': { role: 'ground', pairs: on(['--hx-danger', '--hx-danger-text', '--hx-warn', '--hx-warn-text'], PAGE) },
} as const satisfies Record<string, Kind>;

export type LookNoteCode = keyof typeof KINDS;
export const LOOK_NOTE_CODES = Object.keys(KINDS) as readonly LookNoteCode[];

export interface LookNote {
  code: LookNoteCode;
  /** The colour to change first. */
  path: string;
  /** Which half; 'both' when the two halves have the same colours. */
  half: Mode | 'both';
  /** The worst pair's contrast, to one decimal, rounded down (4.49 is not "4.5"). */
  ratio: number;
}

/** What is hard to read in a document's own look; empty for one without its own colours. */
export function lookNotes(look: Json | undefined): LookNote[] {
  const seeds = madeSeeds(look);
  if (!seeds) return [];
  const { light, dark } = seeds.colours;
  const same = ROLES.every((r) => light[r] === dark[r]);
  return (same ? (['light'] as const) : (['light', 'dark'] as const)).flatMap((half) => {
    const { tokens } = madeHalf(seeds, half);
    return LOOK_NOTE_CODES.flatMap((code) => {
      const { role, pairs }: Kind = KINDS[code];
      const worst = Math.min(...pairs.map(([t, g]) => pairRatio(tokens, t, g, ['--hx-sidebar'])));
      return worst < READS_WELL ? [{ code, path: `/look/colours/${half}/${role}`, half: same ? ('both' as const) : half, ratio: Math.floor(worst * 10) / 10 }] : [];
    });
  });
}

const WHERE = { light: 'light', dark: 'dark', both: 'light and dark' } as const;
const WORDS: Readonly<Record<LookNoteCode, string>> = {
  'contrast-text': 'Text is hard to read on its background',
  'contrast-muted': 'Secondary text is hard to read on its background',
  'contrast-link': 'Links are hard to read on their background',
  'contrast-ok': 'Text that says all is well is hard to read on its background',
  'contrast-accent': 'Text on the main buttons is hard to read',
  'contrast-menu': 'The menu is hard to read',
  'contrast-status': 'Warnings and errors are hard to read on this background',
};
/** A note in English, word for word as the card says it (panel.strings.en.json, look.test.ts). */
export const lookNoteLine = (n: LookNote): string => `${WORDS[n.code]} (${WHERE[n.half]}: ${n.ratio}:1, good from 4.5:1).`;
