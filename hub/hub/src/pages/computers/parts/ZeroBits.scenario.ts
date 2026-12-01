// Behaviour contract of the zero state's Check again (Reread) and Go to Home (HomeWay), web and terminal.
// Reread: the terminal hears no return to the page, so it offers Check again (a press reads the setup again); the web
// draws nothing (a return to the page reads the setup by itself). HomeWay: Go to Home where a load serves Home; in the
// terminal not for the free-server check states, whose check is a hand-off beside the state (CheckHandoff).
import { scenarios } from '../../../kit/scenario-types';
import { HomeWay, Reread } from './ZeroBits';
import strings from '../strings.en.json';

const AGAIN = { role: 'button', name: strings['zero.retry'] } as const;
const HOME = { role: 'button', name: strings['zero.home'] } as const;

const reread = scenarios('Reread', Reread, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'Check again: a press reads the setup again',
      only: { platform: 'term', why: 'the web draws no Check again (see the web case)' },
      covers: ['onPress'],
      props: (s) => ({ onPress: s.fn('onPress'), busy: false }),
      steps: [{ press: AGAIN }],
      expect: { calls: { onPress: 1 } },
    },
    {
      name: 'while the read is out, Check again says it is busy',
      only: { platform: 'term', why: 'the web draws no Check again (see the web case)' },
      covers: ['busy'],
      props: (s) => ({ onPress: s.fn('onPress'), busy: true }),
      steps: [],
      expect: { nodes: [{ target: AGAIN, states: { busy: true } }] },
    },
    {
      name: 'the web draws nothing: a return to the page reads the setup by itself',
      only: { platform: 'web', why: 'the terminal offers Check again (see the term cases)' },
      props: (s) => ({ onPress: s.fn('onPress'), busy: false }),
      steps: [],
      expect: { nodes: [{ target: AGAIN, absent: true }] },
    },
  ],
});

const homeWay = scenarios('HomeWay', HomeWay, {
  ignored: { primary: 'read: the main or the second button face; look only' },
  unsupported: {},
  cases: [
    {
      name: 'Go to Home: a press calls onHome',
      covers: ['onHome'],
      props: (s) => ({ kind: 'held', primary: true, onHome: s.fn('onHome') }),
      steps: [{ press: HOME }],
      expect: { calls: { onHome: 1 } },
    },
    {
      name: 'a load that serves no Home offers no Go to Home',
      props: { kind: 'held', primary: true },
      steps: [],
      expect: { nodes: [{ target: HOME, absent: true }] },
    },
    {
      name: 'a free-server check state: the check is handed off beside the state, not through Home',
      only: { platform: 'term', why: 'the web starts the check in Home, so it keeps Go to Home there' },
      covers: ['kind'],
      props: (s) => ({ kind: 'checkRequired', primary: true, onHome: s.fn('onHome') }),
      steps: [],
      expect: { nodes: [{ target: HOME, absent: true }] },
    },
  ],
});

export default [reread, homeWay];
