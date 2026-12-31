// Behaviour contract of a dashboard tile (web and terminal): a value is read as written, a tile without its source offers
// the choice, and a button tells the host once per press and by nothing else.
import { scenarios } from '../scenario-types';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { Tile } from './Tile';
import type { TileSources } from './tile.read';

const none = () => ({ s: 'loading' }) as const;
const sources: TileSources = {
  own: (id) => ({ s: 'no', why: { w: 'connect', id, says: 'sign-ups for the app', shape: 'values' } }),
  page: none,
  number: () => ({ s: 'ok', v: { v: 3, form: { as: 'number', unit: '' } } }),
  list: none,
  state: none,
  computerNumber: none,
  computerList: none,
  computerState: none,
  button: () => ({ s: 'ok', v: { name: 'atlas', can: true } }),
  open: () => null,
};
const number = (reads: object): TileDoc => ({ id: 'tile-1', title: 'Sign-ups', number: { reads, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } }) as TileDoc;

export default scenarios('Tile', Tile, {
  ignored: { shape: 'look only (title and value on one line): the terminal always draws the title over the value' },
  unsupported: {},
  cases: [
    {
      name: 'a number under its title',
      props: { tile: number({ hub: 'computers.all' }), sources },
      steps: [],
      expect: { nodes: [{ target: { text: /^Sign-ups$/ } }, { target: { text: /^3$/ } }] },
      only: { platform: 'term', why: 'the web writes a figure twice, once drawn and once in full for a screen reader, so its text is found twice' },
    },
    {
      name: 'without its source: what it needs, and the choice',
      props: (s) => ({ tile: number({ from: 'own-1', field: 'today' }), sources, onAct: s.fn('act') }),
      steps: [{ press: { role: 'button', name: 'Choose a script' } }],
      expect: { calls: { act: 1 }, nodes: [{ target: { text: /Connect: sign-ups for the app/ } }] },
    },
    {
      name: 'an example: its value, and the word that says what it is',
      // As it is drawn, with the terminal's mark before it; the web says it once more for a screen reader, after "Example".
      props: { tile: { id: 'tile-1', title: 'App', state: { reads: { from: 'own-1', field: 'open' }, says: 'none' } }, sources: { ...sources, example: () => ({ open: 'Online now' }) } },
      steps: [],
      expect: { nodes: [{ target: { text: /^Example$/ } }, { target: { text: /^(\S )?Online now$/ } }, { target: { text: /Connect: / }, absent: true }] },
    },
    {
      name: 'a button: one press, one call',
      props: (s) => ({ tile: { id: 'tile-1', title: 'Do it', actions: { buttons: [{ do: 'computer.start', on: 'own-1' }] } }, sources, onAct: s.fn('act') }),
      steps: [{ press: { role: 'button', name: 'Start atlas' } }],
      expect: { calls: { act: 1 } },
    },
  ],
});
