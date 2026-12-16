// Behaviour contract of the review model chooser (web ReviewModel.tsx: the shared ModelChooser; terminal ReviewModel.term.tsx:
// the kit's ModelPickPanel). With no computer nothing can be read, so these cases hold the drawer itself: it opens for the
// member asked, titled with the agent's name, and draws nothing while closed. Picks and their judgement are proved on real
// core by ReviewModel.test.tsx (web) and ReviewModel.term.test.tsx (terminal).
import { scenarios } from '../../../kit/scenario-types';
import { ReviewModel } from './ReviewModel';
import strings from './FileSettings.strings.en.json';

const title = (k: 'review.reviewer_model.pick' | 'review.verifier_model.pick') => strings[k].replace('{{name}}', 'helper');
const base = { name: 'helper', value: '', target: null, realm: null };

export default scenarios('ReviewModel', ReviewModel, {
  ignored: { realm: 'read only to learn whether Claude Code is set up on a computer; with no computer nothing is read' },
  cases: [
    {
      name: 'open for the reviewer: the drawer is titled with the agent',
      steps: [],
      props: (s) => ({ ...base, member: 'reviewer_model', onClose: s.fn('onClose'), onPick: s.fn('onPick'), onRefused: s.fn('onRefused') }),
      expect: { nodes: [{ target: { text: title('review.reviewer_model.pick') } }], calls: { onPick: 0, onRefused: 0 } },
    },
    {
      name: 'open for the checker: its own title',
      steps: [],
      props: (s) => ({ ...base, member: 'verifier_model', onClose: s.fn('onClose'), onPick: s.fn('onPick'), onRefused: s.fn('onRefused') }),
      expect: { nodes: [{ target: { text: title('review.verifier_model.pick') } }] },
    },
    {
      name: 'closed: nothing is drawn',
      steps: [],
      props: (s) => ({ ...base, member: null, onClose: s.fn('onClose'), onPick: s.fn('onPick'), onRefused: s.fn('onRefused') }),
      expect: { nodes: [{ target: { text: title('review.reviewer_model.pick') }, absent: true }] },
    },
  ],
});
