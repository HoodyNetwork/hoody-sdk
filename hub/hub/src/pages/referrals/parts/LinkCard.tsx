// The public signup address is the API's, including its original query string.
// Keep all ways to distribute it behind the same earning and active-code checks.
// When not earning, every code (main and custom) lives in one "Your codes" card.
import {
  AnatomySection, Button, CopyButton, Disclosure, ExtLink, QrButton,
  Row, RowNote, SettingRow, Stack, StatusPill, WidgetStat,
} from '@kit';
import { useState, type ReactNode } from 'react';
import { MEDIA_KIT_URL } from '../links';
import { CODE_RULES_URL, RULES_URL, type Code, type Me } from '../logic';
import s from './parts.module.css';
import { CodeList } from './CodeList';
import type { T } from './types';

function MainCodeRow({ t, c, copy }: { t: T; c: Code; copy: boolean }) {
  const blocked = c.state === 'blocked';
  return (
    <SettingRow
      label={c.code}
      info={t('tip.code.main')}
    >
      {blocked ? (
        <Row wrap>
          <StatusPill plain dot tone="warn">{t('code.blocked')}</StatusPill>
          <RowNote>{t('code.blockedNote')}</RowNote>
        </Row>
      ) : (
        <Row wrap justify="between">
          {copy && c.link && <ExtLink url={c.link} icon={false} />}
          {copy && c.link && <CopyButton text={c.link} label={t('link.copyCode', { code: c.code })} />}
        </Row>
      )}
    </SettingRow>
  );
}

/** The most custom codes an account keeps active at once (the "of 3" of the counter, strings codes.active). */
const MAX_ACTIVE_CODES = 3;

/** The device share sheet for the link, where the browser has one. A sheet that does not open (no server request was
 *  made) is said beside the button, in the card, with Copy link next to it: `onFailed`. */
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

function MainLink({ t, code, link }: { t: T; code: string; link: string }) {
  const [shareFailed, setShareFailed] = useState(false);
  return (
    <Row gap={4} justify="between" wrap>
      <div className={s.mainCode} translate="no">
        <Stack gap={2}>
          <WidgetStat value={code} caption={t('link.main')} tip={t('link.mainNote')} />
          <ExtLink url={link} icon={false} />
        </Stack>
      </div>
      <Row wrap>
        <CopyButton variant="primary" text={link} label={t('link.copyMain')} />
        <NativeShare t={t} url={link} onFailed={setShareFailed} />
        <QrButton url={link} name={t('link.title')} secret={false} />
        <span role="status" /* the share sheet's one-line hint, announced beside Copy link; no server outcome to show */>{shareFailed ? <RowNote>{t('share.failed')}</RowNote> : null}</span>
      </Row>
    </Row>
  );
}

function Attribution({ t }: { t: T }) {
  return (
    <Disclosure title={t('share.how')}>
      <Stack gap={2}>
        <RowNote>{t('share.first')}</RowNote>
        <RowNote>{t('share.browser')}</RowNote>
        <RowNote>{t('share.exceptions')} <ExtLink url={RULES_URL}>{t('rules')}</ExtLink></RowNote>
      </Stack>
    </Disclosure>
  );
}

interface LinkProps {
  t: T;
  me: Me;
  copy: boolean;
  noCustom: boolean;
  release?: (code: string, close?: () => void) => ReactNode;
  form?: ReactNode;
  part?: 'main' | 'custom';
}

export function LinkCard({ t, me, copy, noCustom, release, form, part }: LinkProps) {
  const mains = me.codes.filter((c) => c.kind !== 'vanity');
  const customs = me.codes.filter((c) => c.kind === 'vanity');
  const active = customs.filter((c) => c.state === 'active').length;
  const now = active === 0 ? t('codes.noneActive') : t('codes.active', { count: active });
  // The API gives remaining capacity, not a history of retired codes.
  const atActiveLimit = active >= MAX_ACTIVE_CODES;
  const cantCreate = !copy || noCustom || atActiveLimit;
  const unavailableLine = atActiveLimit ? t('codes.unavailableFull', { active: now }) : t('codes.unavailable');
  const counter = !copy ? undefined
    : noCustom || atActiveLimit ? unavailableLine
    : me.vanityLeft !== null && me.vanityLeft > 0 ? t('codes.counter', { active: now, count: me.vanityLeft }) : now;
  const featured = copy ? mains.findIndex((c) => c.state === 'active' && c.link !== null) : -1;
  // Share material (the media kit) shows only with something to share: the account copies links and a code has one.
  const media = copy && me.codes.some((c) => c.link && c.state !== 'blocked');
  return (
    <>
      {part !== 'custom' && (
        <AnatomySection
          id="referral-link"
          title={copy ? t('link.title') : t('link.codes')}
          description={!copy ? t('link.notEarning') : undefined}
          headingStyle="feature"
          state={{ kind: 'ready' }}
        >
          {!me.codes.length && <RowNote>{t('code.none')}</RowNote>}
          {!copy ? (
            me.codes.length > 0 && <CodeList t={t} codes={me.codes} copy={false} />
          ) : (
            mains.length > 0 && (
              <div id="referral-main">
                {mains.map((c, i) => i === featured && c.link ? (
                  <MainLink key={c.code} t={t} code={c.code} link={c.link} />
                ) : (
                  <MainCodeRow key={c.code} t={t} c={c} copy={copy} />
                ))}
              </div>
            )
          )}
          {media && (
            <div id="referral-media">
              <Row wrap>
                <ExtLink url={MEDIA_KIT_URL}>{t('media.link')}</ExtLink>
                <RowNote>{t('share.media')}</RowNote>
              </Row>
            </div>
          )}
          {copy && <Attribution t={t} />}
        </AnatomySection>
      )}
      {part !== 'main' && copy && (customs.length > 0 || form || noCustom) && (
        <AnatomySection id="referral-custom" title={t('link.custom')} description={counter} headingStyle="feature" state={{ kind: 'ready' }}>
          {customs.length > 0 && <CodeList t={t} codes={customs} copy={copy} release={release} />}
          {!cantCreate && form && <div className={s.entry}>{form}</div>}
          <Row gap={4} wrap>
            <Disclosure title={t('tip.codeShape.subject')}>
              <Stack gap={2}>
                <RowNote>{t('tip.codeShape')}</RowNote>
                <RowNote>{t('codes.rule.limits')} {t('codes.rule.retired')}</RowNote>
                <RowNote>{t('codes.rule.refused')}</RowNote>
              </Stack>
            </Disclosure>
            <ExtLink url={CODE_RULES_URL}>{t('codes.limits')}</ExtLink>
          </Row>
        </AnatomySection>
      )}
    </>
  );
}
