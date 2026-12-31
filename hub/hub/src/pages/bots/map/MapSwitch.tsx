// Map or List, over a Bot's tasks. What is pressed is remembered for the person and part of the address (workView.ts).
import { SegmentedControl, useStrings } from '@kit';
import strings from './strings.en.json';
import s from './switch.module.css';

export const WVIEW = 'wview';

export function MapSwitch({ view, onView }: { view: 'list' | 'map'; onView: (view: 'list' | 'map') => void }) {
  const t = useStrings(strings);
  return (
    <div className={s.bar}>
      <SegmentedControl<'list' | 'map'> label={t('switch')} value={view} onChange={onView} items={[{ id: 'map', label: t('map') }, { id: 'list', label: t('list') }]} />
    </div>
  );
}
