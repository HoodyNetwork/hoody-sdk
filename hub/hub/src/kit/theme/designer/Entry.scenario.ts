// Behaviour contract of the designer's Settings → Theme entry, run on the web and in the terminal (src/term/scenario).
// The terminal Hub has no AI theme designer (Entry.term.tsx draws nothing), and every shipped web build has the flag
// __HUB_DESIGNER__ off, so on both the entry draws nothing: no row, no button.
import { scenarios } from '../../scenario-types';
import { ThemeDesignerEntry } from './Entry';

const entry = scenarios('ThemeDesignerEntry', ThemeDesignerEntry, {
  ignored: { wiring: 'the terminal Hub has no AI theme designer: the entry draws nothing, so its wiring is never read' },
  cases: [
    { name: 'the entry draws nothing: no button, no group', props: { wiring: null }, steps: [],
      expect: { nodes: [{ target: { role: 'button' }, absent: true }, { target: { role: 'group' }, absent: true }] } },
  ],
});

export default [entry];
