// The parts of the Guide's reference ("Look it up"), in reading order. Ask and Try this are the first screen itself.
import type { PixelSignName } from '@kit';
import { isSection, type SectionId } from '../logic';

export const PARTS = ['connect', 'skills', 'bots', 'links', 'tools', 'build', 'realms', 'topics', 'keys', 'look'] as const satisfies readonly SectionId[];
export type PartId = (typeof PARTS)[number];

export const PART_SIGN: Readonly<Record<PartId, PixelSignName>> = {
  connect: 'plug', skills: 'book', bots: 'bot', links: 'web', tools: 'hub', build: 'terminal', realms: 'office', topics: 'list', keys: 'laptop', look: 'window',
};

/** The part an address names: its own name, or a topic's anchor. None: the first screen. */
export function partOf(hash: string): PartId | undefined {
  if (hash.startsWith('guide-topic-')) return 'topics';
  return isSection(hash) && (PARTS as readonly string[]).includes(hash) ? (hash as PartId) : undefined;
}
