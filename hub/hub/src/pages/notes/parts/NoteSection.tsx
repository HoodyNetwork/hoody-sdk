// The section a note goes to, in the Hub's one dropdown (kit pick), with "New section" at its foot. The terminal has none:
// NoteSection.term.tsx.
import { PixelSign, TextField, useStrings } from '@kit';
import { Pick } from '@kit/pick';
import strings from '../strings.en.json';
import type { Section } from '../types';
import s from './desk.module.css';

/** The choice "New section": its name is typed below. */
export const NEW = 'new';

export interface NoteSectionProps {
  sections: readonly Section[];
  /** A section's id, NEW, or nothing chosen yet. */
  value: string | undefined;
  onChange: (id: string) => void;
  name: string;
  onName: (name: string) => void;
  nameError?: string | null;
  isDisabled?: boolean;
}

export function NoteSection({ sections, value, onChange, name, onName, nameError, isDisabled = false }: NoteSectionProps) {
  const t = useStrings(strings);
  const mark = <PixelSign name="book" size={20} />;
  return (
    <>
      <div className={s.field}>
        <span aria-hidden="true">{t('col.section')}</span>
        <Pick
          plain
          label={t('col.section')}
          placeholder={t('section.pick')}
          sign="book"
          value={value}
          onChange={onChange}
          isDisabled={isDisabled}
          rows={sections.map((x) => ({ id: x.id, name: x.name || t('section.unnamed'), mark, ...(x.canAdd ? {} : { disabledReason: t('section.readOnly') }) }))}
          add={{ label: t('list.newSection'), onPress: () => onChange(NEW) }}
          {...(value === NEW ? { fieldRow: { id: NEW, name: t('list.newSection'), mark } } : {})}
        />
      </div>
      {value === NEW && <TextField label={t('section.name')} value={name} onChange={onName} autoFocus focusOnError isDisabled={isDisabled} description={t('section.onlyYou')} {...(nameError ? { errorMessage: nameError } : {})} />}
    </>
  );
}
