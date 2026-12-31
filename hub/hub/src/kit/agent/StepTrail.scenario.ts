// Behaviour contract of a step's outcome mark (web and terminal): each outcome carries its word, so a reader never has to
// tell outcomes apart by a symbol or a colour. The trail itself (StepTrail) is pinned by StepTrail.test.tsx and
// StepTrail.term.test.tsx.
import { scenarios } from '../scenario-types';
import { StepMark } from './StepTrail';
import sv from './SessionView.strings.en.json';

export default scenarios('StepMark', StepMark, {
  ignored: {
    visible: 'read: the web shows the word or keeps it for screen readers only; a terminal always writes the word as text',
  },
  unsupported: {},
  cases: [
    { name: 'a failed step says Failed', props: { state: 'failed' }, steps: [], expect: { nodes: [{ target: { text: new RegExp(sv['sv.step.failed']) } }] } },
    { name: 'a step that may have run says so', props: { state: 'unknown', visible: true }, steps: [], expect: { nodes: [{ target: { text: new RegExp(sv['sv.step.unknown']) } }] } },
    { name: 'a step a person refused says Denied', props: { state: 'denied', visible: true }, steps: [], expect: { nodes: [{ target: { text: new RegExp(sv['sv.step.denied']) } }] } },
    { name: 'a step with an open approval', props: { state: 'waits', visible: true }, steps: [], expect: { nodes: [{ target: { text: sv['sv.step.waits'] } }] } },
    { name: 'a step left undone', props: { state: 'notDone', visible: true }, steps: [], expect: { nodes: [{ target: { text: sv['sv.step.notDone'] } }] } },
    { name: 'an unanswered approval says Not decided in time', props: { state: 'notDecided', visible: true }, steps: [], expect: { nodes: [{ target: { text: sv['sv.step.notDecided'] } }] } },
    { name: 'a finished step says Done', props: { state: 'ok' }, steps: [], expect: { nodes: [{ target: { text: new RegExp(sv['sv.step.ok']) } }] } },
  ],
});
