// Manifest of the Email page: mailboxes on Hoody's offered domains, a subdomain and custom domains; the mail list and
// reader; compose, reply and forward; addresses and throwaways; webhooks, sender rules, forwarding and usage.
// Account-wide: mailbox data follows the shown realm, account routes go to the base host. Sensitive (sign-up codes,
// reset links and hook secrets show here): the framed lock refuses it.
import { definePage } from '@kit';
import { SCREENS } from './screens';
import strings from './strings.en.json';

// The frame names this page's places from the manifest's strings, and the boot table keeps only the keys written here.
export const PLACE_WORDS = ['rail.all', 'tab.addresses', 'tab.domains', 'tab.forwarding', 'tab.hooks', 'tab.senders', 'tab.usage'] as const;

export default definePage({
  id: 'mail',
  path: '/mail',
  title: 'title',
  art: 'plane',
  description: 'Email: mailboxes, addresses and throwaways on Hoody domains, a subdomain and custom domains; read, send, reply and forward; webhooks, sender rules, forwarding and usage.',
  nav: { group: 'main', order: 35, icon: 'page-mail', label: 'nav' },
  navCount: { load: () => import('./navCount'), label: 'navCount.label', tip: 'navCount.tip', unread: true },
  searchHide: { load: () => import('./searchHide') },
  layout: 'list-detail',
  screens: SCREENS,
  subLayouts: { addresses: 'table', mailbox: 'settings', domains: 'table', domain: 'detail', forwarding: 'table', hooks: 'table', hook: 'detail', senders: 'table', usage: 'dashboard' },
  load: () => import('./view'),
  status: 'ready',
  sensitive: true,
  strings,
  widgets: [{ id: 'mail', title: 'widget.title', size: 's', order: 45, load: () => import('./widget') }],
  commands: [
    { id: 'open', label: 'cmd.open', keywords: ['email', 'inbox', 'mailbox'] },
    { id: 'compose', label: 'cmd.compose', to: '/mail?new=1', keywords: ['compose', 'write', 'send', 'new email'] },
    { id: 'newMailbox', label: 'cmd.newMailbox', to: '/mail/addresses?new=mailbox', keywords: ['email', 'new address', 'create mailbox'] },
    { id: 'addresses', label: 'cmd.addresses', to: '/mail/addresses', keywords: ['email', 'mailboxes', 'aliases', 'settings', 'signature', 'auto-reply'] },
    { id: 'throwaway', label: 'cmd.throwaway', to: '/mail/addresses?new=throwaway', keywords: ['email', 'disposable', 'temporary', 'burner'] },
    { id: 'domains', label: 'cmd.domains', to: '/mail/domains', keywords: ['custom domain', 'dns', 'mx'] },
    { id: 'forwarding', label: 'cmd.forwarding', to: '/mail/forwarding', keywords: ['forward', 'redirect'] },
    { id: 'usage', label: 'cmd.usage', to: '/mail/usage', keywords: ['limits', 'storage', 'quota'] },
    { id: 'senders', label: 'cmd.senders', to: '/mail/senders', keywords: ['block', 'allow', 'opt-out', 'unsubscribe'] },
    { id: 'hooks', label: 'cmd.hooks', to: '/mail/hooks', keywords: ['webhook', 'automation'] },
  ],
  guide: [
    { id: 'plus', title: 'guide.plus.title', body: 'guide.plus.body' },
    { id: 'throwaway', title: 'guide.throwaway.title', body: 'guide.throwaway.body' },
    { id: 'pictures', title: 'guide.pictures.title', body: 'guide.pictures.body' },
    { id: 'reuse', title: 'guide.reuse.title', body: 'guide.reuse.body' },
    { id: 'forwarding', title: 'guide.forwarding.title', body: 'guide.forwarding.body' },
    { id: 'sharing', title: 'guide.sharing.title', body: 'guide.sharing.body' },
  ],
});
