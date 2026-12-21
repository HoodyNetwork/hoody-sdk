// The one-file Hub, offered beside the app install (Home's card, Account's "Hoody Hub app" section): a quiet "Download
// as one file" that opens a short kit Dialog. It says the Hub is open source, that it fits in one .html file because
// everything in Hoody is plain HTTP, and that the person may change it with their agent. Its actions: the download
// itself (a real link with `download` to core hubFileUrl(), this Hoody's own /auth/hoody-hub.html: same origin, so the
// browser saves it and the Hub stays as it is), then the GitHub repository the Hub's source ships in (Star on GitHub,
// the same plain link as Home's Welcome call: no reward, no count) and the Hub's own folder in it, both opened in a new
// tab as every outside link of the Hub is (kit LinkButton).
// Offered only where hubFileUrl() names an address: never on the one-file Hub itself, never in the terminal Hub (no
// page of its own, and it saves no file), never on a Hoody whose build has no file (the page says so).
import { Button, Dialog, LinkButton, Row, SettingRow, makeT } from '@kit';
import { HUB_FILE_NAME, hubFileUrl } from '@core';
import { useState } from 'react';
import strings from './Install.strings.en.json';

const t = makeT(strings);

/** The public repository the Hub's source ships in (the Hoody SDK's). */
export const HUB_REPO = 'https://github.com/HoodyNetwork/hoody-sdk';
/** The Hub's own folder in that repository. */
export const HUB_SOURCE = `${HUB_REPO}/tree/main/hub`;

/** Offer the one-file Hub: a quiet button on Home's card, a setting row in Account (inside the install row's
 *  SettingGroup). Nothing where there is no file. */
export function HubFileOffer({ placement }: { placement: 'home' | 'account' }) {
  const file = hubFileUrl();
  const [open, setOpen] = useState(false);
  if (!file) return null;
  const home = placement === 'home';
  const press = { icon: 'file-code', 'aria-haspopup': 'dialog', onPress: () => setOpen(true) } as const;
  // Quiet on Home's card (the install action keeps the card's weight); a plain secondary in Account's row.
  const trigger = home ? (
    <Button variant="ghost" {...press}>{t('file')}</Button>
  ) : (
    <Button variant="secondary" chip={false} {...press}>{t('file')}</Button>
  );
  const dialog = (
    <Dialog
      overlayId="install-hub-file"
      size="lg" // its three actions on one line
      isOpen={open}
      onOpenChange={setOpen}
      title={t('file.title')}
      cancelLabel={t('close')}
      // Three whole sentences, one idea each, one per line (the body shows a written line break).
      body={[t('file.open'), t('file.http'), t('file.agent')].join('\n')}
    >
      <Row wrap>
        <LinkButton variant="primary" chip={false} icon="download" href={file} download={HUB_FILE_NAME}>
          {t('file.download')}
        </LinkButton>
        <LinkButton variant="secondary" chip={false} icon="github" href={HUB_REPO}>
          {t('file.star')}
        </LinkButton>
        <LinkButton variant="ghost" iconEnd="external" href={HUB_SOURCE}>
          {t('file.source')}
        </LinkButton>
      </Row>
    </Dialog>
  );
  return (
    <>
      {home ? trigger : <SettingRow label={t('file.title')} help={t('file.help')} actions={trigger} />}
      {dialog}
    </>
  );
}
