// One address of a program: its icon and name, the address on one line with every id masked (ids are never shown whole),
// Copy (the full address) and Open (only a program with a page to open). On the web Copy and Open are two columns of the
// whole list, so a row without Open keeps its Copy under the others.
import { CopyButton, SignText, IconButton, Row, useStrings, openOutside, type IconName } from '@kit';
import { hostEnv } from '@core';
import strings from '../strings.en.json';
import { addressParts, maskAddress } from '../logic';
import s from './guide.module.css';

interface Props {
  program: string;
  url: string;
  /** Long ids inside the address, masked on screen and kept in what is copied. */
  ids: readonly string[];
  icon?: IconName;
  /** Offers Open: false for a program used from code only (no page to open). */
  open?: boolean;
}

/** Single row in the Guide's "Every link" address list. */
export function AddressRow({ program, url, ids, icon, open = true }: Props) {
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
  // Where the line is short of room the ids give way (on a phone to their start), so the program's own part stays
  // readable. The stylesheet shows the ids or their start, never both.
  const { ids: whole, idsShort, rest } = addressParts(masked);
  return (
    <li className={s.address}>
      <div className={s.addressText}>
        <span className={s.addressName}>
          <SignText sign={icon ? { icon } : undefined}>{program}</SignText>
        </span>
        <bdi className={s.addressValue} dir="ltr" translate="no">
          <span className={s.addressIds}>{whole}</span>
          <span className={s.addressCut}>{idsShort}</span>
          <span className={s.addressRest}>{rest}</span>
        </bdi>
      </div>
      <Row gap={0}>
        <CopyButton text={url} label={t('links.copy', { program })} />
      </Row>
      {open && (
        <Row gap={0}>
          <IconButton icon="external" size="sm" label={t('links.open', { program })} onPress={() => openOutside(url)} />
        </Row>
      )}
    </li>
  );
}
