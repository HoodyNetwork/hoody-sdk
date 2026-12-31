// The Chat apps table's App cell: the app's own logo, then the name the person gave the connection ("Support chat"), so a row
// says which app it is at every width (the Kind column, which names the app in words, is dropped on a narrow page). A render
// function the column's cell callback calls with its translator (as TaskCell), in its own module so the terminal sibling
// (KindCell.term.tsx) can leave out a logo the terminal does not draw.
import { MarkCell, Icon, type Translate } from '@kit';
import type { Channel } from '../data';
import type strings from '../strings.en.json';

export function kindCell(c: Pick<Channel, 'kind' | 'label'>, t: Translate<typeof strings>) {
  return (
    <MarkCell mark={<Icon name={c.kind} label={t(`chan.kind.${c.kind}`)} />}>{c.label}</MarkCell>
  );
}
