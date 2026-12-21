import { scenarios } from '../scenario-types';
import { ComputerReads } from './ComputerReads';

export default scenarios('ComputerReads', ComputerReads, {
  cases: [
    {
      name: 'a single computer can be retried',
      props: (s) => ({ failures: [{ id: 'a', name: 'atlas', error: { status: 504 }, retry: s.fn('retry') }] }),
      steps: [{ press: { role: 'button', name: 'Try again' } }],
      expect: { calls: { retry: 1 }, nodes: [{ target: { role: 'status' } }] },
    },
    {
      name: 'a grouped retry addresses the chosen computer',
      props: (s) => ({ failures: [
        { id: 'a', name: 'atlas', reason: 'timeout', retry: s.fn('first') },
        { id: 'b', name: 'borealis', reason: 'timeout', retry: s.fn('second') },
      ] }),
      steps: [{ press: { role: 'button', name: '2 computers didn’t answer in time.' } }, { press: { role: 'button', name: 'Try again on borealis' } }],
      expect: { calls: { first: 0, second: 1 } },
    },
  ],
});
