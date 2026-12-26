// Behaviour contract of Drawing (web and terminal): a picture and nothing else; the words beside it are the state's own.
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { artComputerOff } from './art/computerOff';
import { Drawing } from './Drawing';

const DECORATIVE = 'decorative: the picture only repeats the words beside it and the terminal draws nothing for it';

export default scenarios('Drawing', loose(Drawing), {
  ignored: { art: DECORATIVE, grain: DECORATIVE, play: DECORATIVE, className: DECORATIVE },
  unsupported: {},
  cases: [
    {
      name: 'it says nothing of its own',
      props: { art: artComputerOff },
      steps: [],
      expect: { nodes: [{ target: { role: 'img' }, absent: true }] },
    },
  ],
});
