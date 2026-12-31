// Manifest of the Billing page (views: Plans, Bare metal, Wallet & usage; Bare metal is the Market,
// /market redirects here) and the home of the shared Checkout drawer (buy, pay, upgrade, rent, reserve). Sensitive: the
// framed lock refuses it, and it gets the security tier.
import { definePage } from '@kit';
import strings from './strings.en.json';

// The area list beside the page (shell/AreaFrame.tsx) names its places with these words, and only keys written in this
// file are there at boot (scripts/page-boot-strings.ts): 'view.wallet' 'view.plans' 'view.servers' 'view.documents'.

export default definePage({
  id: 'billing',
  path: '/billing',
  title: 'title',
  description:
    'Billing: the plans; bare-metal servers to rent or pre-order, with their specs, terms and your reservations; your wallet and top-ups, paid-server subscriptions (pay, upgrade, auto-renew), AI usage and limits; your billing details and documents (invoices, receipts and credit notes, their PDFs, an invoice for a past purchase, a replacement after details change); and checkout for every purchase. A charge whose outcome is unknown is never resent blindly.',
  nav: { group: 'account', order: 10, icon: 'hoody-marketplace', label: 'nav' },
  layout: 'detail',
  // One screen: the views (Plans, Bare metal, Wallet & usage, Documents) are ?view= on the page path, never a sub-path.
  screens: [{ id: 'billing', path: '' }],
  load: () => import('./view'),
  // The Free badge, in the top bar on every page (the shell mounts it before the account menu).
  topBar: { id: 'free', load: () => import('./parts/FreeBadgeSlot') },
  widgets: [{ id: 'billing', title: 'widget.title', size: 's', order: 35, load: () => import('./widget') }],
  status: 'ready',
  sensitive: true,
  strings,
  commands: [
    {
      id: 'open',
      label: 'cmd.open',
      keywords: ['wallet', 'balance', 'subscription', 'plans', 'charged', 'charge', 'cost', 'paid', 'dollars'],
    },
    {
      id: 'funds',
      label: 'cmd.funds',
      to: '/billing?sheet=funds',
      icon: 'plus',
      keywords: ['top up', 'wallet', 'pay', 'card', 'credit card', 'payment method', 'crypto'],
    },
    // The plans have no command here: the menu's own entry "Servers" is the one that is found.
    {
      id: 'movements',
      label: 'cmd.movements',
      to: '/billing?view=wallet&show=movements',
      keywords: ['transactions', 'statement', 'history', 'payments', 'spent', 'refund'],
    },
    {
      id: 'usage',
      label: 'cmd.usage',
      to: '/billing?view=wallet&show=usage#usage',
      keywords: ['ai', 'limits', 'allowance'],
    },
    {
      id: 'codes',
      label: 'cmd.codes',
      to: '/billing?view=wallet&show=codes',
      keywords: ['discount', 'coupon', 'promo', 'voucher', 'sale'],
    },
    {
      id: 'documents',
      label: 'cmd.documents',
      to: '/billing?view=documents',
      keywords: ['invoice', 'receipt', 'billing details', 'tax', 'pdf', 'status', 'type'],
    },
  ],
});
