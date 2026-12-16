// Compact summary preview of editable fields in the New Bot drawer.
import { Heading, Icon, Row, Stack, useStrings } from '@kit';
import strings from '../../strings.en.json';
import s from './newbot.module.css';

/** A decorative readout of the editable fields. Never show an unconfirmed link or a model as ready. */
export function Preview({ name, computer, replies, link }: { name: string; computer?: string; replies: string; link: boolean }) {
  const t = useStrings(strings);
  return (
    <div className={s.preview} aria-hidden="true">
      <svg viewBox="0 0 64 64" className={s.mark} aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d="M0 0h64v52L52 64H0z M29 10h6v6h-2v5h12l5 5v16l-5 5H31l-8 7v-7h-4l-5-5V26l5-5h12v-5h-2zM8 30h4v9H8zm44 0h4v9h-4z M23 27h18l3 3v8l-3 3H23l-3-3v-8z M25 31h4v6h-4zm10 0h4v6h-4z" />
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
