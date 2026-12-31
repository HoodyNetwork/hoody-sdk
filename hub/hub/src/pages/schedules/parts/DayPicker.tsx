// Multi-select weekday toggle chips for weekly schedules, grouping weekdays and weekend days.
import { Button, Fieldset, Row, useStrings } from '@kit';
import strings from '../strings.en.json';

export interface DayPickerProps {
  /** Selected weekday indices (0 = Sunday .. 6 = Saturday). */
  selected: readonly number[];
  /** Called with the sorted weekday indices after a toggle. */
  onChange: (days: number[]) => void;
  /** Disable toggling while a save is busy or pending. */
  isDisabled?: boolean;
}

const WEEKDAYS = [1, 2, 3, 4, 5] as const;
const WEEKEND = [6, 0] as const;

/** Multi-select day toggle chips grouped into weekdays and weekend. */
export function DayPicker({ selected, onChange, isDisabled }: DayPickerProps) {
  const t = useStrings(strings);
  const toggle = (d: number) => {
    const on = !selected.includes(d);
    onChange(on ? [...selected, d].sort() : selected.filter((x) => x !== d));
  };
  const renderGroup = (days: readonly (0 | 1 | 2 | 3 | 4 | 5 | 6)[]) => (
    <Row gap={1} wrap>
      {days.map((d) => {
        const on = selected.includes(d);
        return (
          <Button
            key={d}
            size="sm"
            variant="secondary"
            chip={false}
            pressed={on}
            {...(isDisabled ? { isDisabled } : {})}
            aria-label={t(`ed.dow.${d}`)}
            onPress={() => toggle(d)}
          >
            {t(`ed.dowShort.${d}`)}
          </Button>
        );
      })}
    </Row>
  );
  return (
    <Fieldset label={t('e.days')}>
      <Row gap={3} wrap oneLine>
        {renderGroup(WEEKDAYS)}
        {renderGroup(WEEKEND)}
      </Row>
    </Fieldset>
  );
}
