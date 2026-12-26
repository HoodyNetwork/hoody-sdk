// Behaviour contract of the line about what a dashboard needs (web and terminal): its sentence, and one button that asks once per press.
import { scenarios } from '../scenario-types';
import { ConnectLine } from './ConnectLine';

export default scenarios('ConnectLine', ConnectLine, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'the button asks once per press',
      props: (s) => ({ text: 'Nothing is connected yet.', onConnect: s.fn('connect') }),
      steps: [{ press: { role: 'button', name: 'Connect' } }],
      expect: { calls: { connect: 1 }, nodes: [{ target: { text: /Nothing is connected yet\./ } }] },
    },
    {
      name: 'without a way to connect it only says something',
      props: { text: 'You can connect it once it is kept.' },
      steps: [],
      expect: { nodes: [{ target: { text: /You can connect it once it is kept\./ } }, { target: { role: 'button' }, absent: true }] },
    },
  ],
});
