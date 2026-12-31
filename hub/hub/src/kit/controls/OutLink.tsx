import type { ReactNode } from 'react';
import { CopyButton } from '../data/Ids';
import { Row, Stack } from '../layouts/Stack';
import { useStrings } from '../strings';
import { LinkButton } from './Button';
import { shortAddress } from './OutLink.pure';
import strings from './OutLink.strings.en.json';
import s from './OutLink.module.css';

export interface OutLinkProps {
  /** The whole outside address, already checked by the caller. */
  url: string;
  /** Words for opening the page. */
  children: string;
  /** Use secondary when another action is primary. */
  variant?: 'primary' | 'secondary';
  /** Both controls take the same size. */
  size?: 'sm' | 'md';
  /** Actions after Copy link. */
  more?: ReactNode;
  /** For an address holding an id, say what it gives without repeating the address. */
  gives?: string;
  /** The page was opened, or its link was copied to open it elsewhere. */
  onTaken?: () => void;
}

/** Use for a button leading outside the Hub, so the person also gets the link itself: a real link (right click, middle
 *  click, long press), "Copy link" beside it and where it leads below. A button that calls openOutside gives none of it. */
export function OutLink({ url, children, variant = 'primary', size = 'md', more, gives, onTaken }: OutLinkProps) {
  const t = useStrings(strings);
  const address = shortAddress(url);
  return (
    <Stack gap={1}>
      <Row wrap>
        {/* Heard here for both, which are buttons of their own and stay them. A press by the keyboard makes no click on a kit button;
            Space presses a button, never a link. */}
        <span className={s.both} role="presentation" onClickCapture={onTaken}
          onKeyDownCapture={(e) => { if (e.key === 'Enter' || (e.key === ' ' && (e.target as Element).closest('button'))) onTaken?.(); }}>
          <LinkButton href={url} secret variant={variant} size={size} iconEnd="external" literal shrink wrap>{children}</LinkButton>
          <CopyButton getValue={() => url} exact label={t('copy')} withLabel size={size} />
        </span>
        {more}
      </Row>
      {address ? <span className={s.address} dir="ltr" translate="no">{address}</span>
        : gives && <span className={s.address}>{gives}</span>}
    </Stack>
  );
}
