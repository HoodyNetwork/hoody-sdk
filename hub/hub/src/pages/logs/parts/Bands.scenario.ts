// Behaviour of the Logs list's state box for a private or blocked computer: it says so and offers no way out of the Hub;
// nothing opens.
import { interpolate } from '@kit';
import strings from '../strings.en.json';
import { scenarios } from '../../../kit/scenario-types';
import { StateBox } from './Bands';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

export default scenarios('StateBox', StateBox, {
  ignored: {},
  unsupported: {
    onRetry: 'the retry of a failed read: ErrorState\'s own contract (kit/states)',
    onHome: 'a stopped computer\'s "Computers" button: a plain callback, pinned by the logs page tests',
    onScripts: 'the script-pick button: a plain callback, pinned by the logs page tests',
    tooLong: 'wording only (the too-long notice)',
  },
  cases: [
    {
      name: 'an empty program list names its computer',
      props: (s) => ({ t, computer: 'atlas', err: { code: 'noPrograms' }, onRetry: s.fn('onRetry') }),
      covers: ['computer'],
      steps: [],
      expect: { nodes: [{ target: { text: interpolate(strings['st.noPrograms'], { computer: 'atlas' }) } }] },
    },
    {
      name: 'a private computer: no Agent app button, nothing opens',
      props: (s) => ({ t, err: { code: 'private' }, onRetry: s.fn('onRetry') }),
      covers: ['t', 'err'],
      steps: [],
      expect: { opened: 0, nodes: [{ target: { role: 'button', name: /Agent app/ }, absent: true }] },
    },
    {
      name: 'blocked: no Agent app button, nothing opens',
      props: (s) => ({ t, err: { code: 'blocked' }, onRetry: s.fn('onRetry') }),
      steps: [],
      expect: { opened: 0, nodes: [{ target: { role: 'button', name: /Agent app/ }, absent: true }] },
    },
  ],
});
