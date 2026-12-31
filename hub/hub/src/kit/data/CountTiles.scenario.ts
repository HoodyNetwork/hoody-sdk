// Behaviour contract of CountTiles (web and terminal): each count is a press named by the count and its words, described by what
// it does, and says whether the list shows it now. One that is off says why and calls nothing.
import { scenarios } from '../scenario-types';
import { CountTiles, type CountTile } from './CountTiles';

const tile = (id: string, more: Partial<CountTile>, onPress: () => void): CountTile => ({ id, label: id, count: 2, does: `Show ${id}`, icon: 'bell', isOn: false, onPress, ...more });

export default scenarios('CountTiles', CountTiles, {
  cases: [
    {
      name: 'a press calls its own count, and the one shown now says so',
      props: (s) => ({ label: 'Summary', items: [
        tile('Bots', { count: 23, note: 'on 2 computers', isOn: true }, s.fn('all')),
        tile('Need you', { does: 'Show the Bots that need you' }, s.fn('needs')),
      ] }),
      steps: [{ click: { role: 'button', name: /^2 Need you/ } }],
      expect: {
        calls: { needs: 1, all: 0 },
        nodes: [
          { target: { role: 'button', name: /^23 Bots/ }, states: { pressed: true } },
          { target: { role: 'button', name: /^2 Need you/ }, states: { pressed: false }, description: /Show the Bots that need you/ },
          { target: { text: 'on 2 computers' } },
        ],
      },
    },
    {
      name: 'a count that is off says why and calls nothing',
      props: (s) => ({ label: 'Summary', items: [tile('Need you', { isDisabled: true, disabledReason: 'All of them are paused' }, s.fn('needs'))] }),
      steps: [{ click: { role: 'button', name: /^2 Need you/ }, force: true }],
      expect: { calls: { needs: 0 }, nodes: [{ target: { role: 'button', name: /^2 Need you/ }, states: { disabled: true }, description: /All of them are paused/ }] },
    },
  ],
});
