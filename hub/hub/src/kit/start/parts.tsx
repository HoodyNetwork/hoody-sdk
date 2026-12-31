// The drawn parts of the windows that start something on a computer (Keep a program running, Run a program): the large cards
// to begin with, the dark command line, two short fields side by side, a part's name with its quiet action, and the fold that
// says its present answer at the right edge. The owner chose the form on 29 December. The terminal: parts.term.tsx.
import { type ReactNode, type Ref, useEffect, useId, useRef } from 'react';
import { FieldError, Input, Label, TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps } from 'react-aria-components';
import { Icon } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import s from './start.module.css';

export interface StartCard<V extends string = string> {
  id: V;
  name: string;
  /** Two or three words on it. */
  line: string;
  sign: PixelSignName;
}

/** The parts of the form, one under the other. */
export function StartForm({ children }: { children: ReactNode }) {
  return <div className={s.form}>{children}</div>;
}

/** What belongs together: a field and what stands right under it. */
export function StartField({ children }: { children: ReactNode }) {
  return <div className={s.field}>{children}</div>;
}

/** Rows of fields and what stands under them. */
export function StartLines({ children }: { children: ReactNode }) {
  return <div className={s.lines}>{children}</div>;
}

/** One row: its fields side by side, and at the end what takes it away. `wide`: three fields, the last with more room. */
export function StartLine({ children, end, wide = false }: { children: ReactNode; end: ReactNode; wide?: boolean }) {
  return (
    <div className={s.line} data-wide={wide ? '' : undefined}>
      <div className={s.lineFields}>{children}</div>
      <div className={s.lineEnd}>{end}</div>
    </div>
  );
}

/** Two short fields side by side; one under the other where the window is narrow. */
export function StartTwo({ children }: { children: ReactNode }) {
  return <div className={s.two}>{children}</div>;
}

/** A part's name, its question sign beside it (an InfoTip), and its one quiet action at the end of the line. */
export function StartLabel({ children, help, action }: { children: string; help?: ReactNode; action?: ReactNode }) {
  return <div className={s.label}><span className={s.labelName}>{children}{help ?? null}</span>{action ?? null}</div>;
}

/** Up to four large cards, a picture above each name. None picked is fine: they are a beginning, not a duty. `beside`: up to
 *  three, the picture beside the name, for a choice further down in the form. */
export function StartCards<V extends string>({ label, cards, value, onChange, beside = false, isDisabled = false }: { label: string; cards: readonly StartCard<V>[]; value: V | undefined; onChange: (id: V) => void; beside?: boolean; isDisabled?: boolean }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={s.cards} data-beside={beside ? '' : undefined}>
      {cards.map((c) => (
        <label key={c.id} className={s.card} data-selected={c.id === value ? '' : undefined}>
          <input type="radio" name={id} value={c.id} checked={c.id === value} disabled={isDisabled} onChange={() => onChange(c.id)} aria-label={c.name} aria-describedby={`${id}-${c.id}`} />
          <span className={s.cardPicture} aria-hidden="true"><PixelSign name={c.sign} size={beside ? 24 : 32} /></span>
          <span className={s.cardName}>{c.name}</span>
          <span id={`${id}-${c.id}`} className={s.cardLine}>{c.line}</span>
          <span className={s.tick} aria-hidden="true"><Icon name="check" size="sm" /></span>
        </label>
      ))}
    </div>
  );
}

export interface CommandLineProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  errorMessage?: string | undefined;
  isDisabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onKeyDown?: AriaTextFieldProps['onKeyDown'];
  /** One quiet control at the end of the line. */
  end?: ReactNode;
}

/** One command, on the dark ground of a terminal. */
export function CommandLine({ label, value, onChange, placeholder, errorMessage, isDisabled = false, inputRef, onKeyDown, end }: CommandLineProps) {
  return (
    <AriaTextField className={s.field} value={value} onChange={onChange} isDisabled={isDisabled} isInvalid={!!errorMessage} validationBehavior="aria" {...(onKeyDown ? { onKeyDown } : {})}>
      <Label className={s.labelText}>{label}</Label>
      <div className={s.command} dir="ltr">
        <span className={s.prompt} aria-hidden="true">$</span>
        <Input ref={inputRef} className={s.commandInput} placeholder={placeholder} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        {end ? <span className={s.commandEnd}>{end}</span> : null}
      </div>
      <FieldError className={s.error}>{errorMessage}</FieldError>
    </AriaTextField>
  );
}

/** One line with its present answer at the right edge; pressed, it opens in place. A fold inside another has no picture. */
export function StartFold({ sign, title, answer, isOpen, onOpenChange, children }: { sign?: PixelSignName; title: string; answer?: string | undefined; isOpen: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  // Opened by the person: what it holds comes into sight.
  const was = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !was.current) root.current?.scrollIntoView({ block: 'nearest' });
    was.current = isOpen;
  }, [isOpen]);
  return (
    <section ref={root} className={s.fold} data-open={isOpen ? '' : undefined}>
      <button type="button" className={s.foldLine} aria-expanded={isOpen} aria-controls={isOpen ? id : undefined} onClick={() => onOpenChange(!isOpen)}>
        {sign ? <PixelSign name={sign} size={24} /> : null}
        <span className={s.foldTitle}>{title}</span>{' '}
        {answer ? <span className={s.foldAnswer}><bdi>{answer}</bdi></span> : null}
        <Icon name="chevron-down" size="sm" className={s.chevron} />
      </button>
      {isOpen ? <div id={id} className={s.foldBody}>{children}</div> : null}
    </section>
  );
}

/** The folds, one under the other, at the form's end. */
export function StartFolds({ children }: { children: ReactNode }) {
  return <div className={s.folds}>{children}</div>;
}
