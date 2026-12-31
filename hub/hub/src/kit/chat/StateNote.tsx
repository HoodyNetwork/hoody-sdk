// StateNote: why a chat stands still, and the one way on. The same for a Bot and an agent: its last run failed, its limit is used up, its
// computer is off or does not answer. One sign, what happened, what to do. It stands in place of the row that said the same, never beside
// it, and nothing in it sends or starts by itself: every press is a call the page gives.
import type { ReactNode } from 'react';
import { Button } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { Icon, type IconName } from '../icons';
import { Tooltip } from '../overlays/Popover';
import { Lamp, type LampState } from './Lamp';
import s from './stateNote.module.css';

export type StateNoteKind = 'failed' | 'limit' | 'off' | 'starting' | 'unreachable' | 'paused' | 'free';

/** The Hub's one sign for a state where there is one, as the head and the lists show it; else what it is about. */
const LAMP: Partial<Record<StateNoteKind, LampState>> = { failed: 'failed', unreachable: 'failed', limit: 'needs' };
const SIGN: Partial<Record<StateNoteKind, IconName>> = { off: 'computer', starting: 'hourglass', paused: 'clock', free: 'clock' };

export interface StateNoteAct {
  label: string;
  onPress: () => void;
  busy?: boolean;
  /** Not possible now: why, in one sentence, on hover. */
  why?: string | undefined;
  /** What stays so after the press, on hover and on keyboard focus. */
  tip?: string | undefined;
  /** The label holds a name (a computer's), drawn as it is. */
  literal?: boolean;
}

export interface StateNoteProps {
  kind: StateNoteKind;
  /** What happened, in one short sentence. */
  title: string;
  /** What that means, where the title alone does not say it. */
  text?: ReactNode;
  /** The way on. */
  main?: StateNoteAct | undefined;
  /** The other way, quiet. */
  other?: ReactNode;
  /** Folded under it: what the agent wrote itself. */
  more?: ReactNode;
  /** A command the state is about, whole and as it was run, folded under `label`. */
  command?: { label: string; text: string } | undefined;
  /** The computer's own state behind it, for tests and tools (ComputerBand). */
  band?: string;
}

export function StateNote({ kind, title, text, main, other, more, command, band }: StateNoteProps) {
  const lamp = LAMP[kind], icon = SIGN[kind];
  return (
    // reason: the state of the chat changes while the person writes, and is said once when it does
    <div className={s.note} role="status" data-state-note={kind} data-computer-band={band}>
      <span className={s.sign} aria-hidden="true">{lamp ? <Lamp state={lamp} size={12} /> : icon && <Icon name={icon} size="sm" />}</span>
      <div className={s.words}>
        <p className={s.title}>{title}</p>
        {text ? <p className={s.text}>{text}</p> : null}
      </div>
      {(main || other) && (
        <div className={s.acts}>
          {main && (
            <Tooltip content={main.tip ?? ''} isDisabled={!main.tip || !!main.why}>
              <Button
                size="sm" variant={kind === 'unreachable' ? 'secondary' : 'primary'} onPress={main.onPress}
                {...(main.literal ? { literal: true } : {})} {...(main.busy ? { busy: true } : {})} {...(main.why ? { isDisabled: true, disabledReason: main.why } : {})}
              >
                {main.label}
              </Button>
            </Tooltip>
          )}
          {other}
        </div>
      )}
      {command && <div className={s.more}><Disclosure heading={false} title={command.label}><code translate="no">{command.text}</code></Disclosure></div>}
      {more && <div className={s.more}>{more}</div>}
    </div>
  );
}
