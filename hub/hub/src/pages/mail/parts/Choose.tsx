// The choices of the email windows in the Hub's own form (kit/pick): never a browser's or a plain dropdown on the web.
// Same props as the kit's Select, RadioGroup and DateTimeField, so a form says only what is chosen. A terminal keeps its own.
import { hostEnv } from '@core';
import { ComputerPicker, DateTimeField, ProjectPicker, RadioGroup as KitRadioGroup, Select as KitSelect } from '@kit';
import { ComputerPick, DateTimePick, PickField, PickTiles, PlainPick, ProjectPick } from '@kit/pick';
import type { ComponentProps, ReactNode } from 'react';
import desk from './MailDesk.module.css';

type SelectProps<V extends string> = ComponentProps<typeof KitSelect<V>>;
type RadioProps<V extends string> = ComponentProps<typeof KitRadioGroup<V>>;

const onWeb = () => hostEnv().browserPage === true;

/** The label, help and error around a choice; a choice named by its row (aria-label) stands alone. */
function Named({ label, name, description, errorMessage, describedBy, children }: {
  label: ReactNode; name: string; description?: ReactNode; errorMessage?: ReactNode; /** The row's help, for a choice named by its row. */ describedBy?: string | undefined;
  children: (field: { label: string; isInvalid?: boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  if (!label) return <>{children({ label: name, ...(describedBy ? { 'aria-describedby': describedBy } : {}) })}</>;
  return (
    <PickField label={name} {...(description ? { description } : {}) as object} {...(errorMessage ? { errorMessage } : {}) as object}>
      {(field) => children(field as never)}
    </PickField>
  );
}

export function Select<V extends string>(props: SelectProps<V>) {
  if (!onWeb()) return <KitSelect<V> {...props} />;
  const { label, options, value, onChange, isDisabled, description, errorMessage, placeholder, add } = props;
  return (
    <Named label={label} name={String(label ?? props['aria-label'] ?? '')} description={description} errorMessage={errorMessage} describedBy={props['aria-describedby']}>
      {(field) => <PlainPick<V> {...field} options={options} value={value} onChange={onChange} isDisabled={isDisabled} {...(placeholder ? { placeholder } : {})} add={add} />}
    </Named>
  );
}

export function RadioGroup<V extends string>(props: RadioProps<V>) {
  // The choice a window starts with has a picture on each card: those are the kit's own large cards.
  if (!onWeb() || props.options.some((o) => o.picture)) return <KitRadioGroup<V> {...props} />;
  const { label, options, value, onChange, isDisabled, description, errorMessage, columns, orientation, variant } = props;
  return (
    <Named label={label} name={String(label ?? props['aria-label'] ?? '')} description={description} errorMessage={errorMessage}>
      {/* A list of whole sentences reads downwards; short choices stand beside each other. */}
      {(field) => <PickTiles<V> {...field} options={options} value={value} onChange={onChange} isDisabled={isDisabled} {...(options.length === 4 ? { className: desk.four! } : {})} stacked={variant === 'cards' && !columns && orientation !== 'horizontal'} />}
    </Named>
  );
}

export function WhenField(props: ComponentProps<typeof DateTimeField>) {
  if (!onWeb()) return <DateTimeField {...props} />;
  const { label, value, onChange, isDisabled, description, errorMessage } = props;
  return (
    <Named label={label} name={String(label ?? '')} description={description} errorMessage={errorMessage}>
      {(field) => <DateTimePick {...field} value={value} onChange={onChange} isDisabled={isDisabled} canClear />}
    </Named>
  );
}

/** Which computer; its label stands around it (PickerField). */
export function ComputerChoice(props: ComponentProps<typeof ComputerPicker>) {
  return onWeb() ? <ComputerPick {...props as ComponentProps<typeof ComputerPick>} /> : <ComputerPicker {...props} />;
}

export function ProjectChoice(props: ComponentProps<typeof ProjectPicker>) {
  return onWeb() ? <ProjectPick {...props as ComponentProps<typeof ProjectPick>} /> : <ProjectPicker {...props} />;
}
