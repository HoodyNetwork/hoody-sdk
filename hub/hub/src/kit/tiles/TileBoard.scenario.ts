// Behaviour contract of the board of a dashboard's tiles (web and terminal): every tile is drawn once, under what leads them, and
// on Home the board leaves the Hub's own screen as it is. How the tiles share rows and grow is a matter of a large window.
import { createElement as h } from 'react';
import { atRoute, loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { HomeTileBoard, TileBoard } from './TileBoard';

const note = (id: string, title: string): TileDoc => ({ id, title, note: { text: title } });
const TWO = [note('tile-1', 'Sign-ups'), note('tile-2', 'Revenue')];

export default [
  scenarios('TileBoard', loose(TileBoard), {
    ignored: {
      density: 'look only: how close rows of tables stand; terminal rows are one line each',
      wall: 'look only: a screen on a wall; a terminal fills no height and has one letter size',
    },
    unsupported: {},
    cases: [
      {
        name: 'the tiles under what leads them, each once',
        props: { header: { title: 'App' }, tiles: TWO.map((tile) => ({ tile, size: 'm' })), lead: 'Nothing is connected yet.', draw: (tile: TileDoc) => h('p', null, `drawn ${tile.title}`) },
        mount: (C, p, _s, html) => atRoute(() => h(C, { ...(p as Record<string, unknown>), draw: (tile: TileDoc) => (html as typeof h)('p', null, `drawn ${tile.title}`) } as never)),
        steps: [],
        expect: { nodes: [{ target: { text: 'Nothing is connected yet.' } }, { target: { text: 'drawn Sign-ups' } }, { target: { text: 'drawn Revenue' } }] },
      },
    ],
  }),
  scenarios('HomeTileBoard', loose(HomeTileBoard), {
    ignored: {
      items: 'look only: which small tiles share a row of a wide window; the terminal gives each its own place',
      tiles: 'look only: which small tiles share a row of a wide window; the terminal gives each its own place',
      columns: 'look only: how many columns the shared rows may take; the terminal lays its cards out by its own width',
    },
    unsupported: {},
    cases: [
      {
        name: 'what stands in it is drawn as it is',
        props: { items: [], tiles: TWO },
        mount: (C, p, _s, html) => h(C, { ...(p as Record<string, unknown>), children: (html as typeof h)('p', null, 'Home') } as never),
        steps: [],
        expect: { nodes: [{ target: { text: 'Home' } }] },
      },
    ],
  }),
];
