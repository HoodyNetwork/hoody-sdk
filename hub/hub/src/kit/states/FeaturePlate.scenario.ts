// Summary readings and supporting copy are available without the graphical frame.
import { scenarios } from '../scenario-types';
import { FeaturePlate, PlateSentence } from './FeaturePlate';

const plate = scenarios('FeaturePlate', FeaturePlate, {
  ignored: { className: 'Web styling hook' },
  unsupported: {},
  cases: [{
    name: 'the group has a name without a visible heading',
    props: { label: 'Resources', items: [{ label: 'Memory', value: '8 GB' }], chips: [{ label: 'Desktop' }] },
    steps: [],
    expect: { nodes: [{ target: { role: 'group', name: 'Resources' } }, { target: { text: '8 GB' } }, { target: { text: 'Desktop' } }] },
  }],
});

const sentence = scenarios('PlateSentence', PlateSentence, {
  ignored: {},
  unsupported: {},
  cases: [{
    name: 'a hero names the section',
    props: { hero: true, children: 'Available now' },
    steps: [],
    expect: { nodes: [{ target: { role: 'heading', name: 'Available now' } }] },
  }, {
    name: 'keeps the closing word and punctuation',
    props: { children: 'Ready to use.' },
    steps: [],
    expect: { nodes: [{ target: { text: 'Ready to use.' } }] },
  }],
});

export default [plate, sentence];
