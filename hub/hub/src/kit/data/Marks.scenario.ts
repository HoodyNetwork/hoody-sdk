// The small row marks on both surfaces: what they say, not how they look.
import { scenarios } from '../scenario-types';
import { IconMark } from './Marks';

const LOOK = 'look only: the terminal draws no icon that only repeats the row, so there is no tile to shape or colour';

export default [
  scenarios('IconMark', IconMark, {
    ignored: {
      icon: LOOK,
      tone: LOOK,
      label: 'said for the web icon (under the pointer, read aloud); the terminal tile is blank cells, and the opened ticket says its category in words',
    },
    unsupported: {},
    cases: [
      {
        name: 'the badge in the tile keeps its own words',
        props: { icon: 'bell', badge: 'New' },
        steps: [],
        expect: { nodes: [{ target: { text: 'New' } }] },
      },
    ],
  }),
];
