// Behaviour contract of the picked computers' names (web and terminal): with one picked nothing stands there (the field names it), and
// with many a button opens every name. The terminal shows the first six at once; the web leaves them to the field's own line.
import { scenarios } from '../../../kit/scenario-types';
import { PickedList } from './PickedList';

const MANY = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: `node-${String(i + 1).padStart(2, '0')}`, color: null }));
const OPEN = { role: 'button', name: /Show all 12 names|and 6 more/ } as const;

export default scenarios('PickedList', PickedList, {
  ignored: {
    label: 'the web list\'s accessible name; in the terminal the names stand under the field, which has its own "Computers" label',
  },
  unsupported: {},
  cases: [
    {
      name: 'one picked: nothing is said twice',
      props: { label: 'Picked computers', items: MANY.slice(0, 1) },
      steps: [],
      expect: { nodes: [{ target: { text: /node-01/ }, absent: true }] },
    },
    {
      name: 'a long list: a button opens every name, and folds them again',
      props: { label: 'Picked computers', items: MANY },
      steps: [
        { expect: { nodes: [{ target: { text: /node-12/ }, absent: true }] } },
        { press: OPEN },
        { expect: { nodes: [{ target: { text: /node-01/ } }, { target: { text: /node-12/ } }] } },
        { press: { role: 'button', name: 'Show less' } },
      ],
      expect: { nodes: [{ target: { text: /node-12/ }, absent: true }, { target: OPEN }] },
    },
  ],
});
