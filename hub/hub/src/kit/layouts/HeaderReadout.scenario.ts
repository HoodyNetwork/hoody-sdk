// Behaviour contract of HeaderReadout, run on the web and in the terminal (src/term/scenario). The face differs on
// purpose (a plate beside the header's button on the web, one line of text in the terminal), so the cases hold what both
// share: a named group that shows its label and value and is nothing to press; a note under it; while reading, a busy
// group with no value and its reading words for a screen reader; a failed read shows its message as an alert, with a
// retry that calls back once and is off while the retry runs, and no retry without a callback.
import { scenarios } from '../scenario-types';
import { HeaderReadout } from './HeaderReadout';

const base = { label: 'Balance', 'aria-label': 'Wallet balance' };

const readout = scenarios('HeaderReadout', HeaderReadout, {
  ignored: { tone: 'read: look only: an edge on the web plate, a leading mark in the terminal; the words read the same (HeaderReadout.term.test.tsx holds the marks)' },
  unsupported: {},
  behavioural: ['loading', 'retrying'],
  cases: [
    {
      name: 'a named group shows the label and the value, and is nothing to press',
      props: { ...base, value: '$44.00' },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Wallet balance' } }, { target: { text: /Balance/ } }, { target: { text: /\$44\.00/ } }, { target: { role: 'button' }, absent: true }] },
    },
    {
      name: 'the note shows with the figure',
      props: { ...base, value: '$4.50', tone: 'warn', note: 'Low · Next renewal $12.00 on Dec 9' },
      steps: [],
      expect: { nodes: [{ target: { text: /\$4\.50/ } }, { target: { text: /Next renewal \$12\.00 on Dec 9/ } }] },
    },
    {
      name: 'reading: the group is busy, no value shows, and its reading words are there for a screen reader',
      props: { ...base, value: '$44.00', loading: true, loadingLabel: 'Reading balance…' },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Wallet balance' }, states: { busy: true } }, { target: { text: /Reading balance…/ } }], neverShown: ['$44.00'] },
    },
    {
      name: 'a failed read: the message is an alert in place of the figure; Try again calls back once',
      props: (s) => ({ ...base, value: '$44.00', error: 'Balance unavailable', onRetry: s.fn('onRetry'), retryLabel: 'Try again' }),
      steps: [{ press: { role: 'button', name: 'Try again' } }],
      expect: { calls: { onRetry: 1 }, nodes: [{ target: { role: 'alert' } }, { target: { text: /Balance unavailable/ } }], neverShown: ['$44.00'] },
    },
    {
      name: 'while the retry runs the action is off and does not call back',
      props: (s) => ({ ...base, error: 'Balance unavailable', onRetry: s.fn('onRetry'), retryLabel: 'Try again', retrying: true }),
      steps: [{ press: { role: 'button', name: 'Try again' }, force: true }],
      expect: { calls: { onRetry: 0 }, nodes: [{ target: { role: 'button', name: 'Try again' }, states: { disabled: true } }] },
    },
    {
      name: 'a failed read without a callback offers no retry',
      props: { ...base, error: 'Balance unavailable', retryLabel: 'Try again' },
      steps: [],
      expect: { nodes: [{ target: { text: /Balance unavailable/ } }, { target: { role: 'button' }, absent: true }] },
    },
  ],
});

export default [readout];
