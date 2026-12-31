// The Bot's Allow everything state, always on its page: a button that says the saved state in the words of every chat ("Ask when
// needed", "Allow everything") and opens the setting itself (Settings > Behaviour, the switch focused). It never changes the setting: someone looking
// at an unfamiliar switch reads it first. The state says On or Off only because the Bot says so and every open task agrees;
// a task that has not confirmed the change, or a read that does not carry the tasks, is Mixed or Unknown, never Off (a task may
// still run without asking). A change whose answer was lost is Unconfirmed until it is read back.
//
// A task's approval card offers the same: it opens the setting (BotPane openAllowSetting), never a confirm of its own. The change
// is made, confirmed and read back in Settings, or in the message box, whose menu explains it first (BotAllow). Both list
// allowConfirmLines in their confirm.
import { OutcomeBanner, StatusToggle, useStrings } from '@kit';
import { heldAttempt, type BotView, type Change, type SavedSettings, type SettingsPatch } from '../data';
import strings from '../strings.en.json';
import type { SettingsLastSave } from './settingsLastSave';

type Save = Change<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>;

/**
 * What the button may say. On or Off only when the Bot's flag AND every open task agree (`yolo_unapplied` read and empty); a task that
 * has not confirmed, or a read that does not carry the tasks, is Mixed or Unknown, never Off (a task may still approve alone).
 */
export type AutoState = 'on' | 'off' | 'mixed-on' | 'mixed-off' | 'refused' | 'unknown';
export function autoStateOf(bot: Pick<BotView, 'yolo' | 'yoloUnknown' | 'yoloUnapplied'>): AutoState {
  const un = bot.yoloUnapplied;
  if (!un || bot.yoloUnknown) return 'unknown';
  if (un.pending + un.refused === 0) return bot.yolo ? 'on' : 'off';
  if (!bot.yolo) return 'mixed-off';
  return un.pending === 0 ? 'refused' : 'mixed-on';
}

/** The button's words for a state: the setting's name and its state, never shortened. */
export type ChipWord = 'on' | 'off' | 'mixed' | 'unknown' | 'saving' | 'maybe';
export function chipWordOf(state: AutoState, save: Pick<Save, 'outcome' | 'running'>): ChipWord {
  if (save.outcome === 'pending') return 'maybe';
  if (save.running) return 'saving';
  return state === 'on' ? 'on' : state === 'off' ? 'off' : state === 'unknown' ? 'unknown' : 'mixed';
}

/**
 * What a save of Settings leaves open about this setting. Unconfirmed: one that sent it, by the held save's own record (kept over a reload),
 * unless it is remembered to have sent the same value (`last.allow` false). Taken, but the Bot not read again (`revision`): still Saving.
 * Settings' save also shows the message box's saves of the thinking level and of Files: they never send this one (`isOther`: one of them runs).
 */
export function settingsLeaveOpen(save: Pick<Save, 'outcome' | 'running' | 'data' | 'held'>, last: SettingsLastSave | undefined, revision: number, isOther = false): 'saving' | 'maybe' | undefined {
  if (save.outcome === 'pending') {
    // The sample Hub holds no record: what is remembered decides there.
    const sent = save.held()?.some((h) => String((h.identity as { fields?: unknown } | null)?.fields ?? '').split(',').includes('yolo')) ?? (!last || last.allow === true);
    return sent && last?.allow !== false ? 'maybe' : undefined;
  }
  if (!last?.allow) return undefined;
  return (save.running && !isOther) || (save.outcome === 'done' && (save.data?.revision ?? 0) > revision) ? 'saving' : undefined;
}

const CHIP_KEY = { on: 'allow.chipOn', off: 'allow.chipOff', mixed: 'allow.chipMixed', unknown: 'allow.chipUnknown', saving: 'allow.chipSaving', maybe: 'allow.chipMaybe' } as const;

/** `open`: what a save of Settings leaves open (settingsLeaveOpen). */
export function AutoApprove({ bot, save, open, onOpen }: { bot: BotView; save: Save; open?: 'saving' | 'maybe' | undefined; onOpen: () => void }) {
  const t = useStrings(strings);
  const own = chipWordOf(autoStateOf(bot), save);
  const word = own === 'saving' || own === 'maybe' ? own : open ?? own;
  const label = t(CHIP_KEY[word]);
  // On is a wider permission (warning), and so is any state that cannot be told; Off and a save on its way are plain.
  const tone = word === 'off' || word === 'saving' ? 'neutral' : 'warn';
  return (
    <StatusToggle tone={tone} icon="sliders" aria-label={t('allow.chipOpen', { state: label })} onPress={onOpen}>
      {label}
    </StatusToggle>
  );
}

/**
 * The lines every Allow everything confirm lists under its one-sentence body (kit ConfirmDialog consequences), from the agent's
 * own rules:
 *   - when it applies: the agent saves the Bot's setting and sends it to every open task; an eligible request a task waits on
 *     then can go through at once, but a task may apply it later or refuse it (BotView.yoloUnapplied pending / refused), so the
 *     words say "can" and "some tasks may"; in Settings that is at Save, in New Bot at Create;
 *   - what it covers beyond an ordinary approval: steps kept for a person (human-only), which it approves as a person would:
 *     running or scheduling scripts, adding script packages, stopping or deleting the computer a task runs on, and access
 *     rules that close a computer to people (one that lets more people in still asks, as buying does);
 *   - whose work it covers: once a person turned it on, also the tasks that visitors of its link, guests in a chat app and other Bots begin;
 *     on from the Bot's making on, only the owner's;
 *   - what it never covers: deny rules (upstream of every approval), a task whose approval setting always asks or is locked,
 *     questions, and the Bot's own check-ins (not tasks).
 */
export type AllowWhen = 'save' | 'create' | 'now';
const WHEN_KEY = { save: 'allow.confirmSettings', create: 'allow.confirmNew', now: 'allow.confirmNow' } as const;
export function allowConfirmLines(t: ReturnType<typeof useStrings<typeof strings>>, when: AllowWhen): string[] {
  return [t('allow.confirmIncludes'), t('allow.confirmOthers'), t(WHEN_KEY[when]), t('allow.confirmExcept')];
}

/**
 * What an unconfirmed or refused change made in the message box (its own save, held over a reload) says, where the pane keeps
 * its other notices: checked, never sent again. Settings says its own.
 */
export function AutoApproveNote({ save }: { save: Save }) {
  const t = useStrings(strings);
  if (save.outcome === 'pending') return <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to pass */ title={t('autoapprove.unknown')} attempt={heldAttempt(save)} onCheck={() => save.readBack()} onDismiss={() => save.dismiss()} />;
  if (save.outcome === 'failed' || save.outcome === 'stale' || save.outcome === 'not_sent') return <OutcomeBanner kind="failed" /* noDetails: the save was refused or not sent; the words say nothing changed, and the agent's own text is not shown */ title={t('autoapprove.failed')} onDismiss={() => save.dismiss()} />;
  return null;
}
