// Behaviour contract of the pinned activity line (web and terminal). The rules both builds keep: the words are in one
// status region, the facts after them are drawn too, the host's controls are drawn whenever given and each works on its
// own; a line without words says nothing.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { Button } from '../controls/Button';
import { ActivityLine, type ActivityLineProps } from './ActivityLine';

const STOP = { role: 'button', name: 'Stop' };

export default scenarios<ActivityLineProps>('ActivityLine', ActivityLine, {
  ignored: {
    tone: 'read: look only: the mark before the words (loader, clock, warning) is hidden from assistive tech; the words carry the meaning',
    mark: "look only: a picture beside the words (a Bot's own mark), hidden from assistive tech; a terminal draws no picture and keeps its still mark",
  },
  unsupported: {},
  cases: [
    {
      name: 'the words are drawn in a status region, the facts after them',
      props: () => ({ words: 'Working…', meta: '2 tasks running' }),
      steps: [],
      expect: { nodes: [{ target: { role: 'status' } }, { target: { text: 'Working…' } }, { target: { text: '2 tasks running' } }] },
    },
    {
      name: "the host's control works on its own",
      props: (s) => ({ words: 'Writing the reply…', end: h(Button, { size: 'sm', onPress: s.fn('stop') }, 'Stop') }),
      steps: [{ press: STOP }],
      expect: { calls: { stop: 1 } },
    },
    {
      name: 'a name in the words is said with them, the control that belongs to them after them',
      props: (s) => ({ words: 'Working on: Check the logs', name: 'Check the logs', more: h(Button, { size: 'sm', onPress: s.fn('open') }, '2 tasks') }),
      steps: [{ press: { role: 'button', name: '2 tasks' } }],
      expect: { nodes: [{ target: { role: 'status' } }], calls: { open: 1 } },
    },
    {
      name: 'the time since it began is drawn after the words',
      props: () => ({ words: 'Working…', since: Date.now() - 3 * 3_600_000 }),
      steps: [],
      expect: { nodes: [{ target: { text: 'Working…' } }, { target: { text: '3 h 0 m' } }] },
    },
    {
      name: 'a wait and a warning are drawn with their words',
      props: () => ({ words: '1 task needs approval', tone: 'wait' }),
      steps: [],
      expect: { nodes: [{ target: { text: '1 task needs approval' } }] },
    },
    {
      name: "a line without words says nothing, and the host's control still works",
      props: (s) => ({ words: null, meta: '3 queued', end: h(Button, { size: 'sm', onPress: s.fn('stop') }, 'Stop') }),
      steps: [{ press: STOP }],
      expect: { neverShown: ['3 queued'], calls: { stop: 1 } },
    },
  ],
});
