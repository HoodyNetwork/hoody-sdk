import { Select, useStrings } from '@kit';
import { CATEGORIES } from '../logic';
import strings from '../strings.en.json';
import { CATEGORY_ICON } from './CategoryMark';
import type { CategoryPick as Web } from './CategoryPick';

export const CategoryPick: typeof Web = ({ value, onChange, isDisabled, errorMessage, fieldRef }) => {
  const t = useStrings(strings);
  return (
    <Select
      triggerRef={fieldRef}
      label={t('new.category')}
      options={CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`), description: t(`categoryHint.${c}`), icon: CATEGORY_ICON[c] }))}
      value={value}
      onChange={onChange}
      isDisabled={isDisabled}
      isRequired
      errorMessage={errorMessage}
    />
  );
};
