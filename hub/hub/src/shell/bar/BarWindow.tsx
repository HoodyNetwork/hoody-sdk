// The one window every part of the bar opens: stepped corners, a head with sign, title, count and one quiet action.
import type { ReactElement, ReactNode, RefObject } from 'react';
import { Link } from 'react-aria-components';
import { PixelSign, type PixelSignName } from '@kit';
import { Icon } from '@kit/icons';
import { Popover } from '@kit/overlays/Popover';
import s from './bar.module.css';

export interface BarWindowProps {
  /** Null: it has no button here and only an address opens it (Connect on a phone); it then stands under `anchor`. */
  trigger: ReactElement | null;
  anchor?: RefObject<Element | null> | undefined;
  label: string;
  sign: PixelSignName;
  count?: string;
  more?: { href: string; label: string };
  /** A head of its own in place of the grey line; it says the label and leads to `more` itself. */
  head?: (close: () => void) => ReactNode;
  /** 'code': as wide as a line to copy needs, with room for a wider font than ours. */
  wide?: boolean | 'code';
  end?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: (close: () => void) => ReactNode;
}

export function BarWindow({ trigger, anchor, label, sign, count, more, head, wide, end, isOpen, onOpenChange, children }: BarWindowProps) {
  return (
    <Popover trigger={trigger} {...(anchor ? { anchor } : {})} label={label} placement={end ? 'bottom end' : 'bottom start'} flush phone="sheet"
      className={wide ? `${s.window} ${wide === 'code' ? s.forCode : s.wide}` : s.window} isOpen={isOpen} onOpenChange={onOpenChange}>
      {(close) => <>
        {head ? head(close) : <div className={s.windowHead}>
          <PixelSign name={sign} size={20} />
          <strong>{label}</strong>
          {count && <span className={s.windowCount}>{count}</span>}
          {more && <Link href={more.href} onPress={close} className={s.windowMore}>{more.label}<Icon name="chevron-right" size="sm" /></Link>}
        </div>}
        {children(close)}
      </>}
    </Popover>
  );
}
