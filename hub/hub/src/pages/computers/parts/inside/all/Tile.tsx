// What every way of drawing a computer among others shares (its card, its row in the List, its line on a server): its state in
// words, its padlock and the one press that brings it back.
import { Button, ReasonButton, useComputerStateWord, useRestartGoesOn, useStrings, type RowActionEntry } from '@kit';
import { LIFECYCLE, computerShownState, lookAgain, type BotActivity, type VersionFact } from '@core';
import { Lamp, type LampState } from '@kit/chat/Lamp';
import { computerNeed } from '@kit/data/computerOrder';
import type { VmOn } from '../../../../vms/links';
import { useAccessLock } from '../../../data';
import { allowedOps, allows, bucket, type Caps } from '../../../logic';
import page from '../../../strings.en.json';
import type { Computer, Usage } from '../../../types';
import { useAccessLine } from '../../AccessSites';
import { AccessLock } from '../../Bits';
import type { ComputerAction } from '../../menu';
import { busyKey, type OpState } from '../../ops';
import s from './all.module.css';

export interface TileProps {
  c: Computer;
  op: OpState | undefined;
  caps: Caps;
  version: VersionFact | undefined;
  /** A new version waits for this computer: opens what it brings. */
  onVersion: (() => void) | undefined;
  current: boolean;
  isDefault: boolean;
  usage: Usage | null | undefined;
  showUsage: boolean;
  bots: BotActivity | undefined;
  vms: readonly VmOn[] | undefined;
  /** Set while computers are being picked: a press picks this one. */
  picked: boolean | undefined;
  onPick: (on: boolean) => void;
  onAction: (c: Computer, a: ComputerAction) => void;
  /** Opens who can open it; absent for a sign-in that may not see the rules. */
  onAccess: (() => void) | undefined;
  /** The computer's actions, read when a key is pressed: those with a letter run by it, as on a row of the List. */
  actions: () => readonly RowActionEntry[];
}

/** The padlock: whether access rules are set, and what that means behind a press. */
export function Access({ c, onView }: { c: Computer; onView: (() => void) | undefined }) {
  const line = useAccessLine(c);
  return <AccessLock {...useAccessLock(c)} {...(onView ? { onView } : {})} {...(line ? { line } : {})} />;
}

/** The state in words with its lamp: the change that is out first, then the computer's own. One that is off has the menu's dash. */
export function State({ c, op }: Pick<TileProps, 'c' | 'op'>) {
  const t = useStrings(page);
  const word = useComputerStateWord();
  const goesOn = useRestartGoesOn(c.id);
  const soon = (goesOn && goesOn !== 'back') || op?.kind === 'busy' || bucket(c.status) === 'starting';
  const say =(text: string, lamp?: LampState) => <span className={s.stateWord} data-lamp={lamp} role="status" /* role: a computer's state changes by itself */>{lamp ? <Lamp state={lamp} /> : <i className={s.offSign} data-sign={soon ? 'soon' : undefined} aria-hidden="true" />}{text}</span>;
  if (goesOn && goesOn !== 'back') return say(t(`op.busy.${goesOn}`));
  if (op?.kind === 'busy') return say(t(busyKey(op)));
  if (op?.kind === 'pending') return say(t('op.pill.pending'), 'needs');
  if (op?.kind === 'failed' || op?.kind === 'not_sent') return say(t('op.pill.failed'), 'failed');
  return say(word(computerShownState(c)), computerNeed(c)?.lamp ?? (bucket(c.status) === 'running' ? 'working' : undefined));
}

/** The one press that brings it back, or why there is none. */
export function Revive({ c, op, caps, onAction }: Pick<TileProps, 'c' | 'op' | 'caps' | 'onAction'>) {
  const t = useStrings(page);
  const b = bucket(c.status);
  // The list still shows the old state at the time limit: reading it again is the one press, never a second send.
  if (op?.kind === 'busy' && op.late) return <Button size="sm" variant="secondary" chip={false} icon="reload" aria-label={`${t('held.check')} ${c.name}`} onPress={() => void lookAgain(c.id, LIFECYCLE)}>{t('held.check')}</Button>;
  if (op?.kind === 'busy' || op?.kind === 'pending' || b === 'running' || b === 'starting') return null;
  const go = allowedOps(c, caps).find((o) => o === 'start' || o === 'resume' || (b === 'failed' && o === 'restart'));
  if (go) return <Button size="sm" variant="secondary" chip={false} icon={go === 'restart' ? 'reload' : 'play'} aria-label={`${t(`menu.${go}`)} ${c.name}`} onPress={() => onAction(c, go)}>{t(`menu.${go}`)}</Button>;
  if (b === 'failed' && c.server_expired !== true && !allows(caps, 'restart')) return <ReasonButton size="sm" reason={t('row.restart.noRight')}>{t('menu.restart')}</ReasonButton>;
  return null;
}
