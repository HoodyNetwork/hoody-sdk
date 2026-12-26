// Terminal BackToFeed: the line stands over the Bot's own scroll, as "‹ Bots" does, so a long thread that opens at its end does not
// take it off the screen (the web keeps it there with position: sticky, pane.module.css .fromFeed).
import { LinkButton, useStrings } from '@kit';
import { Box } from '@term/prim';
import { PageBody } from '../../../kit/layouts/termScroll';
import strings from '../strings.en.json';
import type * as Web from './BackToFeed';

export const BackToFeed: typeof Web.BackToFeed = ({ href, botKey, children }) => {
  const t = useStrings(strings);
  if (href === undefined) return <>{children}</>;
  return (
    <Box dir="column" grow={1} minHeight={0}>
      <Box dir="row" shrink={0}>
        <LinkButton variant="ghost" size="sm" icon="chevron-left" href={href}>{t('bot.backToFeed')}</LinkButton>
      </Box>
      <PageBody keep={`from-feed:${botKey}`}>{children}</PageBody>
    </Box>
  );
};
