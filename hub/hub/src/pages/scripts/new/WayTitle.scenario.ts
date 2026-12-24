// Behaviour contract of a way's title line ("How to start"), web and terminal: both draw the way's title. What stands before
// it differs on purpose: the web draws the way's own icon (its card's outline says which one is picked), the terminal draws
// the choice itself, "(•)" or "( )".
import { scenarios } from '../../../kit/scenario-types';
import { WayTitle } from './WayTitle';

export default scenarios('WayTitle', WayTitle, {
  ignored: { icon: 'look only: the terminal draws the choice mark in the place of the way\'s own icon, and the title says the way' },
  unsupported: {},
  cases: [
    {
      name: 'the picked way draws its title',
      props: { icon: 'sparkle', title: 'Start from an idea', on: true },
      steps: [],
      expect: { nodes: [{ target: { text: 'Start from an idea' } }], neverShown: ['( )'] },
    },
    {
      name: 'a way that is not picked draws its title',
      props: { icon: 'code', title: 'Write it yourself', on: false },
      steps: [],
      expect: { nodes: [{ target: { text: 'Write it yourself' } }], neverShown: ['(•)'] },
    },
  ],
});
