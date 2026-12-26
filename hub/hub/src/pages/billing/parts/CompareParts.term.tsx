// Compare plans' own words for each plan in the terminal. The table's head there is one line of words (each plan's name),
// so the price stays the table's first row. The offers above the table hold each plan's button, or say why there is none,
// and say which one is recommended.
import { CellLines, RowNote } from '@kit';
import { Text } from '@term/prim';
import { say } from './Bits.pure';
import type * as Web from './CompareParts';

export type { CompareChoice, ComparePlan } from './CompareParts';

export const HEAD_LEADS: typeof Web.HEAD_LEADS = false;

/** The words over the labels, and each plan's name. The terminal's table asks for neither: its head draws each column's
 *  label itself. */
export const compareWhat: typeof Web.compareWhat = (t) => <Text>{t('plans.cmp.what')}</Text>;
export const compareHead: typeof Web.compareHead = ({ title }) => <Text bold>{title}</Text>;

/** The price, then how the term is billed and what it saves, each on its own line. */
export const comparePrice: typeof Web.comparePrice = ({ t, price }) => (
  <CellLines>
    {price?.kind === 'priced' || price?.kind === 'word' ? say(t, price.word) : t('plans.notListed')}
    {price?.kind === 'priced' && price.notes.map((n) => <RowNote key={n.k}>{say(t, n)}</RowNote>)}
  </CellLines>
);
