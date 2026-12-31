// The names of the Hub's signs in every look: one thing, one drawing, in every place.
import type { IconName } from '../../icons';

/** Every name a page may ask a sign by (kit/PixelSign). */
export const SIGN_NAMES = [
  'account', 'ai', 'api', 'apps', 'archive', 'bell', 'board', 'bolt', 'book', 'bot', 'branch', 'browser', 'changes', 'chart', 'chat', 'clock', 'code', 'coin',
  'computer', 'connect', 'details', 'disk', 'door', 'drive', 'feed', 'file', 'folder', 'forward', 'gift', 'guide', 'headset', 'home', 'homefolder',
  'hoody', 'hook', 'hub', 'idcard', 'instructions', 'key', 'knowledge', 'laptop', 'lens', 'list', 'lock', 'logs', 'loop', 'mail', 'map', 'memory', 'needs',
  'notes', 'office', 'paycard', 'plans', 'plug', 'port', 'preview', 'program', 'projects', 'proxy', 'pulse', 'receipt', 'referrals', 'run', 'schedule', 'screen', 'scripts', 'sent',
  'server', 'settings', 'share', 'shield', 'shield-off', 'sign', 'signal', 'skills', 'snapshot', 'spam', 'steps', 'terminal', 'todo', 'transfer',
  'trash', 'tunnel', 'vm', 'wallet', 'web', 'window',
] as const;
export type SignName = (typeof SIGN_NAMES)[number];

/** Which drawing of the hand (hand/big.ts) stands for a sign's name; a name that is missing here has a drawing of its own name. One thing, one sign: a browser is a window, the globe is a web address. */
export const SIGN_FOR: Partial<Record<string, string>> = {
  account: 'account', apps: 'apps', board: 'board', bot: 'bot', window: 'browsers', browser: 'browsers', changes: 'changes', computer: 'computer', screen: 'desktop', details: 'details',
  mail: 'email', folder: 'files', home: 'home', logs: 'logs', book: 'notes', notes: 'notes', bell: 'notifications', preview: 'preview', program: 'programs', schedule: 'schedules',
  scripts: 'scripts', settings: 'settings', skills: 'skills', terminal: 'terminal', todo: 'todos', lock: 'vault', vm: 'vms', wallet: 'wallet', web: 'web', steps: 'workflows',
  ai: 'ai', chat: 'chat', clock: 'clock', connect: 'connect', plug: 'connect', feed: 'feed', bolt: 'bolt', code: 'code', guide: 'guide', key: 'key', projects: 'projects', server: 'server', shield: 'shield', sign: 'sign', signal: 'signal',
  pulse: 'activity', laptop: 'desktop', map: 'map', memory: 'remember', office: 'realms', lens: 'search', door: 'signout', disk: 'storage', drive: 'storage', headset: 'support', tunnel: 'tunnel', api: 'connect',
  list: 'document', file: 'document', instructions: 'document', share: 'shared', hub: 'tools', loop: 'loop', homefolder: 'homefolder',
};
/** The drawing a sign's name stands for. */
export const handOf = (name: string): string => (Object.hasOwn(SIGN_FOR, name) ? SIGN_FOR[name] : undefined) ?? name;

/** The same for the kit's icons that name a thing. Actions and makers' marks keep their own. */
export const ICON_FOR: Partial<Record<IconName, string>> = {
  // `apps` is left out: that icon is the plain grid of four, also for "Cards" and for a page without a sign of its own.
  account: 'account', board: 'board', bot: 'bot', browser: 'browsers', computer: 'computer', display: 'desktop', mail: 'email', 'page-mail': 'email', files: 'files', 'kit-files': 'files', 'page-files': 'files',
  home: 'home', 'page-home': 'home', logs: 'logs', notes: 'notes', 'kit-notes': 'notes', 'hoody-notes': 'notes', bell: 'notifications', programs: 'programs', schedules: 'schedules', scripts: 'scripts', settings: 'settings',
  skill: 'skills', terminal: 'terminal', lock: 'vault', 'page-vault': 'vault', wallet: 'wallet', globe: 'web', 'page-domains': 'web', workflow: 'workflows',
  ai: 'ai', sparkle: 'ai', message: 'chat', clock: 'clock', bolt: 'bolt', 'page-feed': 'feed', 'kit-code': 'code', guide: 'guide', key: 'key', server: 'server', shield: 'shield',
  // Hoody's older page marks and icons that stand for a thing of the Hub. A program's own mark (`kit-*`) stays, and so does the
  // mark of the model Hoody Free (`free-model`).
  'hoody-ai': 'ai', agent: 'agent', 'hoody-ai-agent': 'agent', 'hoody-account': 'account', 'hoody-api': 'connect', 'hoody-balance': 'wallet', 'hoody-marketplace': 'wallet', 'hoody-bots': 'bot',
  'hoody-canvas': 'board', 'hoody-code': 'scripts', 'hoody-cron': 'schedules', 'hoody-docs': 'guide', 'hoody-kit': 'vms', 'hoody-logs': 'logs', 'hoody-network': 'tunnel',
  'hoody-notifications': 'notifications', 'hoody-private-key': 'key', 'hoody-services': 'programs', 'hoody-virtual-server': 'computer', 'page-referrals': 'referrals', 'page-support': 'support',
  'hoody-overview': 'apps', book: 'notes', calendar: 'schedules', database: 'storage', devices: 'desktop', market: 'apps', place: 'map', realm: 'realms',
};
