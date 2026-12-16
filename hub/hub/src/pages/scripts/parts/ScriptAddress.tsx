// A script's address, said once: what it is for, then the whole web address (the computer's Exec program, `-exec-1`, then the path)
// with Copy and an InfoTip explaining the exec-1 segment. The address acts like a password for the computer, so it is shown
// the way Programs shows theirs (the middle of every id hidden, `exec-1` readable) and Copy takes it whole. Opening a script's
// address runs it, so Open is offered only where the caller asks (`open`: New script's "It's live", for a script made a moment ago).
import { AddressText, CopyButton, InfoTip, Link, RowNote, useStrings } from '@kit';
import strings from '../strings.en.json';
import s from './parts.module.css';
import { fullAddress, opensAsIs } from './ScriptAddress.pure';

export { fullAddress, opensAsIs } from './ScriptAddress.pure';

export function ScriptAddress({ origin, path, label, explain = true, open = false }: { origin: string; path: string; label: string; explain?: boolean; /** Offer Open (a new tab): only for an address that answers now. */ open?: boolean }) {
  const t = useStrings(strings);
  const url = fullAddress(origin, path);
  return (
    <div className={s.fullAddress}>
      {explain ? <RowNote>{t('address.what')}</RowNote> : null}
      <span className={s.addressLine}>
        <AddressText url={url} />
        <CopyButton text={url} label={t('address.copyWhat', { what: label })} />
        {origin ? <InfoTip text={t('address.where')} subject={label} /> : null}
        {open && opensAsIs(origin, path) ? <span className={s.addressOpen}><Link href={url} variant="nav">{t('address.open')}</Link></span> : null}
      </span>
    </div>
  );
}
