// The ways to connect in the terminal: the kit's radio group, one way a row with what it is for beside its name. The
// web's sockets gave each name the two cells of its sign.
import { RadioGroup } from '@kit';
import { Box } from '@term/prim';
import type { ReactNode } from 'react';
import type { WayChoice } from './Ways';

export type { WayChoice } from './Ways';

export function Ways<V extends string>({ label, ways, value, onPick, children }: { label: string; ways: readonly WayChoice<V>[]; value: V; onPick: (id: V) => void; children?: ReactNode }) {
  return (
    <Box dir="column" shrink={0} pad={{ bottom: 1 }}>
      <RadioGroup aria-label={label} lineBeside options={ways.map(({ id, name, note }) => ({ value: id, label: name, description: note }))} value={value} onChange={onPick} />
      {children}
    </Box>
  );
}

/** Always at the heading here: a line of words has room there at 80 columns too. */
export const GuideWay = ({ place, children }: { place: 'heading' | 'under'; children: ReactNode }): ReactNode => (place === 'heading' ? children : null);
