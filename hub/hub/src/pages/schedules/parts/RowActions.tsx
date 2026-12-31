// The actions of one schedule, declared once: the table's hover Run now and ⋯ menu, and the
// inspector's ⋯ (header) and footer (Edit, Run now) read the same list.
import { Button, DetailFooter, type MenuEntry, type RowActionEntry } from '@kit';
import type { SchedRow } from '../logic';
import type { T } from './words';

export interface Handlers {
  onRun: () => void;
  onPause: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onScripts?: () => void;
  /** The chat a loop runs in. Absent where the loop does not name it for certain, or this load has no AI page. */
  onChat?: () => void;
  /** This computer's Bots, offered under that name where the chat itself is not. Absent where this load hides Bots. */
  onBots?: () => void;
  /** Its entry "Logs" (logs/links.ts): the runs of its script, or off with the reason where nothing of its output can be shown. */
  logs?: readonly RowActionEntry[];
}

// A disabled menu item says why (kit Menu.model): here it is always an earlier change to this row still waiting.
const why = (t: T, held: boolean): { disabledReason?: string } => (held ? { disabledReason: t('op.heldReason') } : {});

/** The one way to the agent of a row that has one: its chat, else the Bots of its computer. Each says what it opens. */
const toAgent = (t: T, row: SchedRow, h: Pick<Handlers, 'onChat' | 'onBots'>) =>
  !row.can.open ? []
    : h.onChat ? [{ id: 'chat', label: t('action.chat'), icon: 'agent' as const, onAction: h.onChat }]
      : h.onBots ? [{ id: 'bots', label: t('action.bots'), icon: 'agent' as const, onAction: h.onBots }] : [];

/** Every action the schedule offers, in menu order. */
export function rowEntries(t: T, row: SchedRow, held: boolean, h: Handlers): RowActionEntry[] {
  return [
    ...(row.can.run ? [{ id: 'run', label: t('action.runNow'), icon: 'play' as const, hover: true, key: 'r', isDisabled: held, ...why(t, held), onAction: h.onRun }] : []),
    ...(row.can.edit ? [{ id: 'edit', label: t('action.edit'), icon: 'pen' as const, key: 'e', isDisabled: held, ...why(t, held), opens: true, onAction: h.onEdit }] : []),
    ...(row.can.pause ? [{ id: 'pause', label: row.paused ? t('action.turnOn') : t('action.turnOff'), icon: (row.paused ? 'play' : 'pause') as 'play', key: 'p', isDisabled: held, ...why(t, held), onAction: h.onPause }] : []),
    ...(h.logs ?? []),
    ...(row.can.change && h.onScripts ? [{ id: 'scripts', label: t('action.scripts'), icon: 'external' as const, onAction: h.onScripts }] : []),
    ...toAgent(t, row, h),
    ...(row.can.del ? (['-', { id: 'delete', label: t('action.delete'), icon: 'trash' as const, tone: 'danger' as const, isDisabled: held, ...why(t, held), opens: true, onAction: h.onDelete }] as RowActionEntry[]) : []),
  ];
}

/** The inspector header's ⋯: Open in Scripts, Open chat (or Open Bots), then Delete after a rule. */
export function headerParts(t: T, row: SchedRow, held: boolean, h: Pick<Handlers, 'onDelete' | 'onScripts' | 'onChat' | 'onBots' | 'logs'>): { menu: MenuEntry[] } {
  const menu: MenuEntry[] = [
    ...(h.logs ?? []),
    ...(row.can.change && h.onScripts ? [{ id: 'scripts', label: t('action.scripts'), icon: 'external' as const, onAction: h.onScripts }] : []),
    ...toAgent(t, row, h),
    ...(row.can.del ? (['-', { id: 'delete', label: t('action.delete'), icon: 'trash' as const, tone: 'danger' as const, isDisabled: held, ...why(t, held), opens: true, onAction: h.onDelete }] as MenuEntry[]) : []),
  ];
  return { menu };
}

/** Whether the inspector's footer has a button for this row (none: the page passes no footer, so no empty bar shows). */
export const hasFooter = (row: SchedRow): boolean => !!(row.can.edit || row.can.run);

const RUN_ACTS: ReadonlySet<string> = new Set(['run', 'exec.run', 'loop.run']);

/** The inspector's sticky footer (ListDetailPage `detailFooter`): Edit and Run now as secondary buttons (the page's one
 *  accent is New schedule), Run now last; both off while an earlier change to the row waits (Run now shows busy while it
 *  is the action in flight). Shown only when `hasFooter(row)`. */
export function ScheduleFooter({
  t,
  row,
  held,
  workingAct,
  onRun,
  onEdit,
}: { t: T; row: SchedRow; held: boolean; workingAct?: string } & Pick<Handlers, 'onRun' | 'onEdit'>) {
  const running = !!workingAct && RUN_ACTS.has(workingAct);
  return (
    <DetailFooter>
      {row.can.edit && (
        <Button key="edit" variant="secondary" isDisabled={held} onPress={onEdit}>
          {t('action.edit')}
        </Button>
      )}
      {row.can.run && (
        <Button key="run" variant="secondary" busy={running} isDisabled={held && !running} onPress={onRun}>
          {t('action.runNow')}
        </Button>
      )}
    </DetailFooter>
  );
}
