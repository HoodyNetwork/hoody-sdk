// Which ready-made Bots the New Bot window offers, and in which order. School and Club Digest stays out; its own page still leads here.
import { HOODYS, shownBots, type ReadyBot } from '../../ready/catalogue';

const SHELF = ['site-guard', 'page-watch', 'server-caretaker', 'website-builder', 'backup-keeper', 'second-brain', 'morning-brief', 'daily-desk', 'meeting-notes', 'invoice-desk'] as const;
export type OnShelf = typeof SHELF[number];

type Shelf = readonly (ReadyBot & { slug: OnShelf })[];
let last: { of: readonly ReadyBot[]; shelf: Shelf } | undefined;

/** The shelf: only Bots people really have. Sample data shows some of its own and not all of these; the rest comes from the real catalogue.
 *  The page "Ready-made Bots" shows the same ones. The same list again as long as the catalogue is the same. */
export function onShelf(): Shelf {
  const shown = shownBots();
  if (last?.of === shown) return last.shelf;
  const sample = shown.some((b) => !HOODYS.some((h) => h.id === b.id));
  const shelf = shown.length === 0 ? [] : SHELF.flatMap((slug) => {
    const bot = shown.find((b) => b.slug === slug) ?? (sample ? HOODYS.find((b) => b.slug === slug) : undefined);
    return bot ? [{ ...bot, slug }] : [];
  });
  last = { of: shown, shelf };
  return shelf;
}

/** The Bot of an address: also one that is not on the shelf. */
export const offeredBot = (id: string): ReadyBot | undefined => shownBots().find((b) => b.id === id) ?? onShelf().find((b) => b.id === id);
