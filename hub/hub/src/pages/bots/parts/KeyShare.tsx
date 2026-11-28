// What goes with a fresh key's secret: the Bot's address to copy (a kit CopyField), and two QR codes for a phone side by side (the person always
// has the choice with or without key): the address only, and the address with the key after
// # (the shape the Bot's page reads and drops from the address bar). The code with the key is drawn only while Show is
// on: it starts hidden and hides again by the kit's reveal rules (useRevealGuard: the tab hidden; in the terminal also the
// terminal losing focus, or no key pressed for a while). No address, no code: the key is copied instead.
// The block lives and dies with the secret, and tracks nothing about it itself: each mount site gives it a `key` from
// issueKey (a fresh id for every issued secret, never derived from the text), so a replacement key remounts it and the
// first press never carries over; and the site clears its secret-bearing state when the SecretField wipes (onWipe), which
// unmounts it. The address is not a secret. The warning over the codes is one kit Notice (warn; no address: a calm one).
// Under the codes, a block of its own: Save as HTML saves the chat page's own file with this key in it (launcher.ts), under
// one warn line that the file holds the key; offered only with an address, a key of the chat page's shape and a host that
// saves files (not a terminal). The file is made at the press from the secret on screen; nothing of it is kept here.
import { Button, CopyField, InlineActions, Notice, QrCode, QrSecret, SubSection, qrMatrix, standInMatrix, useRevealGuard, useStrings } from '@kit';
import { useMemo, useState } from 'react';
import { botOrigin } from '../logic';
import strings from '../strings.en.json';
import k from './KeyShare.module.css';
import s from './pane.module.css';
import { keyedLink } from './KeyShare.pure';
import { launcherSaveOrigin, saveLauncher } from './launcher';
export { issueKey, keyedLink } from './KeyShare.pure';

export function KeyShare({ secret, url }: { secret: string; url?: string }) {
  const t = useStrings(strings);
  const [shown, setShown] = useState(false);
  useRevealGuard(shown, () => setShown(false));
  const plain = useMemo(() => qrMatrix(url), [url]);
  const matrix = useMemo(() => (shown ? qrMatrix(keyedLink(url, secret) ?? undefined) : null), [shown, url, secret]);
  const standIn = useMemo(() => standInMatrix(), []);
  const tooLong = shown && !matrix;
  // Save as HTML: the chat page's origin, from the address the keyed link is built on (the address the Link tab shows),
  // when the file can be made with this key and saved here; else null and no action.
  const saveFrom = url ? launcherSaveOrigin(botOrigin(url), secret) : null;
  return (
    <div className={s.keyShare}>
      {/* plain: the address is copied here; the codes below are how a phone opens it. */}
      {url ? <CopyField label={t('keyShare.address')} value={url} plain copyName={t('keyShare.copyAddress')} /> : null}
      {/* One line either way, a kit Notice (it stays with the codes; no live role, so a fresh key is not announced as an
          alert): the warning over the codes, or with no address the note that there is no code. */}
      <Notice level={url ? 'warn' : 'calm'}>{url ? t('keyShare.qrWarn') : t('keyShare.qrNoUrl')}</Notice>
      {url ? (
        <>
          <div className={k.pair}>
            {plain ? (
              <figure className={k.code}>
                <figcaption className={k.caption}>{t('keyShare.qrPlain')}</figcaption>
                <div className={k.box}>
                  <QrCode matrix={plain} label={t('keyShare.qrPlainLabel')} className={s.keyShareQr} logo="bot" secret={false} />
                </div>
              </figure>
            ) : null}
            <figure className={k.code}>
              <figcaption className={k.caption}>{t('keyShare.qrKeyed')}</figcaption>
              {tooLong ? null : (
                <QrSecret>
                  {shown && matrix ? (
                    <QrCode matrix={matrix} label={t('keyShare.qrLabel')} className={s.keyShareQr} logo="bot" secret />
                  ) : (
                    <QrCode matrix={standIn} label={t('keyShare.qrHiddenLabel')} className={`${s.keyShareQr} ${s.keyShareQrHidden}`} logo="bot" secret />
                  )}
                </QrSecret>
              )}
              {/* Mounted empty before any Show: a live region must exist before its message to be announced. */}
              <p className={s.keyShareNote} role="status" /* reason: one-line hint in place of a code too long to draw; nothing to retry */>
                {tooLong ? t('keyShare.qrTooLong') : ''}
              </p>
            </figure>
          </div>
          <div>
            <Button size="sm" icon={shown ? 'eye-off' : 'eye'} onPress={() => setShown((v) => !v)}>
              {shown ? t('keyShare.qrHide') : t('keyShare.qrShow')}
            </Button>
          </div>
          {/* A block of its own under the codes: what the file is, the warning that it holds the key, then the action that
              answers it. */}
          {saveFrom ? (
            <SubSection title={t('keyShare.saveTitle')}>
              <Notice level="warn">{t('keyShare.saveWarn')}</Notice>
              <InlineActions actions={[{ id: 'key-save-html', label: t('keyShare.save'), name: t('keyShare.saveName'), icon: 'download', onPress: () => void saveLauncher(saveFrom, secret) }]} />
            </SubSection>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
