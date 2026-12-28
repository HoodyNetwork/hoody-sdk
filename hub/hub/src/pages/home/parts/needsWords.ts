// The words and targets of Needs you, shared by the web strip (NeedsYou.tsx) and its terminal sibling: what each line
// says, its scope, and where its one action leads.
import { usePageLink, useStrings } from '@kit';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import strings from '../strings.en.json';
import type { HeldLine, NeedItem } from '../logic';
import { usePageTarget } from './usePageTarget';

/** One line's sentence. */
export function useNeedSentence(): (item: NeedItem) => string {
  const t = useStrings(strings);
  // What a held change is and what to do: a script save by its path (and computer, when Home's list names it), another
  // page's change by that page's name (another Scripts change: where to look, no Check), else a change whose page is not known.
  const heldSentence = (h: HeldLine): string => {
    if (h.kind === 'script') return h.computer ? t('needs.held.script', { path: h.path ?? '', computer: h.computer }) : t('needs.held.scriptAny', { path: h.path ?? '' });
    const pageKey = `needs.page.${h.page ?? ''}`;
    const page = h.page && Object.hasOwn(strings, pageKey) ? t(pageKey as `needs.page.${'scripts'}`) : null;
    if (h.kind === 'look' && page) return h.computer ? t('needs.held.look', { page, computer: h.computer }) : t('needs.held.lookAny', { page });
    if (h.kind === 'page' && page) return h.computer ? t('needs.held.page', { page, computer: h.computer }) : t('needs.held.pageAny', { page });
    return h.kind === 'page' || h.kind === 'look' ? t('needs.held.any') : t('needs.held.unknown');
  };
  return (item) => {
    if (item.key === 'more') return t('needs.more', { count: item.count });
    if (item.held) return heldSentence(item.held);
    return item.key === 'computers' && item.name ? t('needs.computer', { name: item.name }) : t(`needs.${item.key as 'bots' | 'computers' | 'changes'}`, { count: item.count });
  };
}

/** Where a line's one action leads and what it is called, or null when it has none (a line of changes being sent, a
 *  page this load does not serve). `named`: the action names its one computer ("Open ember") where the line's own
 *  sentence does not sit right beside it. */
export function useNeedAction(item: NeedItem, o: { named?: boolean } = {}): { href: string; label: string } | null {
  const t = useStrings(strings);
  const computer = usePageTarget('computers', item.handle ? computers.item(item.handle) : computers.problems);
  const bot = usePageTarget('bots', bots.list);
  // A held change's Check: the place on its sender page where it is checked, only while this load serves that page. A
  // change of a known page opens that page where it lives (the path its manifest declares, as the shell links it:
  // Realms is /realms/new), never a path made from its id.
  const held = item.held;
  const heldHref = held?.href ?? null;
  const heldPage = held?.kind === 'page' ? (held.page ?? '') : heldHref ? (heldHref.split(/[/?#]/)[1] ?? '') : '';
  const heldLink = usePageLink(heldPage);
  // A Check that names its computer (logic.ts NAMED_PAGES) is that page's whole address already.
  const check = usePageTarget(heldPage, held?.kind === 'page' && !heldHref?.includes('?') ? (heldLink?.href ?? '/') : (heldHref ?? '/'));
  const target = item.held ? (heldHref && check && !check.asPage ? check : null) : item.key === 'computers' ? computer : item.key === 'bots' ? bot : null;
  // A hidden page gave no target above. (asPage marks a classic link, which no load gives.)
  if (!target) return null;
  const isBots = item.key === 'bots';
  const label = item.held ? t('needs.held.action')
    : target.asPage ? (isBots ? t('actions.bot.page') : t('intro.openPage'))
    : isBots ? t('needs.bots.action')
    : o.named && item.name ? t('needs.computer.action', { name: item.name })
    : t('needs.computers.action');
  return { href: target.href, label };
}
