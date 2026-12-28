// "Loading…" of a panel whose code is on its way: with nothing to wait for, neither the web nor the terminal draws anything.
import { scenarios } from './scenario-types';
import { PanelWaits } from './lazyPanel.waits';

const panelWaits = scenarios('PanelWaits', PanelWaits, {
  ignored: { waiting: 'the terminal has all its code from the start, so it never waits for a panel' },
  unsupported: {},
  cases: [{
    name: 'with nothing to wait for, nothing is said',
    props: { waiting: false },
    steps: [],
    expect: { nodes: [{ target: { text: /Loading/ }, absent: true }] },
  }],
});

export default [panelWaits];
