// Compact summary preview of editable fields in the New Bot drawer.
import { Heading, Icon, Row, Stack, useStrings } from '@kit';
import strings from '../../strings.en.json';
import s from './newbot.module.css';

/** A decorative readout of the editable fields. Never show an unconfirmed link or a model as ready. */
export function Preview({ name, computer, replies, link }: { name: string; computer?: string; replies: string; link: boolean }) {
  const t = useStrings(strings);
  return (
    <div className={s.preview} aria-hidden="true">
      {/* Hoody's own Bot: the yellow "b" of the website's Bot block, its pixels drawn six units wide, on the black plate.
          The same in light and dark, whatever the highlight. */}
      <svg viewBox="0 0 64 64" className={s.mark} aria-hidden="true" shapeRendering="crispEdges">
        <path fill="var(--hx-verdict-bg)" d="M0 0h64v64H0z" />
        <path fill="var(--hx-brand-yellow)" fillRule="evenodd" d="M14 11h12v12h18v6h6v18h-6v6H14zm12 24v6h12v-6z" />
      </svg>
      <div className={s.details}>
        <Stack gap={1}>
          <Heading>{name.trim() || t('newBot.title')}</Heading>
          <Row gap={2} wrap>
            <Row gap={1} wrap={false}><Icon name="computer" size="sm" /><bdi>{computer || t('picker.computer.placeholder')}</bdi></Row>
            <Row gap={1} wrap={false}><Icon name="sparkle" size="sm" /><bdi>{replies}</bdi></Row>
            <Row gap={1} wrap={false}><Icon name={link ? 'link' : 'lock'} size="sm" />{link ? t('newbot.link') : t('newbot.hub')}</Row>
          </Row>
        </Stack>
      </div>
    </div>
  );
}
