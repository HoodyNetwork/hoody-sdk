// Terminal weekday picker: named group of checkboxes with two cells between days.
import { Checkbox, Fieldset, Row, useStrings } from '@kit';
import strings from '../strings.en.json';
import type * as Web from './DayPicker';

const DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const DayPicker: typeof Web.DayPicker = ({ selected, onChange, isDisabled }) => {
  const t = useStrings(strings);
  return (
    <Fieldset label={t('e.days')}>
      <Row gap={4} wrap>
        {DAYS.map((d) => (
          <Checkbox
            key={d}
            label={t(`ed.dowShort.${d}`)}
            isSelected={selected.includes(d)}
            {...(isDisabled ? { isDisabled } : {})}
            onChange={(on) => onChange(on ? [...selected, d].sort() : selected.filter((x) => x !== d))}
          />
        ))}
      </Row>
    </Fieldset>
  );
};
