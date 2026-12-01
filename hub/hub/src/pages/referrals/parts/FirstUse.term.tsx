// Before joining, in the terminal: the web's grid (FirstUse.tsx) with prims. The state's card with the side card beside
// it from 900 px of content (stacked under that), then the level cards. The cards draw in the default tone (an accent
// frame reads as the focus here). Can join: the card's lead would repeat the page subtitle word for word in meaning, so
// it has none; its two answers sit one per line. Joining paused: the card carries a Paused mark and says only what to do
// (its title already says it is paused). No action means no action row (the page passes none while a join is held).
import { FaqLink, PlanCard, StatusPill, useContainerNarrow } from '@kit';
import { Box } from '@term/prim';
import { pageFaq } from '../faq';
import { BLOCK_GAP } from '../layout';
import { programFacts } from './facts';
import type * as Web from './FirstUse';
import { Levels } from './LevelLadder';

export { programFacts } from './facts';

/** The side card goes beside the state's card from this much content width (px), as `.cols` (parts.module.css). */
const SIDE_BY_SIDE_PX = 900;

export const FirstUse: typeof Web.FirstUse = ({ t, me, state, action }) => {
  const { byId } = pageFaq(t);
  const narrow = useContainerNarrow(SIDE_BY_SIDE_PX);
  const gap = BLOCK_GAP;
  const facts = programFacts(t, me);
  const join = state === 'canJoin';
  const peeks =
    state === 'notEligible' ? (
      <FaqLink item={byId.eligible}>{t('first.eligibleLink')}</FaqLink>
    ) : join ? (
      <Box dir="column" shrink={0}>
        <FaqLink item={byId.window}>{t('first.peek.window')}</FaqLink>
        <FaqLink item={byId.hold}>{t('first.peek.hold')}</FaqLink>
      </Box>
    ) : undefined;
  const main = (
    <PlanCard
      name={t(`first.${state}.title`)}
      {...(state === 'paused' ? { marks: <StatusPill tone="warn">{t('first.paused.mark')}</StatusPill> } : {})}
      {...(join ? {} : { lead: state === 'paused' ? t('first.paused.next') : t(`first.${state}.body`) })}
      specs={join ? facts : []}
      note={peeks}
      {...(action ? { action } : {})}
    />
  );
  const side = join ? (
    <PlanCard name={t('first.get.title')} specs={[t('first.get.link'), t('first.get.credit'), t('first.get.totals')]} />
  ) : (
    <PlanCard name={t('first.earn.title')} specs={facts} />
  );
  return (
    <Box dir="column" gap={gap} shrink={0}>
      {narrow ? (
        <Box dir="column" gap={gap} shrink={0}>
          {main}
          {side}
        </Box>
      ) : (
        <Box dir="row" gap={2} align="start" shrink={0}>
          <Box dir="column" grow={2} shrink={1} basis={0} minWidth={0}>
            {main}
          </Box>
          <Box dir="column" grow={1} shrink={1} basis={0} minWidth={0}>
            {side}
          </Box>
        </Box>
      )}
      <Levels t={t} me={me} preview />
    </Box>
  );
};
