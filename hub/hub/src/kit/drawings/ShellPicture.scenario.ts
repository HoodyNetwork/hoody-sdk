// Behaviour contract of ShellPicture (web and terminal): a picture and nothing else; the words beside it are the state's own.
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { ShellPicture } from './ShellPicture';

export default scenarios('ShellPicture', loose(ShellPicture), {
  ignored: { kind: 'decorative: the picture only repeats the words beside it and the terminal draws nothing for it' },
  unsupported: {},
  cases: [
    {
      name: 'it says nothing of its own',
      props: { kind: 'off' },
      steps: [],
      expect: { nodes: [{ target: { role: 'img' }, absent: true }] },
    },
  ],
});
