// The wallet stands in the bar only while something is due: an unpaid server, or a renewal the balance does not cover.
import { Link } from 'react-aria-components';
import { PixelSign } from '@kit';
import { Tooltip } from '@kit/overlays/Popover';
import { useStrings } from '@kit/strings';
import { Money } from './money';
import strings from './strings.en.json';
import s from './bar.module.css';

export function WalletPart() {
  const t = useStrings(strings);
  return <Money>{({ due }) => due && <Tooltip content={due.text} placement="bottom">
    <Link className={s.tool} href={due.href} aria-label={`${t('wallet.due')}: ${due.text}`}>
      <span className={s.signBox}><PixelSign name="wallet" size={20} /><span className={s.amber} /></span><span className={s.dueWord}>{t('wallet.due')}</span>
    </Link>
  </Tooltip>}</Money>;
}
