// Your links in the terminal: the web card's codes, links, counter and rules (LinkCard.tsx), drawn with prims. Every code
// row has one layout: the code with its kind (and Blocked) in one code column, as wide as the widest row's, then the
// link with its Copy and the row's action (Retire… and its tip), on the same line when the card has room, else as a
// whole on the line under the code, so main and custom rows wrap alike and their links start at one x. A blocked code
// has its note there instead: no link and no Copy. The link is the API's own, byte for byte. Copy is named for its
// code (the main code's says Copy link). While the account does not earn, one line under Your codes says the codes
// refer no one.
import { AnatomySection, CopyButton, CopyField, ExtLink, RowNote, StatusPill, SubSection, Tag } from '@kit';
import { Box, Text, cellWidth } from '@term/prim';
import type { ReactNode } from 'react';
import { MEDIA_KIT_URL } from '../links';
import { CODE_RULES_URL, type Code } from '../logic';
import type * as Web from './LinkCard';
import type { T } from './types';

/** The cells a code's head takes: the code, a gap, its kind tag (one cell of tint each side), and Blocked. */
function headCells(t: T, c: Code, main: boolean): number {
  const tag = cellWidth(t(main ? 'code.main' : 'code.custom')) + 2;
  const blocked = c.state === 'blocked' ? 1 + cellWidth(t('code.blocked')) + 2 : 0;
  return cellWidth(c.code) + 1 + tag + blocked;
}

function CodeRow({ t, c, copy, main, head, action }: { t: T; c: Code; copy: boolean; main: boolean; head: number; action?: ReactNode }) {
  const blocked = c.state === 'blocked';
  const link = !blocked && copy && c.link ? c.link : null;
  const rest = blocked ? (
    <RowNote>{t('code.blockedNote')}</RowNote>
  ) : link || action ? (
    <Box dir="row" wrap gap={2} shrink={1} minWidth={0}>
      {link && <CopyField value={link} copyName={t('link.copyCode', { code: c.code })} noCopy />}
      {link && <CopyButton variant={main ? 'primary' : 'icon'} withLabel={main} text={link} label={main ? t('link.copyMain') : t('link.copyCode', { code: c.code })} />}
      {action && (
        <Box dir="row" gap={1} shrink={0}>
          {action}
        </Box>
      )}
    </Box>
  ) : null;
  return (
    <Box dir="row" wrap gap={2} shrink={0}>
      <Box dir="row" gap={1} width={head} shrink={0}>
        <Text bold>{c.code}</Text>
        <Tag tip={t(main ? 'tip.code.main' : 'tip.code.custom')}>{t(main ? 'code.main' : 'code.custom')}</Tag>
        {blocked && <StatusPill tone="warn">{t('code.blocked')}</StatusPill>}
      </Box>
      {rest}
    </Box>
  );
}

export const LinkCard: typeof Web.LinkCard = ({ t, me, copy, noCustom, release, form }) => {
  const mains = me.codes.filter((c) => c.kind !== 'vanity');
  const customs = me.codes.filter((c) => c.kind === 'vanity');
  const active = customs.filter((c) => c.state === 'active').length;
  const now = active === 0 ? t('codes.noneActive') : t('codes.active', { count: active });
  // At the three active codes no new one can be made, as on the web (LinkCard.tsx MAX_ACTIVE_CODES): the line says so
  // and the form is not drawn, whatever count of new codes the account has left.
  const atActiveLimit = active >= 3;
  const cantCreate = !copy || noCustom || atActiveLimit;
  const none = atActiveLimit ? t('codes.unavailableFull', { active: now }) : t('codes.unavailable');
  const counter = !copy ? undefined : noCustom || atActiveLimit ? none : me.vanityLeft !== null && me.vanityLeft > 0 ? t('codes.counter', { active: now, count: me.vanityLeft }) : now;
  // One code column for every row, as wide as the widest head, so the links start at one x.
  const head = Math.max(0, ...me.codes.map((c) => headCells(t, c, c.kind !== 'vanity')));
  // Share material, as on the web: only while the account copies links and a code has one.
  const media = copy && me.codes.some((c) => c.link && c.state !== 'blocked');
  return (
    <AnatomySection
      id="referral-link"
      title={copy ? t('link.title') : t('link.codes')}
      description={copy ? t('link.share') : t('link.notEarning')}
      // Who becomes a referral is the card's note, after the codes (as on the web): at 80x24 the main link and Copy link
      // stay well inside the first screen (first-screen.term.test.tsx).
      note={copy ? t('link.intro') : undefined}
      state={{ kind: 'ready' }}
    >
      {/* No gap here: each SubSection already opens with its own blank row, so one blank row parts the groups. */}
      <Box dir="column" shrink={0}>
        {me.codes.length === 0 && <Text colour="muted">{t('code.none')}</Text>}
        {mains.length > 0 && (
          <SubSection id="referral-main" title={t('link.main')} description={copy ? t('link.mainNote') : undefined} state={{ kind: 'ready' }}>
            <Box dir="column" gap={1} shrink={0}>
              {mains.map((c) => (
                <CodeRow key={c.code} t={t} c={c} copy={copy} main head={head} />
              ))}
            </Box>
          </SubSection>
        )}
        {(customs.length > 0 || form || noCustom) && (
          <SubSection id="referral-custom" title={t('link.custom')} description={counter} state={{ kind: 'ready' }}>
            {/* One blank row between the codes already made and the form that makes a new one, and one above the rules,
                so they never touch the last code's actions. */}
            <Box dir="column" gap={1} shrink={0}>
              <Box dir="column" gap={1} shrink={0}>
                {customs.length > 0 && (
                  <Box dir="column" gap={1} shrink={0}>
                    {customs.map((c) => (
                      <CodeRow key={c.code} t={t} c={c} copy={copy} main={false} head={head} action={release && c.state === 'active' ? release(c.code) : undefined} />
                    ))}
                  </Box>
                )}
                {!cantCreate && form}
              </Box>
              {copy && (
                <Box dir="column" shrink={0}>
                  <Text colour="muted">{`${t('codes.rule.limits')} ${t('codes.rule.retired')} ${t('codes.rule.refused')}`}</Text>
                  <ExtLink url={CODE_RULES_URL}>{t('codes.limits')}</ExtLink>
                </Box>
              )}
            </Box>
          </SubSection>
        )}
        {media && (
          // The link sits right under the line that says what it is, and a blank row parts it from the card's note.
          <SubSection id="referral-media" title={t('media.title')} state={{ kind: 'ready' }}>
            <Box dir="column" shrink={0}>
              <Text colour="muted">{t('media.help')}</Text>
              <ExtLink url={MEDIA_KIT_URL}>{t('media.link')}</ExtLink>
              <Text> </Text>
            </Box>
          </SubSection>
        )}
      </Box>
    </AnatomySection>
  );
};
