// menuActs: which sign an entry of an action menu gets when its page names none. One action has one sign on every page: the table
// is read by the entry's id ('delete', 'open-logs', 'copyAt'), first what it does, then the thing it opens. An id it does not
// know needs an `icon` at the page.
import type { IconName } from '../icons';

/** What an entry does. `pin` and `mute` have drawings of their own, no kit icon. */
export type ActIcon = IconName | 'pin' | 'mute';
const DOES: Readonly<Record<string, ActIcon>> = {
  delete: 'trash', remove: 'trash', erase: 'trash', discard: 'trash', forget: 'trash', trash: 'trash', drop: 'trash', purge: 'trash', clear: 'trash',
  stop: 'stop', kill: 'stop', force: 'stop', pause: 'pause', off: 'pause', disable: 'pause',
  start: 'play', resume: 'play', on: 'play', run: 'play', enable: 'play', continue: 'play', test: 'play', go: 'play',
  copy: 'copy', duplicate: 'copy', rename: 'pen', edit: 'pen', change: 'pen', write: 'pen', set: 'pen', replace: 'pen',
  new: 'plus', add: 'plus', create: 'plus', make: 'plus', empty: 'plus', insert: 'plus', extend: 'plus',
  pin: 'pin', unpin: 'pin', hide: 'eye-off', show: 'eye', preview: 'eye', look: 'eye', review: 'eye', unread: 'mail', mark: 'check',
  refresh: 'reload', reload: 'reload', retry: 'reload', again: 'reload', check: 'reload', reread: 'reload', restart: 'reload', reset: 'reload',
  restore: 'reload', undo: 'reload', renew: 'reload', flush: 'reload', tidy: 'sparkle',
  download: 'download', dl: 'download', export: 'download', save: 'download', pull: 'download', upload: 'upload', import: 'upload', push: 'upload', upgrade: 'arrow-up',
  share: 'share', send: 'send', deliver: 'send', close: 'x', cancel: 'x', dismiss: 'x', no: 'x', eject: 'x', unmount: 'x', reject: 'x', deny: 'x', block: 'x',
  approve: 'check', accept: 'check', allow: 'check', yes: 'check', done: 'check', use: 'check', keep: 'check', select: 'check', pick: 'check',
  held: 'eye', explain: 'sparkle', ask: 'sparkle', answer: 'reply', reply: 'reply', back: 'arrow-left',
  merge: 'arrow-right', switch: 'arrow-right', checkout: 'arrow-right', move: 'arrow-right', transfer: 'arrow-right', point: 'arrow-right',
  logout: 'logout', mute: 'mute', spam: 'warn', report: 'flag', archive: 'file-archive', shot: 'camera', screenshot: 'camera', pay: 'wallet', visit: 'external',
  view: 'eye', revoke: 'x', fix: 'arrow-right', // a fix leads to the place where the missing thing is set
};
/** What an entry opens: the sign the thing has in the left menu. */
const OPENS: Readonly<Record<string, ActIcon>> = {
  settings: 'settings', manage: 'settings', options: 'sliders', rights: 'shield', access: 'shield', rules: 'shield', level: 'shield', only: 'lock',
  model: 'ai', models: 'ai', allowance: 'ai', details: 'info', about: 'info', how: 'info', raw: 'file-code', toggle: 'file-code', source: 'file-code', original: 'file', file: 'file',
  files: 'files', folder: 'files', place: 'files', browse: 'files', subfolders: 'files', disc: 'files',
  chat: 'message', chats: 'message', message: 'message', agent: 'message', bot: 'bot', bots: 'bot', groups: 'account', people: 'account', accounts: 'account', account: 'account', mine: 'account',
  computer: 'computer', computers: 'computer', vms: 'computer', servers: 'server', server: 'server', screen: 'display', desktop: 'display', terminal: 'terminal',
  program: 'programs', programs: 'programs', apps: 'apps', logs: 'logs', log: 'logs', list: 'logs', all: 'logs', tunnels: 'link', tunnel: 'link', alias: 'link', link: 'link', address: 'link',
  dns: 'globe', domain: 'globe', web: 'globe', global: 'globe', browser: 'browser', plans: 'wallet', billing: 'wallet', orders: 'wallet', price: 'wallet', wallet: 'wallet',
  notes: 'notes', mail: 'mail', inbox: 'inbox', home: 'home', welcome: 'home', schedule: 'clock', history: 'history', around: 'clock', key: 'key', keys: 'key', ssh: 'key', board: 'board', realm: 'realm', realms: 'realm',
  projects: 'files', reservations: 'server', subscriptions: 'server', funds: 'wallet', notices: 'bell', sessions: 'account', security: 'shield', support: 'page-support',
  owner: 'account', who: 'account', domains: 'globe', addresses: 'globe', github: 'github', changing: 'hourglass', none: 'info', unavailable: 'info',
};

/** The words of an id: 'open-logs', 'removeAlias', 'run_resume' and 'share:stop' are read alike. */
const wordsOf = (id: string): string[] => id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const from = (table: Readonly<Record<string, ActIcon>>, word: string): ActIcon | undefined => (Object.prototype.hasOwnProperty.call(table, word) ? table[word] : undefined);

/** The sign for an entry's id, or undefined when the table does not know it. */
export function actIcon(id: string): ActIcon | undefined {
  const words = wordsOf(id);
  // 'clear-no': the last word answers a question, whatever was asked.
  if (words.length > 1 && words[words.length - 1] === 'no') return 'x';
  for (const word of words) {
    const found = from(DOES, word);
    if (found) return found;
  }
  for (const word of [...words].reverse()) {
    const found = from(OPENS, word);
    if (found) return found;
  }
  return words.includes('open') ? 'arrow-right' : undefined;
}
