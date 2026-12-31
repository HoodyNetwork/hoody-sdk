// The category of a new ticket: the Hub's dropdown, each with what it covers.
import { useStrings } from '@kit';
import type { Ref } from 'react';
import { PickField, PlainPick } from '../../../kit/pick';
import { CATEGORIES, type Category } from '../logic';
import strings from '../strings.en.json';
import { CATEGORY_ICON } from './CategoryMark';

export interface CategoryPickProps {
  value: Category | undefined;
  onChange: (value: Category) => void;
  isDisabled: boolean;
  errorMessage: string | undefined;
  fieldRef: Ref<HTMLButtonElement>;
}

export function CategoryPick({ value, onChange, isDisabled, errorMessage, fieldRef }: CategoryPickProps) {
  const t = useStrings(strings);
  return (
    <PickField label={t('new.category')} errorMessage={errorMessage}>
      {(field) => (
        <PlainPick
          {...field}
          fieldRef={fieldRef}
          options={CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`), description: t(`categoryHint.${c}`), icon: CATEGORY_ICON[c] }))}
          value={value}
          onChange={onChange}
          isDisabled={isDisabled}
        />
      )}
    </PickField>
  );
}
