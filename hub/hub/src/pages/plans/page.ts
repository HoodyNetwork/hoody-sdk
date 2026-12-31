// Manifest of the page Plans: what one can get, and where a person without a server lands. It is drawn by Billing's folder
// (pages/billing/plansPage.tsx), with the same windows for paying, so it is as sensitive as Billing: the framed lock refuses it.
// The menu has an entry of its own for it (shell/AreasStrip.tsx PlansTile), so no nav row.
import { definePage } from '@kit';
import strings from './strings.en.json';

export default definePage({
  id: 'plans',
  path: '/plans',
  title: 'title',
  description:
    'Plans: Free, Plus, Pro and whole bare-metal machines, what each can do and what it costs by billing term, every machine for rent, and the purchase of one. A line says how many servers the account has and what needs attention.',
  layout: 'detail',
  screens: [{ id: 'plans', path: '' }],
  load: () => import('./view'),
  status: 'ready',
  sensitive: true,
  strings,
  commands: [
    { id: 'open', label: 'title', keywords: ['plan', 'plus', 'pro', 'free', 'bare metal', 'server', 'upgrade', 'price', 'pricing', 'buy', 'rent', 'subscription'] },
  ],
});
