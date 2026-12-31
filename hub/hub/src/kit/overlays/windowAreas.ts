import { pageIdOf } from '../firstPage';
import type { PixelSignName } from '../PixelSign';

type Sky = 'blue' | 'teal' | 'purple' | 'orange' | 'green' | 'coral';

// First route segment or explicit scene name. The sign stays when the landscape recedes.
export const windowAreas = {
  general: ['hub', 'blue', 'screen'],
  home: ['bot', 'blue', 'bot'],
  ai: ['chat', 'purple', 'ai'],
  bots: ['bot', 'blue', 'bot'],
  feed: ['feed', 'orange', 'feed'],
  schedules: ['clock', 'orange', 'schedule'],
  files: ['folder', 'teal', 'folder'],
  notes: ['book', 'green', 'book'],
  mail: ['mail', 'blue', 'mail'],
  domains: ['web', 'teal', 'web'],
  vault: ['lock', 'purple', 'lock'],
  computers: ['computer', 'blue', 'computer'],
  programs: ['window', 'teal', 'program'],
  apps: ['window', 'teal', 'apps'],
  board: ['board', 'blue', 'board'],
  browsers: ['web', 'teal', 'window'],
  scripts: ['terminal', 'green', 'scripts'],
  logs: ['list', 'green', 'logs'],
  tunnels: ['tunnel', 'teal', 'tunnel'],
  vms: ['vm', 'blue', 'vm'],
  billing: ['wallet', 'orange', 'wallet'],
  support: ['headset', 'blue', 'headset'],
  account: ['account', 'purple', 'account'],
  keys: ['key', 'orange', 'key'],
  api: ['plug', 'green', 'plug'],
  notifications: ['signal', 'orange', 'bell'],
  referrals: ['referrals', 'green', 'referrals'],
  guide: ['book', 'blue', 'guide'],
  market: ['office', 'orange', 'server'],
  realms: ['projects', 'purple', 'office'],
  onboarding: ['home', 'blue', 'computer'],
  dashboards: ['hub', 'blue', 'pulse'],
  demo: ['hub', 'blue', 'screen'],
  computer: ['computer', 'blue', 'computer'],
  key: ['key', 'orange', 'key'],
  terminal: ['terminal', 'green', 'terminal'],
  chat: ['chat', 'purple', 'chat'],
  web: ['web', 'teal', 'web'],
  folder: ['folder', 'teal', 'folder'],
  shield: ['shield', 'purple', 'shield'],
  clock: ['clock', 'orange', 'clock'],
  server: ['server', 'blue', 'server'],
  bot: ['bot', 'blue', 'bot'],
  delete: ['shield', 'coral', 'screen'],
} as const satisfies Record<string, readonly [PixelSignName, Sky, PixelSignName]>;

export type WindowSceneName = keyof typeof windowAreas;

export function windowArea(path: string): WindowSceneName {
  const area = pageIdOf(path);
  return area && Object.hasOwn(windowAreas, area) ? area as WindowSceneName : 'general';
}
