// The picture on a large choice card. A card finds one by its icon; a page names another with `picture`.
import { PixelSign, type PixelSignName } from '../PixelSign';
import type { IconName } from '../icons';
import type { Option } from './more.pure';
import s from './CardPicture.module.css';

type Picture = PixelSignName | readonly [PixelSignName, PixelSignName];

/** Only icons whose drawing says the same thing. */
const BY_ICON: Partial<Record<IconName, Picture>> = {
  computer: 'computer', terminal: 'terminal', display: 'screen', browser: 'web', key: 'key', lock: 'lock', bot: 'bot', agent: 'ai', mail: 'mail', folder: 'folder', server: 'server', globe: 'web', clock: 'clock', wallet: 'wallet', chat: 'chat', link: 'plug',
} as Partial<Record<IconName, Picture>>;

/** A picture for every card, or null: a row where only some cards have one looks unfinished. */
export function cardPictures(options: readonly Option[]): Picture[] | null {
  const all = options.map((o) => o.picture ?? (o.icon && BY_ICON[o.icon]));
  return all.length > 0 && all.length <= 4 && all.every((p): p is Picture => p !== undefined) ? all : null;
}

export function CardPicture({ of }: { of: Picture }) {
  const [back, front] = typeof of === 'string' ? [undefined, of] : of;
  return (
    <span className={s.picture} data-two={back ? '' : undefined} aria-hidden="true">
      {back && <PixelSign name={back} size={32} />}
      <PixelSign name={front} size={back ? 32 : 48} />
    </span>
  );
}
