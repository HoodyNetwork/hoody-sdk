import type { MenuAction, RowActionEntry, Translate, useCopyEntry } from '@kit';
import type { BotRow, Computer, useLinkUrls } from '../data';
import { botLinks } from '../links';
import type { useBotLogs, useComputerGoes } from '../parts/Bits.pure';
import type { ResponseAction } from '../parts/Team';
import type strings from '../strings.en.json';
import { botCopies } from './copies';

/** The frame and the management table route decisions to the same Bot, task or group. */
export function botActions({
  t, copyEntry, go, select, urls, computerOf, computerGoes, botLogs, webCards, pin,
}: {
  t: Translate<typeof strings>;
  copyEntry: ReturnType<typeof useCopyEntry>;
  go: (href: string) => void;
  select: (key: string) => void;
  urls: ReturnType<typeof useLinkUrls>;
  computerOf: (id: string) => Computer | undefined;
  computerGoes: ReturnType<typeof useComputerGoes>;
  botLogs: ReturnType<typeof useBotLogs>;
  webCards: boolean;
  pin?: MenuAction;
}) {
  const responseFor = (r: BotRow): ResponseAction | undefined => {
    if (r.locked) return;
    // A task's request is answered in that task: its Bot's tasks open, the waiting ones first.
    if (r.status === 'waiting') return { id: 'answer', label: t('row.answerName', { name: r.name }), short: t('row.answer'), onAction: () => (r.ownStatus ? go(botLinks.tab(r.key, 'work')) : select(r.key)) };
    if (r.status === 'paused') return { id: 'write', label: t('row.writeName', { name: r.name }), short: t('row.write'), onAction: () => select(r.key) };
    if (r.chatsWaiting > 0) return { id: 'groups', label: t('row.letInName', { name: r.name }), short: t('row.letIn'), onAction: () => go(botLinks.tab(r.key, 'apps')) };
  };

  const rowMenu = (r: BotRow): readonly RowActionEntry[] => {
    if (r.locked) return [];
    const url = urls.urlOf(r.key);
    const computer = computerOf(r.computerId);
    const { openComputer } = computerGoes(computer);
    // Custom cards place this same action beside the reason. All other actions stay in the kit menu.
    const response = webCards ? undefined : responseFor(r);
    const fix = response ? [{ ...response, inline: true }] : [];
    // Stop is for the Bot's own turn: one that waits only for its tasks has none unless it works too.
    const own = r.ownStatus ?? r.status;
    return [
      ...fix,
      { id: 'open', label: t('action.open'), icon: 'chevron-right', onAction: () => select(r.key) },
      { id: 'settings', label: t('bot.settings'), icon: 'sliders', onAction: () => go(botLinks.settings(r.key)) },
      { id: 'copy', label: t('row.copyLink'), icon: 'copy', hover: true, isDisabled: url === null, ...(url ? { copy: url } : { disabledReason: t(urls.noAddress(r.key) ? 'row.noAddress' : 'row.addressUnread') }), onAction: () => undefined },
      ...copyEntry(botCopies(r)),
      ...(openComputer ? [{ id: 'computer', label: t('row.openComputer'), icon: 'computer' as const, onAction: openComputer }] : []),
      ...botLogs(computer, r.key, urls.linkOf(r.key)),
      // In the menu only: a second icon on some rows would move their Answer away from the others' (Copy address is on every row).
      ...(own === 'working' || own === 'waiting' ? [{ id: 'stop', label: t('bot.stopMenu'), icon: 'stop' as const, onAction: () => go(botLinks.action(r.key, 'stop')) }] : []),
      ...(pin ? [pin] : []),
      // The conversation verbs (Restart, Clear, Delete the archive) are on the Bot's own ⋯, where their confirms
      // say what each does; the row keeps one destructive verb.
      '-',
      { id: 'delete', label: t('danger.delete'), icon: 'trash', tone: 'danger', onAction: () => go(botLinks.action(r.key, 'delete')) },
    ];
  };

  return { responseFor, rowMenu };
}
