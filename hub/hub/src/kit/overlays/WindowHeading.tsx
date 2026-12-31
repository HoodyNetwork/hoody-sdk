import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import type { WindowSceneName } from './windowAreas';
import WindowScene from './WindowScene';
import s from './WindowHeading.module.css';

export type { WindowSceneName } from './windowAreas';

export interface WindowHeadingProps {
  /** Decorative illustration. The title and explanation carry all its meaning. */
  scene?: WindowSceneName;
  /** A figure of the page's own on the ground line, instead of the machines and the sign: 64 px high (32 x 32 squares of
   *  2 px), its feet on its last row. The planet stays; a low head shows none. */
  figure?: ReactNode;
  /** A short assurance or cost beside the action. */
  safe?: ReactNode;
  /** The sign before `safe`, where the lock says the wrong thing: `wallet` for a cost, `warn` for what cannot be undone. */
  safeSign?: PixelSignName | 'warn';
  /** The page's sign beside the action. */
  sign?: PixelSignName;
  /** One sentence describing the window, before its state or body. */
  why?: ReactNode;
}

export function WindowTitle({ sign, title, mark }: Pick<WindowHeadingProps, 'sign'> & { title: string; mark?: ReactNode }) {
  if (!sign && !mark) return <>{title}</>;
  return (
    <span className={s.line}>
      {sign && <PixelSign name={sign} size={16} />}
      {mark && <span className={s.mark} data-window-mark="">{mark}</span>}
      <span className={s.words}>{title}</span>
    </span>
  );
}

export function WindowDescription({ why, children }: Pick<WindowHeadingProps, 'why'> & { children?: ReactNode }) {
  return <>{why}{why && children ? <br /> : null}{children}</>;
}

/** A longer title than this takes more than two lines beside a phone's picture: there the picture gives way (windowSky.css). */
const LONG_TITLE = 28;
/** A longer title than this does not fit in one line beside the whole planet of a wide window: the planet gives way at its left. */
const MIDDLE_TITLE = 16;
/** A longer line than this does not fit in one row beside it. */
const LONG_LINE = 32;
const long = (line: ReactNode): boolean => Array.isArray(line) ? line.some(long) : typeof line === 'string' && line.length > LONG_LINE;

export function Scene({ name, title, line, figure }: { name: WindowSceneName; title: string; /** The words under the title. */ line?: ReactNode; figure?: ReactNode }) {
  return (
    <span className={s.scene} aria-hidden="true" data-window-art={title.length > LONG_TITLE || long(line) ? 'wide' : ''} data-window-title={title.length > LONG_TITLE ? 'long' : title.length > MIDDLE_TITLE ? 'middle' : undefined}>
      <WindowScene name={name} figure={figure} />
    </span>
  );
}

export function SafetyNote({ sign = 'lock', children }: { sign?: WindowHeadingProps['safeSign']; children?: ReactNode }) {
  return children ? <div className={s.safe} data-window-safe="">{sign === 'warn' ? <Icon name="warn" /> : <PixelSign name={sign} size={16} />}<span>{children}</span></div> : null;
}
