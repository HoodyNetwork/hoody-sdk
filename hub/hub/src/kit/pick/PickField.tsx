// PickField: the words around any part of this folder: its label above, its help and its error below. With it a kit Select, RadioGroup,
// DateField, TimeField or ColorPicker is replaced one for one:
//   <PickField label={t('from')} errorMessage={bad}>{(field) => <MailboxPick {...field} mailboxes={rows} value={v} onChange={set} />}</PickField>
import { type ReactNode, useId } from 'react';
import { cx } from '../controls/Button';
import { InfoLine } from '../overlays/InfoTip';
import { saysTheSame } from '../forms/described';
import f from '../forms/fields.module.css';

export interface PickFieldLook {
  label: string;
  isInvalid: boolean;
  'aria-describedby'?: string;
}

export interface PickWordsProps {
  label: string;
  /** The label is spoken, not drawn (a toolbar, a row that names the field already). */
  labelHidden?: boolean | undefined;
  /** A "?" right after the drawn label (RealmHelp). */
  help?: ReactNode;
  /** More text that is read with the field: its element's id. */
  'aria-describedby'?: string | undefined;
  /** Muted help under the field. */
  description?: ReactNode;
  /** Why the choice can't stand; the field turns red and reads it. */
  errorMessage?: string | undefined;
  className?: string | undefined;
  children: (field: PickFieldLook) => ReactNode;
}

export function PickField({ label, labelHidden, help, description: said, errorMessage, className, children, 'aria-describedby': more }: PickWordsProps) {
  const id = useId();
  const description = saysTheSame(said, errorMessage) ? undefined : said;
  const describedBy = [description ? `${id}-d` : '', errorMessage ? `${id}-e` : '', more ?? ''].filter(Boolean).join(' ');
  return (
    <div className={cx(f.field, className)} data-field-control="">
      {/* The part says its label itself: here it is only drawn. */}
      {labelHidden ? null : <InfoLine tip={help ? <>{help}</> : undefined} subject={label}><span className={f.label} data-field-label="" aria-hidden="true">{label}</span></InfoLine>}
      {children({ label, isInvalid: !!errorMessage, ...(describedBy ? { 'aria-describedby': describedBy } : {}) })}
      {description ? <span id={`${id}-d`} data-field-note="" className={f.description}>{description}</span> : null}
      {errorMessage ? <span id={`${id}-e`} data-field-note="" className={f.error} role="alert">{errorMessage}</span> : null}
    </div>
  );
}
