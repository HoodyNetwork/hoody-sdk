// Behaviour contract of Chart (web and terminal): named by its label, described by its range and values, the values as a
// table on demand, and an unknown value never written as 0. Presentational: no actions.
import { scenarios } from '../scenario-types';
import { Chart } from './Chart';

const week = { label: 'Sign-ups per day', labels: ['Mon', 'Tue', 'Wed'], series: [{ id: 'a', name: 'Sign-ups', values: [31, null, 42] }] };

export default scenarios('Chart', Chart, {
  ignored: {
    height: 'look only: a terminal chart is one line per series',
    fill: 'look only: a terminal chart is one line per series, whatever room its card has',
    mark: 'the terminal has no read-out of a point; the tile around the chart says "Example", and its label names it as one (Tile.term.tsx)',
    className: 'no CSS classes in a terminal',
  },
  unsupported: {},
  cases: [
    {
      name: 'the drawing is named and says its lowest, highest and latest value',
      props: { ...week, kind: 'line' },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Sign-ups per day' }, description: /lowest 31, highest 42, latest 42/ }] },
    },
    {
      name: 'the same values as a table; the missing one is said, not 0',
      props: { ...week, table: true },
      steps: [],
      expect: { nodes: [{ target: { role: 'table', name: 'Sign-ups per day' } }, { target: { text: /^No value$/ } }, { target: { text: /^42$/ } }, { target: { text: /^0$/ }, absent: true }] },
    },
    {
      name: 'without any value it says so',
      props: { ...week, series: [{ id: 'a', name: 'Sign-ups', values: [null, null, null] }] },
      steps: [],
      expect: { nodes: [{ target: { text: /^No values yet$/ } }] },
    },
  ],
});
