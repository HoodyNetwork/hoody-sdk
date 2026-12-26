// The ways to connect in the terminal: the kit's side tabs (one column of words; the current one is marked and bold).
import { SideTabs } from '@kit';
import type * as Web from './DoorList';

export type { DoorListItem, DoorListProps } from './DoorList';

export const DoorList: typeof Web.DoorList = ({ items, value, onChange, label }) => <SideTabs label={label} items={items} value={value} onChange={onChange} />;
