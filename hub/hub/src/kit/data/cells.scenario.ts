// A mark cell given its complete words draws them where no table header says part of them, on the web and in the
// terminal alike.
import { scenarios } from '../scenario-types';
import { MarkCell } from './cells';

const markCell = scenarios('MarkCell', MarkCell, {
  ignored: {
    lead: 'only begins the short form the web draws in a table column whose header says the rest; the terminal draws `full`, which holds those words, wherever the cell sits',
  },
  unsupported: {},
  cases: [{
    name: 'a cell with its complete words draws them outside a table column',
    props: { children: '$12.90', lead: '7 days ·', full: '$12.90 for 7 days' },
    steps: [],
    expect: { nodes: [{ target: { text: '$12.90 for 7 days' } }] },
  }],
});

export default [markCell];
