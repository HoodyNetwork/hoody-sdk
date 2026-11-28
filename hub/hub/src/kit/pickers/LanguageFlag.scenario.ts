// Behaviour contract of the language flag and mark, run on the web and in the terminal (src/term/scenario).
// The web draws a small flag picture; the terminal draws none, and names the language by its short code alone.
import { scenarios } from '../scenario-types';
import { LanguageFlag, LanguageMark } from './LanguageFlag';

const flag = scenarios('LanguageFlag', LanguageFlag, {
  ignored: { mark: 'a terminal draws no flag picture; the short code beside it names the language' },
  cases: [{ name: 'a flag is decoration: no image in the tree', props: { mark: 'fr' }, steps: [], expect: { nodes: [{ target: { role: 'img' }, absent: true }] } }],
});

const mark = scenarios('LanguageMark', LanguageMark, {
  cases: [{ name: 'a mark is text, not a control', props: { tag: 'fr' }, steps: [], expect: { nodes: [{ target: { role: 'button' }, absent: true }] } }],
});

export default [flag, mark];
