// Behaviour contract of SpeedBars (web and terminal): a button beside whose name they stand keeps its press and is
// described by their words, and only Hoody Free has them.
import { createElement as h } from 'react';
import { Button } from '../controls/Button';
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { SpeedBars, type SpeedBarsProps } from './SpeedBars';

const InButton = (p: SpeedBarsProps & { onPress?: () => void }) =>
  h(Button, { onPress: p.onPress, 'aria-label': 'Model', 'aria-describedby': 'speed-words' }, 'A name', h(SpeedBars, { spec: p.spec, within: true, wordsId: 'speed-words' }));

export default scenarios('SpeedBars', loose(InButton), {
  ignored: { onOwn: 'the action of the web card; the terminal draws the bars as text and has no card' },
  unsupported: {},
  cases: [
    {
      name: 'Hoody Free: the button is described by the speed and keeps its press',
      props: (s) => ({ spec: 'hoody-ai/hoody-free', onPress: s.fn('press') }),
      steps: [{ press: { role: 'button', name: 'Model' } }],
      expect: { calls: { press: 1 }, nodes: [{ target: { role: 'button', name: 'Model' }, description: /Speed: 2 of 5/ }] },
    },
    {
      name: 'any other model has none',
      props: { spec: 'hoody-ai/hoody-fast' },
      steps: [],
      expect: { nodes: [{ target: { role: 'button', name: 'Model' } }], neverShown: ['Speed: 2 of 5', '▂▄___'] },
    },
  ],
});
