// Behaviour contract of the Guide's ways to connect (web and terminal): toggle buttons in a named group; a press or an
// arrow key picks a way through onChange and focuses it. The web draws its own list, the terminal the kit's SideTabs.
import { scenarios } from '../../../kit/scenario-types';
import { DoorList, type DoorListItem } from './DoorList';

const items: readonly DoorListItem[] = [
  { id: 'cli', label: 'Command line', icon: 'terminal' },
  { id: 'ssh', label: 'SSH', icon: 'key' },
  { id: 'browser', label: 'Browser', icon: 'browser' },
];
const row = (name: string) => ({ role: 'button' as const, name });

export default scenarios('DoorList', DoorList, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'the group is named; the picked way says pressed, the others do not',
      props: { items, value: 'ssh', label: 'Ways to connect', onChange: () => {} },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Ways to connect' } }, { target: row('SSH'), states: { pressed: true } }, { target: row('Command line'), states: { pressed: false } }] },
    },
    {
      name: 'pressing another way reports its id once',
      props: (s) => ({ items, value: 'cli', label: 'Ways to connect', onChange: s.fn('onChange') }),
      steps: [{ press: row('Browser') }],
      expect: { calls: { onChange: [['browser']] } },
    },
    {
      name: 'Down on the picked way picks the next one and focuses it',
      props: (s) => ({ items, value: 'cli', label: 'Ways to connect', onChange: s.fn('onChange') }),
      steps: [{ focus: row('Command line') }, { key: 'down' }],
      expect: { calls: { onChange: [['ssh']] }, focused: row('SSH') },
    },
    {
      name: 'End picks the last way; Up on the first way picks nothing',
      props: (s) => ({ items, value: 'cli', label: 'Ways to connect', onChange: s.fn('onChange') }),
      steps: [{ focus: row('Command line') }, { key: 'up' }, { key: 'end' }],
      expect: { calls: { onChange: [['browser']] } },
    },
  ],
});
