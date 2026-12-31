// What the question field finds in the Guide itself: an aim, a short explanation a page gives, or a part of the reference.
// Words are only compared, never judged: a result counts the words of the question it holds, its title twice. The agent is
// always offered beside the results, so a question nothing here holds is still answered.
import { foldText, useStrings, type PixelSignName } from '@kit';
import { useMemo } from 'react';
import type { GuideTopic } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';
import { AIMS, AIM_SIGN, type AimId } from './aims';

export interface Answer {
  readonly id: string;
  readonly sign: PixelSignName;
  readonly title: string;
  readonly body: string;
  readonly aim?: AimId;
  readonly href?: string;
}

const SECTION_SIGN = {
  connect: 'plug', skills: 'book', build: 'terminal', links: 'web', bots: 'bot', tools: 'hub', realms: 'office', keys: 'laptop', look: 'window',
} as const satisfies Record<string, PixelSignName>;

const wordsOf = (text: string): string[] => foldText(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);

/** How well `title` and `body` hold the words of a question; 0: not at all. */
export function scoreOf(question: string, title: string, body: string): number {
  const asked = [...new Set(wordsOf(question))];
  const inTitle = wordsOf(title);
  const inBody = wordsOf(body);
  let score = 0;
  let long = false;
  for (const w of asked) {
    const starts = (x: string) => x.startsWith(w);
    const hit = inTitle.some(starts) ? 2 : inBody.some(starts) ? 1 : 0;
    // A longer word says more than "a" or "to".
    score += hit * w.length;
    if (hit > 0 && (w.length > 2 || asked.length === 1)) long = true;
  }
  return long ? score : 0;
}

export function useAnswers(question: string, topics: readonly GuideTopic[]): readonly Answer[] {
  const t = useStrings(strings);
  const all = useMemo<readonly Answer[]>(() => [
    ...AIMS.map((id): Answer => ({ id: `aim-${id}`, aim: id, sign: AIM_SIGN[id], title: t(`aim.${id}`), body: t(`aim.${id}.why`) })),
    ...topics.map((x): Answer => ({ id: `topic-${x.pageId}-${x.id}`, sign: 'book', title: x.title, body: x.body, href: `/guide#guide-topic-${x.pageId}-${x.id}` })),
    ...(['connect', 'skills', 'build', 'links', 'bots', 'tools', 'realms', 'keys', 'look'] as const).map((id): Answer => ({
      id, sign: SECTION_SIGN[id], title: t(`ix.${id}`), body: t(`part.${id}`), href: links.section(id),
    })),
    ...(['ai', 'coding', 'sdk', 'http', 'ssh'] as const).map((id): Answer => ({ id: `door-${id}`, sign: 'plug', title: t(`door.${id}`), body: t(`door.${id}.note`), href: links.door(id) })),
    ...(['mcp', 'models', 'chat'] as const).map((id): Answer => ({ id: `door-${id}`, sign: 'bot', title: t(`door.${id}`), body: t(`door.${id}.note`), href: `/guide?bdoor=${id}#bots` })),
  ], [t, topics]);
  return useMemo(() => {
    if (question === '') return [];
    return all
      .map((a, i) => ({ a, i, n: scoreOf(question, a.title, a.body) }))
      .filter((x) => x.n > 0)
      .sort((x, y) => y.n - x.n || x.i - y.i)
      .slice(0, 8)
      .map((x) => x.a);
  }, [all, question]);
}
