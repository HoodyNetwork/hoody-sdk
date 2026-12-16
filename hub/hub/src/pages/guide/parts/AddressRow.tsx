// One address of a program: program name, the address with every id masked (ids are never shown whole), Copy (the
// full address) and Open (only a program with a page to open). On the web the actions sit in a fixed two-slot column,
// so a row without Open keeps its Copy aligned.
import { CopyButton, IconButton, Row, useStrings, openOutside } from '@kit';
import { hostEnv } from '@core';
import strings from '../strings.en.json';
import { maskAddress } from '../logic';
import s from './guide.module.css';

interface Props {
  program: string;
  url: string;
  /** Long ids inside the address, masked on screen and kept in what is copied. */
  ids: readonly string[];
  /** Offers Open: false for a program used from code only (no page to open). */
  open?: boolean;
}

/** Single row in the Guide's "Every link" address list. */
export function AddressRow({ program, url, ids, open = true }: Props) {
  const t = useStrings(strings);
  const masked = maskAddress(url, ids);
  const web = hostEnv().browserPage === true;
  if (!web) {
    return (
      <Row gap={2} align="center" wrap>
        <span>{program}</span>
        <span translate="no">{masked}</span>
        <CopyButton text={url} label={t('links.copy', { program })} />
        {open ? <IconButton icon="external" size="sm" label={t('links.open', { program })} onPress={() => openOutside(url)} /> : null}
      </Row>
    );
  }
  return (
    <li className={s.address}>
      <span className={s.addressName}>{program}</span>
      <span className={s.addressValue} translate="no">
        {masked}
      </span>
      <span className={s.addressActions}>
        <CopyButton text={url} label={t('links.copy', { program })} />
        {open ? <IconButton icon="external" size="sm" label={t('links.open', { program })} onPress={() => openOutside(url)} /> : <span className={s.addressSpacer} aria-hidden="true" />}
      </span>
    </li>
  );
}
