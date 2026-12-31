// One setting on one line: its name and the "?" at the start, its value, state or switch at the one right edge.
import { Icon, InfoTip, Outcome, Switch, type OutcomeLineProps } from '@kit';
import type { ReactNode } from 'react';
import s from './settings.module.css';

/** The "?" after a name: what it is, on hover, focus and press. `action`: one step further, under the text. */
export function Ask({ about, text, action }: { about: string; text: string; action?: { label: string; onPress: () => void } }) {
  return <InfoTip text={text} subject={about} mark={<Icon name="help" size="sm" />} {...(action ? { action } : {})} />;
}

export function Line({ name, tip, help, children, after }: {
  name: string;
  tip?: string | undefined;
  /** The page's own help button instead of a tip. */
  help?: ReactNode;
  children: ReactNode;
  after?: ReactNode;
}) {
  return (
    <div className={s.line}>
      <span className={s.name}>{name}{help ?? (tip ? <Ask about={name} text={tip} /> : null)}</span>
      <span className={s.value}>{children}</span>
      {after ? <div className={s.after}>{after}</div> : null}
    </div>
  );
}

export function SwitchLine({ name, tip, help, on, isDisabled, reason, onChange, outcome, error }: {
  name: string;
  tip: string;
  help?: ReactNode;
  on: boolean;
  isDisabled: boolean;
  /** Why it takes no press. */
  reason?: string | undefined;
  onChange: (on: boolean) => void;
  outcome?: OutcomeLineProps['outcome'];
  error?: unknown;
}) {
  return (
    <Line name={name} tip={tip} help={help} after={outcome ? <Outcome outcome={outcome} error={error} /> : null}>
      <Switch label={name} labelHidden isSelected={on} isDisabled={isDisabled} {...(isDisabled && reason ? { disabledReason: reason } : {})} onChange={onChange} />
    </Line>
  );
}

export const Lines = ({ children }: { children: ReactNode }) => <div className={s.lines}>{children}</div>;
