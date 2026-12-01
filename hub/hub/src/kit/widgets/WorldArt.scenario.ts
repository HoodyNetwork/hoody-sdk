// Behaviour contract of WorldArt (web and terminal): a picture and nothing else; what it stands beside is drawn as it is.
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { WorldArt } from './WorldArt';

const DECORATIVE = 'decorative: the picture has no meaning of its own and the terminal draws nothing for it';

export default scenarios('WorldArt', loose(WorldArt), {
  ignored: { variant: DECORATIVE, className: DECORATIVE, align: 'look only: where the content and the picture sit in the row; the terminal draws the content as it is', place: 'look only: whether the picture sits beside the content or above it; the terminal draws no picture' },
  unsupported: {},
  cases: [
    {
      name: 'what it stands beside is drawn',
      props: { children: 'Your free server is on hold' },
      steps: [],
      expect: { nodes: [{ target: { text: 'Your free server is on hold' } }] },
    },
  ],
});
