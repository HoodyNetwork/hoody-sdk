// MenuSign: the sign before an entry of an action menu, 16 px. A page goes on naming a kit icon ('trash', 'files'): what an entry does
// is drawn as the action, what it opens has the sign the thing has in the left menu.
import { Icon, type IconName } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { actionInside } from '../pro/HandSign';
import type { ActIcon } from './menuActs';
import s from './Menu.module.css';

/** The thing it opens: the same sign as in the left menu. */
const THINGS: Partial<Record<IconName, PixelSignName>> = {
  computer: 'computer', display: 'screen', board: 'board', terminal: 'terminal', files: 'folder', browser: 'browser', globe: 'web', agent: 'chat', message: 'chat', ai: 'ai', 'hoody-ai': 'ai', bot: 'bot', apps: 'apps', programs: 'program', logs: 'logs', menu: 'list',
  command: 'terminal', slash: 'terminal', 'hoody-api': 'terminal',
  mail: 'mail', inbox: 'mail', server: 'server', wallet: 'wallet', clock: 'clock', hourglass: 'clock', schedules: 'schedule', shield: 'shield', notes: 'book', 'page-feed': 'feed', ip: 'web', 'page-domains': 'web', 'page-home': 'home', 'page-files': 'folder', 'page-mail': 'mail', 'page-support': 'headset', star: 'star', place: 'map', 'panel-right': 'window', help: 'headset',
  lock: 'lock', key: 'key', history: 'clock', calendar: 'schedule', search: 'lens', home: 'home', host: 'server', book: 'book', guide: 'guide', 'hoody-notes': 'book', 'kit-notes': 'book', account: 'account', logout: 'door', realm: 'office', devices: 'laptop',
};

/** Keep a row in the menu, or be quiet about something: no kit icon has these names. */
export function LineMark({ name }: { name: 'pin' | 'mute' }) {
  const act = actionInside(name);
  return <svg className={s.sign} viewBox={act?.viewBox} width="16" height="16" aria-hidden="true" focusable="false">{act?.body}</svg>;
}

export function MenuSign({ icon }: { icon: ActIcon }) {
  if (icon === 'pin' || icon === 'mute') return <LineMark name={icon} />;
  const thing = THINGS[icon];
  return thing ? <PixelSign name={thing} size={16} /> : <Icon name={icon} />;
}
