// The words and targets of Needs you, shared by the web strip (NeedsYou.tsx) and its terminal sibling: what each line
// says, its scope, and where its one action leads.
import { usePageLink, useStrings } from '@kit';
import { pageIdOf } from '@kit/firstPage';
import restartStrings from '@kit/states/RestartComputer.strings.en.json';
import { links as bots, useReportWords } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { links as notifications } from '../../notifications/links';
import strings from '../strings.en.json';
import type { HeldLine, NeedItem } from '../logic';
import { usePageTarget } from './usePageTarget';

/** The strip's title: news alone (reports, none failed) needs nobody, so it is not called that. */
export function useNeedsTitle(items: readonly NeedItem[]): string {
  const t = useStrings(strings);
  const reports = useReportWords();
  return items.length > 0 && items.every((i) => i.tone === 'info') ? reports.title : t('needs.title');
}

/** One line's sentence. */
export function useNeedSentence(): (item: NeedItem) => string {
  const t = useStrings(strings);
  const restart = useStrings(restartStrings);
  const reports = useReportWords();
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
    if (isPay(item)) return t('needs.pay');
    if (item.own) return item.own.text;
    if (item.who) return item.who.name || t('needs.chat');
    if (item.key === 'others') return t('needs.others', { count: item.count });
    if (item.key === 'more') return t('needs.more', { count: item.count });
    if (item.held) return heldSentence(item.held);
    if (item.versions) return item.name ? restart('update.one', { name: item.name }) : restart('update.many', { count: item.count });
    if (item.chats) return t('needs.chats', { count: item.count });
    if (item.reports) return reports.line(item.reports);
    if (item.room) return item.count > 1 ? t('needs.room.more', { count: item.count }) : item.name ? t(`needs.room.${item.room}`, { name: item.name }) : t(`needs.room.${item.room}.any`);
    return item.key === 'computers' && item.name ? t('needs.computer', { name: item.name }) : t(`needs.${item.key as 'bots' | 'computers' | 'changes'}`, { count: item.count });
  };
}

/** A line about money: "Payment due", as in the top bar and on Notifications, with what Billing says under it. */
const isPay = (item: NeedItem): boolean => item.key === 'due' || item.key === 'due:also';

/** What stands under a line's sentence: a payment's or a notice's own line; what a Bot or chat asks, else why it waits. */
export function useNeedNote(): (item: NeedItem) => string | undefined {
  const t = useStrings(strings);
  const restart = useStrings(restartStrings);
  return (item) => item.versions ? restart('update.why') : (isPay(item) ?item.own?.text : item.own?.note) ?? (item.who && (item.who.ask || t(`needs.why.${item.who.why}`)));
}

/** Where a line's one action leads and what it is called, or null when it has none (a line of changes being sent, a
 *  page this load does not serve). `named`: the action names its one computer ("Open ember") where the line's own
 *  sentence does not sit right beside it. */
export function useNeedAction(item: NeedItem, o: { named?: boolean } = {}): { href: string; label: string } | null {
  const t = useStrings(strings);
  const computer = usePageTarget('computers', item.handle ? computers.item(item.handle) : item.room ? computers.list : computers.problems);
  const bot = usePageTarget('bots', bots.all);
  // One report: that Bot's chat, where it stands. Several: the bell's page, which has each Bot's with the way to its chat.
  const words = useReportWords();
  const one = item.reports?.length === 1 ? item.reports[0] : undefined;
  const chat = usePageTarget('bots', one ? bots.item(one.key) : bots.list);
  const approval = usePageTarget('ai', item.chats?.[0] ?? '/');
  const all = usePageTarget('notifications', notifications.inbox);
  // A held change's Check: the place on its sender page where it is checked, only while this load serves that page. A
  // change of a known page opens that page where it lives (the path its manifest declares, as the shell links it:
  // Realms is /realms/new), never a path made from its id.
  const held = item.held;
  const heldHref = held?.href ?? null;
  const heldPage = held?.kind === 'page' ? (held.page ?? '') : heldHref ? pageIdOf(heldHref) : '';
  const heldLink = usePageLink(heldPage);
  // A Check that names its computer (logic.ts NAMED_PAGES) is that page's whole address already.
  const check = usePageTarget(heldPage, held?.kind === 'page' && !heldHref?.includes('?') ? (heldLink?.href ?? '/') : (heldHref ?? '/'));
  const target = item.held ? (heldHref && check && !check.asPage ? check : null) : item.key === 'computers' || item.room ? computer : item.key === 'bots' ? bot : null;
  if (item.who) return (item.who.kind === 'bot' ? bot : approval) && { href: item.who.href, label: t(item.who.why === 'answer' ? 'needs.answer' : item.who.why === 'limit' ? 'needs.write' : 'needs.computers.action') };
  if (item.key === 'others') return all && { href: all.href, label: t('needs.computers.action') };
  // A payment or a notice brings the whole address of its page.
  if (item.own) return { href: item.own.href, label: t('needs.computers.action') };
  if (item.chats) {
    const to = item.count > 1 ? all ?? approval : approval;
    return to && { href: to.href, label: t('needs.bots.action') };
  }
  if (item.reports) {
    const to = one ? chat : (all ?? bot);
    return to && { href: to.href, label: o.named && one ? words.open(one.name) : t('needs.computers.action') };
  }
  // A hidden page gave no target above. (asPage marks a classic link, which no load gives.)
  if (!target) return null;
  const isBots = item.key === 'bots';
  const label = item.held ? t('needs.held.action')
    : target.asPage ? (isBots ? t('actions.bot.page') : t('intro.openPage'))
    : isBots ? t('needs.bots.action')
    : o.named && item.name && !item.room ? t('needs.computer.action', { name: item.name })
    : t('needs.computers.action');
  return { href: target.href, label };
}
