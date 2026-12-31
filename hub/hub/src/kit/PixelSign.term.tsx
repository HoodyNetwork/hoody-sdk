import type * as Web from './PixelSign';
import { Text } from '../term/prim';
import { ICON_GLYPHS } from './icons.glyphs';
import { Icon, type IconName } from './icons';

export type { PixelSignName } from './PixelSign';

// An unlabelled decorative icon has no terminal glyph. Keep its place with a single cell.
const icons: Record<Web.PixelSignName, IconName> = {
  account: 'account', ai: 'ai', board: 'board', bolt: 'bolt', book: 'book', bot: 'bot', chat: 'message',
  clock: 'clock', computer: 'computer', connect: 'link', disk: 'database', door: 'logout', drive: 'files',
  folder: 'files', headset: 'page-support', home: 'home', hoody: 'hoody', hub: 'logo', key: 'key',
  laptop: 'computer', lens: 'search', list: 'notes', lock: 'lock', mail: 'mail',
  map: 'place', office: 'realm', plug: 'extension', projects: 'apps', pulse: 'gauge',
  screen: 'display', server: 'server', shield: 'shield', 'shield-off': 'warn', sign: 'guide', signal: 'hoody-network',
  star: 'github', telegram: 'telegram', terminal: 'terminal', tunnel: 'kit-tunnel',
  wallet: 'wallet', paycard: 'wallet', coin: 'wallet', plans: 'server', web: 'globe', window: 'browser', 'x-k': 'x-com',
  archive: 'files', instructions: 'notes', memory: 'database', program: 'apps', sent: 'send', skills: 'book', spam: 'warn', steps: 'workflow', trash: 'trash',
  api: 'extension', apps: 'apps', bell: 'bell', branch: 'workflow', browser: 'browser', chart: 'gauge', feed: 'bolt', file: 'notes', forward: 'forward', gift: 'gift',
  guide: 'guide', hook: 'bolt', idcard: 'realm', knowledge: 'book', logs: 'notes', loop: 'gauge', needs: 'bolt', notes: 'notes', port: 'port', proxy: 'hoody-network',
  receipt: 'notes', referrals: 'guide', run: 'bolt', schedule: 'clock', scripts: 'scripts', settings: 'settings', share: 'share', snapshot: 'camera', todo: 'notes', transfer: 'hoody-network', vm: 'computer',
  changes: 'notes', code: 'file-code', details: 'notes', homefolder: 'home', preview: 'browser',
};

/** A name without an icon keeps its cell too: a sign never stops a page. */
export const PixelSign: typeof Web.PixelSign = ({ name }) => {
  const icon = Object.hasOwn(icons, name) ? icons[name] : undefined;
  return icon && ICON_GLYPHS[icon]?.kind === 'glyph' ? <Icon name={icon} /> : <Text shrink={0} colour="muted">▪</Text>;
};

/** Only the small pictures in the look choice draw it, and a terminal has none. */
export const SignOfLook: typeof Web.SignOfLook = () => null;
