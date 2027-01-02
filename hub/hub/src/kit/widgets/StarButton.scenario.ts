// Behaviour contract of StarButton, run on the web and in the terminal (src/term/scenario).
// The name differs on purpose: the web reads `name` aloud, a terminal link is named by the words and number it draws. Both
// start with the label.
import { scenarios } from '../scenario-types';
import { StarButton } from './StarButton';

const href = 'https://github.com/HoodyNetwork/hoody-sdk';

export default scenarios('StarButton', StarButton, {
  cases: [
    {
      name: 'with a number it is one link that names the number, and a press runs onPress once',
      props: (s) => ({ href, label: 'Give a star', count: '1,000', name: 'Give a star on GitHub, 1,000 stars', onPress: s.fn('onPress') }),
      steps: [{ press: { role: 'link', name: /^Give a star.*1,000/ } }],
      expect: { calls: { onPress: 1 } },
    },
    {
      name: 'without a number it is the words alone',
      props: { href, label: 'Give a star', name: 'Give a star on GitHub' },
      steps: [],
      expect: { nodes: [{ target: { role: 'link', name: /^Give a star/ } }, { target: { role: 'link', name: /\d/ }, absent: true }] },
    },
  ],
});
