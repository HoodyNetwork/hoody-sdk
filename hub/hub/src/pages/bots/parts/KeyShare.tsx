// What goes with a fresh key's secret: the Bot's address to copy (a kit CopyField), two QR codes for a phone side by side
// (address only, and address with the key after #), and Save as HTML when the host can save files. The keyed QR stays
// blurred behind a stand-in matrix until Show is pressed and hides again via useRevealGuard. The component tracks no secret
// state across mounts: callers pass a fresh `key` from issueKey() and wipe secret state via SecretField's onWipe.
import { Button, CopyField, Disclosure, InlineActions, QrCode, QrSecret, RowNote, Stack, SubSection, qrMatrix, standInMatrix, useRevealGuard, useStrings } from '@kit';
import { useMemo, useState } from 'react';
import { botOrigin } from '../logic';
import strings from '../strings.en.json';
import k from './KeyShare.module.css';
import s from './pane.module.css';
import { keyedLink } from './KeyShare.pure';
import { FACTS_IN_CELL } from './RowFacts';
import { launcherSaveOrigin, saveLauncher } from './launcher';
import { ModelCards } from './link/AsModel';
import modelWords from './link/asModel.strings.en.json';
export { issueKey, keyedLink } from './KeyShare.pure';

/** Address copy field, plain and keyed QR codes, and optional HTML chat launcher for a newly issued key secret. */
export function KeyShare({ secret, url }: { secret: string; url?: string }) {
  const t = useStrings(strings);
  const m = useStrings(modelWords);
  const [shown, setShown] = useState(false);
  useRevealGuard(shown, () => setShown(false));
  const plain = useMemo(() => qrMatrix(url), [url]);
  const matrix = useMemo(() => (shown ? qrMatrix(keyedLink(url, secret) ?? undefined) : null), [shown, url, secret]);
  const standIn = useMemo(() => standInMatrix(), []);
  const tooLong = shown && !matrix;
  const saveFrom = url ? launcherSaveOrigin(botOrigin(url), secret) : null;
  return (
    <Stack gap={4}>
      {url ? <CopyField label={t('keyShare.address')} value={url} plain copyName={t('keyShare.copyAddress')} /> : null}
      {/* The web: a terminal lists both addresses on the tab itself. The model's name is the name in the link. */}
      {FACTS_IN_CELL && url && botOrigin(url) ? <Disclosure title={m('name')} description={m('lead')} level={4}><ModelCards url={url} model={new URL(url).hostname.split('.')[0]!} /></Disclosure> : null}
      {url ? (
        <>
          <div className={k.pair}>
            {plain ? (
              <figure className={k.code}>
                <figcaption className={k.caption}>{t('keyShare.qrPlain')}</figcaption>
                <div className={k.box}>
                  <QrCode matrix={plain} label={t('keyShare.qrPlainLabel')} size="lg" logo="bot" secret={false} />
                </div>
              </figure>
            ) : null}
            <figure className={k.code}>
              <figcaption className={k.caption}>{t('keyShare.qrKeyed')}</figcaption>
              {tooLong ? null : (
                <QrSecret badge={false} size="lg" note={t('keyShare.qrWarn')}>
                  {shown && matrix ? (
                    <QrCode matrix={matrix} label={t('keyShare.qrLabel')} size="lg" logo="bot" secret />
                  ) : (
                    <QrCode matrix={standIn} label={t('keyShare.qrHiddenLabel')} size="lg" concealed logo="bot" secret />
                  )}
                </QrSecret>
              )}
              <Button size="sm" icon={shown ? 'eye-off' : 'eye'} onPress={() => setShown((v) => !v)}>
                {shown ? t('keyShare.qrHide') : t('keyShare.qrShow')}
              </Button>
              {/* Mounted empty before any Show: a live region must exist before its message to be announced. */}
              <p className={s.keyShareNote} role="status" /* reason: one-line hint in place of a code too long to draw; nothing to retry */>
                {tooLong ? t('keyShare.qrTooLong') : ''}
              </p>
            </figure>
          </div>
          {saveFrom ? (
            <SubSection title={t('keyShare.saveTitle')} description={t('keyShare.saveWarn')}>
              <InlineActions actions={[{ id: 'key-save-html', label: t('keyShare.save'), name: t('keyShare.saveName'), icon: 'download', onPress: () => void saveLauncher(saveFrom, secret) }]} />
            </SubSection>
          ) : null}
        </>
      ) : (
        <RowNote>{t('keyShare.qrNoUrl')}</RowNote>
      )}
    </Stack>
  );
}
