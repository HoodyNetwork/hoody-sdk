// Behaviour contract of a shared plan's offer (web and terminal): a group named after the plan, its name as a heading, its
// price, what it is for, its warning, and the action it was given, or why there is none.
import { makeT } from '../../../kit/strings';
import { scenarios } from '../../../kit/scenario-types';
import { planCard } from '../logic';
import strings from '../strings.en.json';
import type { RawPlan } from '../types';
import { PlanOffer } from './PlanOffer';

const t = makeT(strings);
const plan = planCard({
  id: 'plan-plus', family_id: 'fam-plus', price_cents_per_month: 1000, hold_days: 7, ai_tier: 'plus', sort_order: 1, max_proxy_aliases: 50, max_bot_urls: 25,
  resources: { cpu_cores: 3, ram_gb: 6, disk_limit_gb: 75, network_limit_mbps: 50, max_computers: 12, snapshots_per_computer: 25, ai_multiplier: 2 },
  text: { title: 'Plus', type_label: 'Shared server' },
} as unknown as RawPlan);
const base = { t, plan, purpose: 'Host a site.', owned: null, layers: 1, price: { amount: '$10', per: '/ month' } };

export default scenarios('PlanOffer', PlanOffer, {
  ignored: { layers: 'look only: how many layers the web\'s drawing of the machine has, and the terminal draws no machine' },
  unsupported: {},
  cases: [
    {
      name: 'its name, how many the account has, its price, what it is for and its warning',
      props: { ...base, owned: '1 on this plan', warning: 'Your balance is too low.', action: 'Choose Plus' },
      steps: [],
      expect: {
        nodes: [
          { target: { role: 'group', name: plan.title } },
          { target: { role: 'heading', name: plan.title } },
          { target: { text: /1 on this plan/ } },
          { target: { text: '$10' } },
          { target: { text: 'Host a site.' } },
          { target: { text: 'Your balance is too low.' } },
          { target: { text: 'Choose Plus' } },
        ],
      },
    },
    {
      name: 'without an action it says why there is none',
      props: { ...base, actionNote: 'You are on this plan.' },
      steps: [],
      expect: { nodes: [{ target: { text: 'You are on this plan.' } }] },
    },
  ],
});
