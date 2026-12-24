// Behaviour contract of the computer row (web and terminal): the name is read once, the state always in words, the
// server's name whenever the caller gives it, and the name opens the computer when it has a page.
import { scenarios } from '../scenario-types';
import { ComputerLetter, ComputerRow, ComputerRows, ComputerStatePill } from './ComputerRow';

const NO_CSS = 'no CSS classes in a terminal';

export default [
  scenarios('ComputerLetter', ComputerLetter, {
    ignored: {
      className: NO_CSS,
      size: 'pixel sizes (24/36 px); a terminal letter is always one cell',
    },
    unsupported: {},
    cases: [
      {
        name: 'the letter is decoration: a reader meets nothing for it',
        props: { name: 'atlas', color: '#e07a5f' },
        steps: [],
        expect: { nodes: [{ target: { role: 'img' }, absent: true }] },
      },
    ],
  }),
  scenarios('ComputerStatePill', ComputerStatePill, {
    ignored: {
      live: 'a slow pulse of the dot; a terminal dot holds still',
      wordId: 'an element id for aria-labelledby; terminal names are made of words',
      wordClassName: NO_CSS,
    },
    unsupported: {},
    cases: [
      { name: 'running is said in words', props: { state: 'running' }, steps: [], expect: { nodes: [{ target: { text: 'Running' } }] } },
      {
        name: 'a paused computer is never called stopped',
        props: { state: 'paused', columnLabels: ['Running', 'Paused'] },
        steps: [],
        expect: { nodes: [{ target: { text: 'Paused' } }], neverShown: ['Stopped'] },
      },
      {
        name: 'a state nobody knows is said as that',
        props: { state: 'unknown', fullWidth: true },
        steps: [],
        expect: { nodes: [{ target: { text: 'State not known' } }] },
      },
    ],
  }),
  scenarios('ComputerRow', ComputerRow, {
    ignored: {},
    unsupported: { actions: 'any controls, drawn as given after the state' },
    cases: [
      {
        name: 'the name, where it runs and its state',
        props: { computer: { name: 'atlas', color: '#e07a5f', state: 'running', place: 'Singapore · Swift Otter' } },
        steps: [],
        expect: { nodes: [{ target: { text: 'atlas' } }, { target: { text: 'Singapore · Swift Otter' } }, { target: { text: 'Running' } }] },
      },
      {
        name: 'a name with a page is a link, named by the computer alone',
        props: { computer: { name: 'borealis', state: 'stopped', href: '/computers/borealis' } },
        steps: [],
        expect: { nodes: [{ target: { role: 'link', name: 'borealis' } }, { target: { text: 'Stopped' } }] },
      },
    ],
  }),
  scenarios('ComputerRows', ComputerRows, {
    ignored: {},
    unsupported: {},
    cases: [
      {
        name: 'a named list, one computer to a line',
        props: { label: 'Computers here', computers: [{ id: 'a', name: 'atlas', state: 'running' }, { id: 'b', name: 'birch', state: 'failed' }] },
        steps: [],
        expect: { nodes: [{ target: { role: 'list', name: 'Computers here' } }, { target: { text: 'Running' } }, { target: { text: 'Failed' } }] },
      },
    ],
  }),
];
