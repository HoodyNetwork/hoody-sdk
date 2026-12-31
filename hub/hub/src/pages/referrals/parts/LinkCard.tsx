// The public signup address is the API's, including its original query string.
// Keep all ways to distribute it behind the same earning and active-code checks.
// When not earning, every code (main and custom) stands in one list without links.
import {
  Button, CopyButton, Disclosure, ExtLink, InfoTip, LinkButton, Popover, QrButton, QrCode, QrPanel,
  RowNote, Stack, StatusLine, qrMatrix, useIsPhone, useStrings, useWindow, useWipeOn, webAddress,
} from '@kit';
import qrStrings from '@kit/qr/strings.en.json';
import { useMemo, useState, type ReactNode } from 'react';
import { MEDIA_KIT_URL } from '../links';
import { RULES_URL, type Me } from '../logic';
import { CodeList } from './CodeList';
import s from './look.module.css';
import { Message } from './Message';
import { Area } from '@kit/look';
import type { T } from './types';

/** The device share sheet for the link, where the browser has one. A sheet that does not open (no server request was
 *  made) is said beside the button, in the card. */
function NativeShare({ t, url, onFailed }: { t: T; url: string; onFailed: (failed: boolean) => void }) {
  const data = { url };
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || (navigator.canShare && !navigator.canShare(data))) return null;
  const share = async () => {
    onFailed(false);
    try {
      await navigator.share(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      onFailed(true);
    }
  };
  return <Button icon="share" chip={false} onPress={() => void share()}>{t('share.native')}</Button>;
}

/** The address comes from the active code. The URL only selects the QR window. */
function LinkQr({ url, name }: { url: string; name: string }) {
  const t = useStrings(qrStrings);
  const [open, setOpen] = useWindow('qr');
  const [large, setLarge] = useState(false);
  const phone = useIsPhone();
  const matrix = useMemo(() => qrMatrix(url), [url]);
  const change = (next: boolean) => {
    setLarge(false);
    setOpen(next);
  };
  useWipeOn(() => change(false), url, open);
  if (!matrix) return <QrButton url={url} name={name} secret={false} />;
  return (
    <Popover
      trigger={<Button icon="qr">{t('qr.button')}</Button>}
      label={t('qr.title', { name })}
      width={large ? 'form' : 'md'}
      phone="sheet"
      flush
      isOpen={open}
      onOpenChange={change}
    >
      {phone ? (
        // The sheet already supplies its own title and close control.
        <Stack>
          <QrCode matrix={matrix} label={t('qr.codeLabel')} secret={false} />
          <ExtLink url={url} icon={false} />
          <div className={s.qrActs}>
            <CopyButton variant="primary" text={url} label={t('qr.copy')} />
            <LinkButton href={url} icon="external" isDisabled={!webAddress(url)}>{t('qr.open')}</LinkButton>
          </div>
        </Stack>
      ) : (
        <QrPanel
          url={url}
          name={name}
          secret={false}
          revealed
          onRevealedChange={() => undefined}
          variant={large ? 'large' : 'popover'}
          onToggleLarge={() => setLarge((value) => !value)}
          onClose={() => change(false)}
        />
      )}
    </Popover>
  );
}

function MainLink({ t, code, link }: { t: T; code: string; link: string }) {
  const [shareFailed, setShareFailed] = useState(false);
  return (
    <div>
      <p className={s.codeLine}>
        <InfoTip subject={t('link.main')} text={t('link.mainNote')}>{t('link.main')}</InfoTip>
        <code dir="ltr" translate="no">{code}</code>
      </p>
      <div className={s.address}>
        <div className={s.url} translate="no"><ExtLink url={link} icon={false} /></div>
        <LinkQr url={link} name={t('link.title')} />
        <NativeShare t={t} url={link} onFailed={setShareFailed} />
      </div>
      <StatusLine>{shareFailed ? t('share.failed') : null}</StatusLine>
    </div>
  );
}

interface LinkProps {
  t: T;
  me: Me;
  copy: boolean;
  noCustom: boolean;
  release?: (code: string, close?: () => void) => ReactNode;
  form?: ReactNode;
}

/** `noCustom`, `release` and `form` are the terminal's: the web gives the own codes an area of their own (CodesCard). */
export function LinkCard({ t, me, copy }: LinkProps) {
  const mains = me.codes.filter((c) => c.kind !== 'vanity');
  if (!copy) {
    return (
      <Area id="referral-link" sign="web" title={t('link.codes')} action={<ExtLink url={RULES_URL}>{t('rules')}</ExtLink>}>
        <p className={s.say}>{t('link.notEarning')}</p>
        {me.codes.length ? <CodeList t={t} codes={me.codes} copy={false} /> : <RowNote>{t('code.none')}</RowNote>}
      </Area>
    );
  }
  const main = mains.find((c) => c.state === 'active' && c.link !== null);
  const otherMains = mains.filter((c) => c !== main);
  // Share material (the media kit) shows only with something to share: the account copies links and a code has one.
  const media = me.codes.some((c) => c.link && c.state !== 'blocked');
  return (
    <Area
      id="referral-link"
      sign="web"
      title={t('link.title')}
      action={<ExtLink url={RULES_URL}>{t('rules')}</ExtLink>}
    >
      {!me.codes.length && <RowNote>{t('code.none')}</RowNote>}
      {main?.link && <MainLink t={t} code={main.code} link={main.link} />}
      {otherMains.length > 0 && <CodeList t={t} codes={otherMains} copy={copy} />}
      {main?.link && <Message t={t} link={main.link} />}
      <div className={s.folds}>
        <Disclosure title={t('share.how')}>
          <Stack gap={2}>
            <RowNote>{t('share.first')}</RowNote>
            <RowNote>{t('share.browser')}</RowNote>
            <RowNote>{t('share.exceptions')} <ExtLink url={RULES_URL}>{t('rules')}</ExtLink></RowNote>
          </Stack>
        </Disclosure>
        {media && <ExtLink url={MEDIA_KIT_URL}>{t('media.link')}</ExtLink>}
      </div>
    </Area>
  );
}
