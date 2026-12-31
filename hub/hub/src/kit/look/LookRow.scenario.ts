// The looks opened by a menu's row: a web thing. A terminal has one palette, its account menu has no Look row, so nothing opens them.
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { LookPopover } from './LookRow';

const ONE_PALETTE = 'web only: a terminal has one palette and no row that opens the looks';

export default scenarios('LookPopover', loose(LookPopover), {
  ignored: { anchor: ONE_PALETTE, isOpen: ONE_PALETTE, onOpenChange: ONE_PALETTE, placement: ONE_PALETTE },
  unsupported: {},
  cases: [
    {
      name: 'closed, it offers no look',
      props: { isOpen: false },
      steps: [],
      expect: { nodes: [{ target: { role: 'radio' }, absent: true }] },
    },
  ],
});
