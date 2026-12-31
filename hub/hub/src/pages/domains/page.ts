// Manifest of the Domains page (PageManifest, src/kit/page.ts). Discovered by glob: nothing else registers it.
// Released (status 'ready'): served to everyone, in the sidebar, the palette and Jump to, with no ?preview=1. Buying and
// renewing open only when the API's limits say purchase_enabled; until then finding a name and its price, contacts and
// DNS work, and the checkout shows the price with Register off and says buying opens soon (parts/Checkout.tsx).
// Sensitive: a domain's page will carry its auth code and the purchase; the framed lock refuses the page.
import { definePage } from '@kit';
import { SCREENS } from './screens';
import strings from './strings.en.json';

export default definePage({
  id: 'domains',
  path: '/domains',
  title: 'title',
  art: 'chain',
  description: 'Domains: your domain names (status, renewal, owner email check), finding a name and its price, the prices of every ending, owner contacts, DNS records and pointing a domain at a computer. Buying is not open yet.',
  nav: { group: 'main', order: 37, icon: 'page-domains', label: 'nav' },
  layout: 'table',
  screens: SCREENS,
  subLayouts: { find: 'detail', domain: 'detail' },
  load: () => import('./view'),
  status: 'ready',
  sensitive: true,
  strings,
  commands: [
    { id: 'open', label: 'cmd.open', keywords: ['domain', 'dns', 'website address', 'web addresses', 'connect', 'own domain', 'status'] },
    { id: 'find', label: 'cmd.find', to: '/domains/new', keywords: ['new', 'buy domain', 'register', 'available', 'whois'] },
    { id: 'newAddress', label: 'adr.new', to: '/domains?add=1', icon: 'plus' },
    { id: 'prices', label: 'cmd.prices', to: '/domains/tlds', keywords: ['tld', 'price', 'ending'] },
    { id: 'contacts', label: 'cmd.contacts', to: '/domains/contacts', keywords: ['registrant', 'owner details'] },
  ],
});
