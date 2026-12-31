// What a tip that explains something is made of: the sign and the name of the thing, then the words. One form for the reason of a
// button that is off, a menu entry with facts and InfoTip (which draws the same head over its own words and links). How it looks is
// tipStyle.css alone. A tip that only names something has none of this: it is one short line.
import { createContext, type ReactNode, useContext } from 'react';
import { PixelSign, type PixelSignName } from '../PixelSign';
import './tipStyle.css';

/** The sign of the line a tip stands in, for every tip inside it: the line draws it, so the tip has it too. */
export const TipSign = createContext<PixelSignName | undefined>(undefined);

/** The name of the thing with its sign, on one line. */
export function TipName({ sign, title, id }: { sign?: PixelSignName | undefined; title: ReactNode; id?: string }) {
  const around = useContext(TipSign);
  const name = sign ?? around;
  return (
    <span data-tp-name="" id={id}>
      {name && <span data-tp-sign="" aria-hidden="true"><PixelSign name={name} size={18} /></span>}
      <span data-tp-title="">{title}</span>
    </span>
  );
}

/** Name and words of a tip. The tooltip around it carries `data-tp-card`: it is a card then, not one short line. */
export function TipParts({ sign, title, children }: { sign?: PixelSignName | undefined; title?: ReactNode; children: ReactNode }) {
  return (
    <span data-tp-parts={title ? '' : 'bare'}>
      {title ? <TipName sign={sign} title={title} /> : null}
      {/* Read aloud the two are two words, not one. */ ' '}
      <span data-tp-words="">{children}</span>
    </span>
  );
}
