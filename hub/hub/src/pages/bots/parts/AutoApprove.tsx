// The Bot's Allow everything state, always on its page: a button named by the setting and its saved state ("Allow everything ·
// Off") that opens the setting itself (Settings > Behaviour, the switch focused). It never changes the setting: someone looking
// at an unfamiliar switch reads it first. The state says On or Off only because the Bot says so and every open task agrees;
// a task that has not confirmed the change, or a read that does not carry the tasks, is Mixed or Unknown, never Off (a task may
// still run without asking). A change whose answer was lost is Unconfirmed until it is read back.
//
// A task's approval card offers the same: it opens the setting (BotPane openAllowSetting), never a confirm of its own. The change
// is made, confirmed and read back in Settings only (SettingsDrawer's confirm lists allowConfirmLines).
import { OutcomeBanner, StatusToggle, useStrings } from '@kit';
import { heldAttempt, type BotView, type Change, type SavedSettings, type SettingsPatch } from '../data';
import strings from '../strings.en.json';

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
const CHIP_KEY = { on: 'allow.chipOn', off: 'allow.chipOff', mixed: 'allow.chipMixed', unknown: 'allow.chipUnknown', saving: 'allow.chipSaving', maybe: 'allow.chipMaybe' } as const;

export function AutoApprove({ bot, save, onOpen }: { bot: BotView; save: Save; onOpen: () => void }) {
  const t = useStrings(strings);
  const word = chipWordOf(autoStateOf(bot), save);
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
 *     running or scheduling scripts, adding script packages, stopping or deleting the computer a task runs on, changing a
 *     computer's access rules;
 *   - what it never covers: deny rules (upstream of every approval), a task whose approval setting always asks or is locked,
 *     questions, and the Bot's own check-ins (not tasks).
 */
export type AllowWhen = 'save' | 'create';
const WHEN_KEY = { save: 'allow.confirmSettings', create: 'allow.confirmNew' } as const;
export function allowConfirmLines(t: ReturnType<typeof useStrings<typeof strings>>, when: AllowWhen): string[] {
  return [t(WHEN_KEY[when]), t('allow.confirmIncludes'), t('allow.confirmExcept')];
}

/**
 * What an unconfirmed or refused change of the header's former switch (its own save, held over a reload) says, where the pane keeps
 * its other notices: checked, never sent again. Nothing sends on that save now; Settings says its own.
 */
export function AutoApproveNote({ save }: { save: Save }) {
  const t = useStrings(strings);
  if (save.outcome === 'pending') return <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to pass */ title={t('autoapprove.unknown')} attempt={heldAttempt(save)} onCheck={() => save.readBack()} onDismiss={() => save.dismiss()} />;
  if (save.outcome === 'failed') return <OutcomeBanner kind="failed" /* noDetails: the save was refused or not sent; the words say nothing changed, and the agent's own text is not shown */ title={t('autoapprove.failed')} onDismiss={() => save.dismiss()} />;
  return null;
}
