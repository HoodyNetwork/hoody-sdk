// Your links: the main code is the wallet's ticket: MAIN above the large code, its link as fine print, and the
// page's one primary button, Copy link, in the stub behind the tear line; behind it one outline ticket per custom-code
// slot, filled for each active code. Custom codes follow as rows ([code + kind] [link] [action]: each with its Copy inside
// the box and Retire… in the action column), then New code as the next blank ticket. The counter reads in plain words
// from the code list and vanity_codes_left; custom codes are "Your own codes" with "{n} of 3 active"; the rule line gives
// the 3 and 10 limits, that a retired code still counts, and what is refused. The page never says "release". Share
// material (the media kit link, a quiet group under a mono-capitals title) closes the card, only while there is a link
// to share. The card says what a code is in one line under its title; who becomes a referral (the long rule paragraph)
// is its note: on the web it runs on after that line in the head band; in the terminal it follows the codes, so the
// main link and Copy link come first (above them, at 80x24 the paragraph would fill the first screen and leave the
// link on its last row). The link is the API's own, shown byte for byte; a blocked code has
// no link and no Copy. While the account does not earn (Earning paused, Removed) the codes are listed alone: no ticket,
// box, Copy, Retire or form.
import { AnatomySection, CopyButton, CopyField, CutFrame, ExtLink, RowNote, StatusPill, SubSection, Tag } from '@kit';
import type { ReactNode } from 'react';
import { MEDIA_KIT_URL } from '../links';
import { CODE_RULES_URL, type Code, type Me } from '../logic';
import s from './parts.module.css';
import type { T } from './types';

function CodeRow({ t, c, copy, main, action }: { t: T; c: Code; copy: boolean; main: boolean; action?: ReactNode }) {
  const blocked = c.state === 'blocked';
  return (
    <li className={s.row}>
      <span className={s.code}>
        <code className={s.codeText} translate="no">
          {c.code}
        </code>
        <Tag tip={t(main ? 'tip.code.main' : 'tip.code.custom')}>{t(main ? 'code.main' : 'code.custom')}</Tag>
        {blocked && <StatusPill tone="warn">{t('code.blocked')}</StatusPill>}
      </span>
      {blocked ? (
        <span className={s.link}>
          <RowNote>{t('code.blockedNote')}</RowNote>
        </span>
      ) : (
        copy && c.link && (
          <span className={s.link}>
            <CopyField value={c.link} copyName={t('link.copyCode', { code: c.code })} />
          </span>
        )
      )}
      {action && <span className={s.actions}>{action}</span>}
    </li>
  );
}

/** The most custom codes an account keeps active at once (the "of 3" of the counter, strings codes.active). */
const MAX_ACTIVE_CODES = 3;

/** The main code as the wallet's ticket: MAIN above the code, the link as fine print, Copy link in the stub behind the
 *  tear line. Behind it one ticket per custom-code slot, filled for each active code, nearest first. */
function MainTicket({ t, c, link, slots, active }: { t: T; c: Code; link: string; slots: number; active: number }) {
  return (
    <li className={s.mainTicketRow}>
      <CutFrame cut={22} ticket={{ kind: 'wallet', owned: true, stack: { slots, active } }} footer={<CopyButton variant="primary" text={link} label={t('link.copyMain')} />}>
        <Tag tip={t('tip.code.main')}>{t('code.main')}</Tag>
        <code translate="no">{c.code}</code>
        <CopyField appearance="ticket" value={link} copyName={t('link.copyCode', { code: c.code })} noCopy />
      </CutFrame>
    </li>
  );
}

export function LinkCard({ t, me, copy, noCustom, release, form }: { t: T; me: Me; copy: boolean; noCustom: boolean; release?: (code: string) => ReactNode; form?: ReactNode }) {
  const mains = me.codes.filter((c) => c.kind !== 'vanity');
  const customs = me.codes.filter((c) => c.kind === 'vanity');
  const active = customs.filter((c) => c.state === 'active').length;
  const now = active === 0 ? t('codes.noneActive') : t('codes.active', { count: active });
  // The Custom codes line: none left → the unavailable words, after "3 of 3 active" when all 3 are active (the active cap;
  // the listing can't show the lifetime count, so no "retire one" promise); else how many are active and how many more.
  const none = active >= MAX_ACTIVE_CODES ? t('codes.unavailableFull', { active: now }) : t('codes.unavailable');
  const counter = !copy ? undefined : noCustom ? none : me.vanityLeft !== null && me.vanityLeft > 0 ? t('codes.counter', { active: now, count: me.vanityLeft }) : now;
  // The wallet: one ticket behind the main code per custom-code slot (the counter's "of 3"), the active ones
  // filled, read from the code list itself, never from the counter's words. Only the first main code with a link to
  // copy is the wallet; any other main row keeps its own inline Copy.
  const slots = MAX_ACTIVE_CODES;
  const stackActive = Math.min(active, slots);
  const featured = copy ? mains.findIndex((c) => c.state === 'active' && c.link !== null) : -1;
  // Share material (the media kit) shows only with something to share: the account copies links and a code has one.
  const media = copy && me.codes.some((c) => c.link && c.state !== 'blocked');
  return (
    <AnatomySection
      id="referral-link"
      title={copy ? t('link.title') : t('link.codes')}
      description={copy ? t('link.share') : undefined}
      note={copy ? t('link.intro') : undefined}
      notePlacement="header"
      headingStyle="feature"
      state={{ kind: 'ready' }}
    >
      <div className={s.links}>
        {me.codes.length === 0 && <p className={`${s.p} ${s.muted}`}>{t('code.none')}</p>}
        {mains.length > 0 && (
          <SubSection id="referral-main" title={t('link.main')} description={copy ? t('link.mainNote') : undefined} headingStyle="eyebrow" state={{ kind: 'ready' }}>
            <ul className={s.codes} aria-label={t('link.main')} data-w5-slots={featured >= 0 ? slots : undefined} data-w5-active={featured >= 0 ? stackActive : undefined}>
              {mains.map((c, i) => {
                const link = c.link;
                return i === featured && link !== null ? (
                  <MainTicket key={c.code} t={t} c={c} link={link} slots={slots} active={stackActive} />
                ) : (
                  <CodeRow key={c.code} t={t} c={c} copy={copy} main />
                );
              })}
            </ul>
          </SubSection>
        )}
        {(customs.length > 0 || form || noCustom) && (
          <SubSection id="referral-custom" title={t('link.custom')} description={counter} headingStyle="eyebrow" descriptionStyle="tag" state={{ kind: 'ready' }}>
            {customs.length > 0 && (
              <ul className={s.codes} aria-label={t('link.custom')}>
                {customs.map((c) => (
                  <CodeRow key={c.code} t={t} c={c} copy={copy} main={false} action={release && c.state === 'active' ? release(c.code) : undefined} />
                ))}
              </ul>
            )}
            {form && <div className={s.codeEntry}>{form}</div>}
            {copy && (
              <p className={`${s.p} ${s.muted} ${s.small}`}>
                {t('codes.rule.limits')} {t('codes.rule.retired')} {t('codes.rule.refused')} <ExtLink url={CODE_RULES_URL}>{t('codes.limits')}</ExtLink>
              </p>
            )}
          </SubSection>
        )}
        {media && (
          <SubSection id="referral-media" title={t('media.title')} description={t('media.help')} headingStyle="eyebrow" state={{ kind: 'ready' }}>
            <ExtLink url={MEDIA_KIT_URL}>{t('media.link')}</ExtLink>
          </SubSection>
        )}
      </div>
    </AnatomySection>
  );
}
