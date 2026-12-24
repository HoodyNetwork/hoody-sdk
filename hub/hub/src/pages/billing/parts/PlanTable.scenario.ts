// Buying a plan as one table: the terminal's only (nothing is paid there). The web draws its own parts and nothing here.
import { scenarios } from '../../../kit/scenario-types';
import { PlanTable } from './PlanTable';

const TERM = { platform: 'term', why: 'the web draws nothing here (PlanTable.tsx); its purchase is BuyPlan.tsx' } as const;
const places = { data: [], isPending: false, isFetching: false, isError: false, error: null, refetch: () => undefined };
/** A price answer of $10.00 with this much in the wallet. */
const priced = (wallet: number) => ({
  chargeCents: 1000,
  lines: [{ label: 'co.total', cents: 1000, strong: true }, { label: 'buy.wallet', cents: wallet }],
  balanceCents: wallet,
  notes: [],
  blocked: null,
  warnings: [],
});
const BASE = { plan: 'Pro', freeServer: null, places, price: null, months: 1, short: 0, onFunds: null, specs: [] };

export default [
  scenarios('PlanTable', PlanTable, {
    unsupported: {},
    cases: [
      {
        name: 'the plan, the free server that stays, the monthly price and the balance are said',
        props: { ...BASE, freeServer: 'falcon', price: priced(5000) },
        only: TERM,
        steps: [],
        expect: { nodes: [{ target: { text: /Pro, a separate server/ } }, { target: { text: /Your free server falcon stays as it is\./ } }, { target: { text: /\$10\.00 each month/ } }, { target: { text: /\$50\.00 now, \$40\.00 after/ } }] },
      },
      {
        name: 'a wallet that is short says by how much, and Add funds leads there',
        props: (s) => ({ ...BASE, price: priced(600), short: 400, onFunds: s.fn('onFunds') }),
        only: TERM,
        steps: [{ expect: { nodes: [{ target: { text: /\$6\.00 now, short by \$4\.00/ } }] } }, { press: { role: 'button', name: 'Add funds' } }],
        expect: { calls: { onFunds: 1 } },
      },
    ],
  }),
];
