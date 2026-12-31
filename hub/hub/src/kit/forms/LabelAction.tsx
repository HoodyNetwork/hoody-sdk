// The quiet blue action at the end of a field's label line: "Suggest another name", "New project". One per field.
import type { ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Icon, type IconName } from '../icons';
import { useFieldLock } from './lock';
import s from './LabelAction.module.css';

export function LabelAction({ icon, onPress, isDisabled, children }: { icon?: IconName; onPress: () => void; isDisabled?: boolean; children: string }) {
  const locked = useFieldLock(isDisabled);
  const press = useDisabledPressRef<HTMLButtonElement>();
  return (
    <AriaButton ref={press} className={s.action} onPress={onPress} isDisabled={locked}>
      {icon && <Icon name={icon} size="sm" />}
      <span>{children}</span>
    </AriaButton>
  );
}

/** The label at the start and its action at the end of one line; without an action nothing is drawn around the label. */
export function LabelLine({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return action ? <div className={s.line}>{children}{action}</div> : <>{children}</>;
}
