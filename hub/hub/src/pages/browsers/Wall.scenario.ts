// Behaviour contract of the running browsers: a wall of pictures on the web, a list in the terminal. Rows need the page's data, so
// they are proved on the page (web: page.test.ts, stills.test.tsx; terminal: list.term.test.tsx); here: nothing runs.
import { createElement as h } from 'react';
import { atRoute, loose } from '@kit/layouts/scenarioRoute';
import { scenarios } from '@kit/scenario-types';
import strings from './strings.en.json';
import { FarmMenu, Picked, Tile, Wall } from './Wall';

const TERM = { platform: 'term' as const, why: 'the web draws pictures and is proved on the page (page.test.ts)' };
const SEVERAL = 'choosing several browsers is for the wall of pictures: in the terminal each row has its own Stop';
const PICTURE = 'a tile is the picture of a browser: the terminal has rows (Wall.term.tsx)';
const mount = ((C: unknown, p: Record<string, unknown>) => atRoute(() => h(C as never, p), '/browsers')) as never;

export default [
  scenarios('Wall', loose(Wall), {
    ignored: { on: 'the computer whose memory the web shows beside the wall: the list has no room for it, the Computers page says it' },
    unsupported: {},
    cases: [
      {
        name: 'nothing runs: it says so, and looks nothing up by itself',
        only: TERM,
        props: (s) => ({ rows: [], reading: false, on: undefined, lookup: s.fn('lookup'), reload: s.fn('reload') }),
        mount,
        steps: [],
        expect: { calls: { lookup: 0, reload: 0 }, nodes: [{ target: { text: strings.noneRun } }] },
      },
    ],
  }),
  scenarios('Picked', loose(Picked), {
    ignored: { rows: SEVERAL, all: SEVERAL, clear: SEVERAL, bulk: SEVERAL },
    unsupported: {},
    cases: [
      {
        name: 'the terminal draws no bar for chosen browsers',
        only: TERM,
        props: (s) => ({ rows: [], clear: s.fn('clear'), bulk: {} }),
        steps: [],
        expect: { calls: { clear: 0 }, nodes: [{ target: { role: 'button' }, absent: true }] },
      },
    ],
  }),
  scenarios('FarmMenu', loose(FarmMenu), {
    ignored: { choose: SEVERAL },
    unsupported: {},
    cases: [
      {
        name: 'one menu, and nothing happens before it is opened',
        only: TERM,
        props: (s) => ({ rows: [], bulk: { askStop: s.fn('askStop') }, lookup: s.fn('lookup'), reload: s.fn('reload') }),
        mount,
        steps: [],
        expect: { calls: { askStop: 0, lookup: 0, reload: 0 }, nodes: [{ target: { role: 'button', name: strings.more } }] },
      },
    ],
  }),
  scenarios('Tile', loose(Tile), {
    ignored: { row: PICTURE, ticked: PICTURE, tick: PICTURE, hand: PICTURE, small: PICTURE, point: PICTURE, several: PICTURE },
    unsupported: {},
    cases: [
      {
        name: 'the terminal draws no picture of a browser',
        only: TERM,
        props: (s) => ({ row: {}, ticked: false, tick: s.fn('tick'), hand: s.fn('hand'), small: false, point: s.fn('point') }),
        steps: [],
        expect: { calls: { tick: 0, hand: 0, point: 0 }, nodes: [{ target: { role: 'button' }, absent: true }] },
      },
    ],
  }),
];
