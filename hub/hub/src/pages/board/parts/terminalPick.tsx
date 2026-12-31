// Which terminal of this computer the program view shows: each one with what runs in it and how many look at it, and "New
// terminal" last. Its address makes a terminal, so a new one is the next free number, shown.
//
// Contract, in plain words:
//   - The rows are the computer's live sessions (termSessions.ts) without a program's own and short-lived ones; the one shown
//     is always among them.
//   - "New terminal" only over a list that was read (else it could open one that is there), and only while a number is free: the
//     number the Board's own New session would take (addNew.ts). A computer that is off has neither.
//   - On a phone the head has no room: the same choices stand in the view's menu.
import { useMemo, type ReactNode } from 'react';
import { PixelSign, SignText, ToolbarScope, formatRelative, useStrings, type MenuEntry } from '@kit';
import { PlainPick } from '@kit/pick';
import { newTerminalNumber } from '../addNew';
import type { BoardComputer } from '../computers';
import type { RealmBoards } from '../model/boards';
import { useTermSessions, type TermSession } from '../termSessions';
import s from './terminalPick.module.css';
import strings from './terminalPick.strings.en.json';

export interface Terminals {
  shown: number;
  rows: { n: number; line: string | undefined; viewers: number }[];
  /** The number a new one gets; null: none can be made now. */
  next: number | null;
  /** The same, after numbers given out a moment ago that the list may not have yet. */
  nextAfter: (given: readonly number[]) => number | null;
}

/** `computer` null: the view shows no terminal, and nothing is read. */
export function useTerminals(computer: BoardComputer | null, shown: number, state: RealmBoards | null): Terminals | null {
  const t = useStrings(strings);
  const live = useTermSessions(computer);
  return useMemo(() => {
    if (!computer) return null;
    const line = (x: TermSession): string => {
      const runs = x.ssh ? t('ssh', { to: x.ssh }) : x.shell;
      return [
        runs && x.cwd ? t('in', { what: runs, folder: x.cwd }) : runs || x.cwd,
        !x.running ? t('ended') : x.lastActivity !== null ? t('used', { when: formatRelative(x.lastActivity) }) : null,
      ].filter(Boolean).join(', ');
    };
    const rows = (live ?? []).filter((x) => x.offered).map((x) => ({ n: x.n, line: line(x) || undefined, viewers: x.viewers }));
    if (!rows.some((x) => x.n === shown)) rows.push({ n: shown, line: undefined, viewers: 0 });
    rows.sort((a, b) => a.n - b.n);
    // The one shown counts as taken: it may be so new that the list does not have it yet.
    const nextAfter = (given: readonly number[]) => (live && state ? newTerminalNumber(state, computer.id, [...live, ...[shown, ...given].map((n) => ({ n }) as TermSession)]) : null);
    return { shown, rows, next: nextAfter([]), nextAfter };
  }, [computer, live, shown, state, t]);
}

/** Whether there is anything to choose: another terminal, or a new one. */
export const hasChoice = (x: Terminals): boolean => x.rows.length > 1 || x.next !== null;

/** In the head in place of the name: the field says which terminal is shown. */
export function TerminalPick({ terminals, onShow }: { terminals: Terminals; onShow: (n: number) => void }) {
  const t = useStrings(strings);
  const { rows, next, shown } = terminals;
  return (
    <ToolbarScope size="32" className={s.field}>
      <PixelSign name="terminal" size={16} />
      <PlainPick<string>
        label={t('pick')} size="toolbar" value={String(shown)} onChange={(v) => onShow(Number(v))}
        options={rows.map((x) => ({
          value: String(x.n), label: t('n', { n: x.n }),
          ...(x.line ? { description: x.line } : {}), ...(x.viewers ? { aside: { text: t('viewers', { count: x.viewers }) } } : {}),
        }))}
        add={next === null ? undefined : { label: t('new'), onPress: () => onShow(next) }}
      />
    </ToolbarScope>
  );
}

/** A phone's head names the terminal as the field does, with what stands beside it; the choices are in the menu. The number is never
 *  cut: a long folder gives way. */
export function TerminalName({ n, children }: { n: number; children?: ReactNode }) {
  const t = useStrings(strings);
  return <div className={s.phone}><div className={s.whole}><SignText sign={undefined} weight="strong">{t('n', { n })}</SignText></div>{children}</div>;
}

/** The same choices for a phone's menu. */
export function useTerminalMenu(terminals: Terminals | null, onShow: (n: number) => void): MenuEntry[] {
  const t = useStrings(strings);
  if (!terminals || !hasChoice(terminals)) return [];
  const { rows, next, shown } = terminals;
  return [
    ...rows.map((x): MenuEntry => ({ id: `terminal-${x.n}`, label: t('n', { n: x.n }), checked: x.n === shown, onAction: () => { if (x.n !== shown) onShow(x.n); } })),
    ...(next === null ? [] : [{ id: 'terminal-new', icon: 'plus' as const, label: t('new'), onAction: () => onShow(next) }]),
    '-',
  ];
}
