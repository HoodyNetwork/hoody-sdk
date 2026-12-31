// The other pages that show this computer, as rows of its own "..." in the browser: Logs, Schedules and the Board, always there,
// on or off. Schedules and the Board show the current computer, so this one is made current first, and the row says so.
import { chooseComputer, hostEnv } from '@core';
import { useGo, usePageLink, useStrings, type MenuEntry } from '@kit';
import { links as board } from '../../../../board/links';
import { links as logs } from '../../../../logs/links';
import { links as schedules } from '../../../../schedules/links';
import { selOf } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer } from '../../../types';
import { useElsewhere } from '../../elsewhere';

type Row = Exclude<MenuEntry, '-'>;

export function useWaysOut(c: Computer, current: boolean): Row[] {
  const t = useStrings(pageStrings);
  const go = useGo();
  const hasLogs = usePageLink('logs')?.kind === 'hub';
  const hasSchedules = usePageLink('schedules')?.kind === 'hub';
  const hasBoard = usePageLink('board')?.kind === 'hub';
  const elsewhere = useElsewhere(c);
  if (hostEnv().browserPage !== true) return [];
  const sel = selOf(c);
  /** A page of the current computer. */
  const moving = (id: 'schedules' | 'board', href: string): Row => ({
    id: `to-${id}`, label: t(`goto.${id}`), icon: id,
    ...(current ? {} : elsewhere ? { isDisabled: true, disabledReason: t('goto.elsewhere', { name: c.name }) } : { description: t('goto.makesCurrent', { pages: t(`goto.${id}`), name: c.name }) }),
    onAction: () => { if (!current) chooseComputer(c); go(href); },
  });
  return [
    ...(hasLogs ? [{ id: 'to-logs', label: t('goto.logs'), icon: 'logs' as const, onAction: () => go(logs.computer(sel)) }] : []),
    ...(hasSchedules ? [moving('schedules', schedules.computer(sel))] : []),
    ...(hasBoard ? [moving('board', board.board)] : []),
  ];
}
