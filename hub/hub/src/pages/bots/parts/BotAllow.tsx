// BotAllow: whether a Bot's tasks act without asking, in its message box, with the sign, the words and the place an agent's chat has for it
// (kit ApprovalChip). Its menu says what each choice means and changes it there.
//   - The button in "About" (AutoApprove) only opens the setting, because it explains nothing itself. This menu does, so it may change it.
//   - One write: the Bot's own settings save, read back (data.ts useSaveSettings, slot "auto"), fenced by the Bot's revision. Turning it on asks
//     first (BotAllowConfirm, drawn by the pane, never in the box); turning it off goes at once.
//   - What it says is the Bot's read, never a wish: Mixed while a task has not taken the change over (the menu names the tasks), Unknown,
//     Saving and Unconfirmed are said as such, never as "Ask when needed".
import { useState } from 'react';
import { ApprovalChip, byLocale, ConfirmDialog, useStrings } from '@kit';
import modeStrings from '@kit/agent/ApprovalMode.strings.en.json';
import type { BotView, Change, Delegate, SavedSettings, SettingsPatch } from '../data';
import strings from '../strings.en.json';
import { allowConfirmLines, autoStateOf, chipWordOf } from './AutoApprove';
import { taskTitle } from './taskWords';

export type AllowSave = Change<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>;

/** More tasks than this are not named one by one. */
const NAMED = 3;
const listFmt = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
const OTHER_KEY = { mixed: 'allow.chipMixed', unknown: 'allow.chipUnknown', saving: 'allow.chipSaving', maybe: 'allow.chipMaybe' } as const;

export interface AllowSwitch {
  save: AllowSave;
  /** A save the Bot has taken and the page has not read yet. */
  isUnread: boolean;
  /** Sends the change once. */
  turn: (on: boolean) => void;
}

/** The switch of one Bot, kept by its pane: the message box draws it, the pane its confirm. */
export function useAllowSwitch(bot: BotView | undefined, save: AllowSave): AllowSwitch {
  const [saved, setSaved] = useState<{ uid: string; revision: number } | null>(null);
  const isUnread = saved !== null && saved.uid === bot?.uid && saved.revision > bot.guardrailRevision;
  const turn = (on: boolean) => {
    if (!bot) return;
    const { uid } = bot;
    void save.run({ patch: { yolo: on }, uid, revision: bot.guardrailRevision }).then((r) => {
      if (r.outcome === 'done' && r.data?.revision !== undefined) setSaved({ uid, revision: r.data.revision });
    });
  };
  return { save, isUnread, turn };
}

export interface BotAllowProps {
  bot: BotView;
  /** Its open tasks, for their names. */
  tasks: readonly Delegate[];
  allow: AllowSwitch;
  /** Settings has a save of this Bot on its way, or one that is not confirmed. */
  isHeld: boolean;
  /** What that save leaves open about this setting (settingsLeaveOpen). */
  open?: 'saving' | 'maybe' | undefined;
  /** The Bot does not answer now: what stands here is its last read. */
  isAway: boolean;
  onAll: () => void;
  onSettings: () => void;
}

export function BotAllow({ bot, tasks, allow, isHeld, open, isAway, onAll, onSettings }: BotAllowProps) {
  const t = useStrings(strings);
  const m = useStrings(modeStrings);
  const { save, isUnread, turn } = allow;
  const own = isUnread && save.outcome !== 'pending' ? 'saving' : chipWordOf(autoStateOf(bot), save);
  const word = own === 'saving' || own === 'maybe' ? own : open ?? own;
  const words = word === 'on' ? m('am.state.everything') : word === 'off' ? m('am.state.default') : t(OTHER_KEY[word]);
  const known = !bot.yoloUnknown && word !== 'saving' && word !== 'maybe';
  const current = !known ? null : bot.yolo ? 'everything' : 'default';
  const why = word === 'maybe' ? t('autoapprove.unknown') : word === 'saving' || isHeld ? t('allow.box.wait') : isAway ? t('allow.box.away') : undefined;
  const off = why === undefined ? {} : { isDisabled: true, disabledReason: why };

  const named = (refused: boolean): string => {
    const late = (bot.yoloLate ?? []).filter((x) => x.refused === refused);
    const names = late.slice(0, NAMED).map((x) => taskTitle({ title: tasks.find((d) => d.sessionId === x.sessionId)?.title ?? '' }, t));
    const more = late.length - names.length;
    return listFmt().format(more > 0 ? [...names, `+${more}`] : names);
  };
  const waiting = named(false);
  // A task that refuses the setting keeps asking: that is news only while the Bot itself allows everything.
  const asking = bot.yolo ? named(true) : '';
  const late = [
    ...(waiting ? [t('allow.box.late', { tasks: waiting })] : []),
    ...(asking ? [t('allow.box.refused', { tasks: asking })] : []),
    ...(word === 'unknown' ? [t('allow.applicationUnknown')] : []),
  ].join(' ');
  // Lines to read, no choices: a reason stands whole in the menu, where a description is cut to its first sentence.
  const said = [
    ...(late ? [{ id: 'late', label: t('allow.box.lateTitle'), isDisabled: true, disabledReason: late, onAction: () => undefined }] : []),
    ...(current === 'everything' ? [{ id: 'others', label: t('allow.box.othersTitle'), isDisabled: true, disabledReason: t('allow.box.others'), onAction: () => undefined }] : []),
  ];

  return (
    <ApprovalChip
      label={t('allow.box.menu')}
      words={words}
      name={m('am.chip', { mode: words })}
      warn={word !== 'off' && word !== 'saving'}
      busy={word === 'saving'}
      state={word}
      items={[
        {
          id: 'allow', select: 'one', current, label: t('allow.box.menu'),
          items: [
            { id: 'default', label: m('am.opt.default'), description: t('allow.box.ask'), ...off, onAction: () => { if (current !== 'default') turn(false); } },
            { id: 'everything', label: m('am.opt.everything'), description: t('allow.box.all'), opens: current !== 'everything', ...off, onAction: () => { if (current !== 'everything') onAll(); } },
          ],
        },
        ...(said.length > 0 ? [{ id: 'said', items: said }] : []),
        { id: 'settings', label: t('allow.box.settings'), icon: 'sliders', onAction: onSettings },
      ]}
    />
  );
}

/** The confirm before a Bot's tasks act without asking. One press sends one change; it closes when the Bot allows everything already. */
export function BotAllowConfirm({ bot, allow, isAsked, canSend, onClose }: { bot: BotView; allow: AllowSwitch; isAsked: boolean; canSend: boolean; onClose: () => void }) {
  const t = useStrings(strings);
  const isOpen = isAsked && !(bot.yolo && !bot.yoloUnknown);
  return (
    <ConfirmDialog
      sign="shield"
      overlayId="bots-pane-allow"
      isOpen={isOpen}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('allow.confirmTitle')}
      body={t('allow.confirmBody')}
      consequences={allowConfirmLines(t, 'now')}
      confirmLabel={t('autoapprove.confirmGo')}
      confirmDisabled={!canSend}
      onConfirm={() => {
        onClose();
        if (canSend) allow.turn(true);
      }}
    />
  );
}
