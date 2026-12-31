// A few things that each need a look or lead somewhere, side by side: what it is, its name, a line of words and its one
// button. The whole box opens its thing. Up to three beside each other; below each other where there is no room.
import type { ReactNode } from 'react';
import { Link } from '../controls/Link';
import { PixelSign, type PixelSignName } from '../PixelSign';
import s from './ActBoxes.module.css';

export interface ActBox {
  id: string;
  /** What the name is about ("Runs next"), over it. */
  label?: string | undefined;
  /** The label says that something is wrong. */
  bad?: boolean | undefined;
  /** With a sign the button stands under the words, without one beside the name. */
  sign?: PixelSignName | undefined;
  name: ReactNode;
  line: ReactNode;
  /** Where the whole box leads. Its button leads there too and has the keyboard. */
  href?: string | undefined;
  /** What the whole box opens, where that is not an address. */
  onPress?: (() => void) | undefined;
  /** One small button. */
  action?: ReactNode;
}

export function ActBoxes({ items, label }: { items: readonly ActBox[]; label: string }) {
  return (
    <div className={s.room}>
      <ul className={s.boxes} aria-label={label} data-count={Math.min(items.length, 3)}>
        {items.map((x) => (
          <li key={x.id} className={s.box} data-opens={x.href || x.onPress ? '' : undefined} data-sign={x.sign ? '' : undefined}>
            {x.sign && <span className={s.sign}><PixelSign name={x.sign} size={22} /></span>}
            {x.label !== undefined && <span className={s.label} data-bad={x.bad ? '' : undefined}>{x.label}</span>}
            {x.href
              ? <Link variant="plain" href={x.href} excludeFromTabOrder={Boolean(x.action)} className={s.name!}><bdi>{x.name}</bdi></Link>
              : x.onPress
                ? <button type="button" className={s.name} onClick={x.onPress}><bdi>{x.name}</bdi></button>
                : <span className={s.name}><bdi>{x.name}</bdi></span>}
            <span className={s.line}>{x.line}</span>
            {x.action && <span className={s.act}>{x.action}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
