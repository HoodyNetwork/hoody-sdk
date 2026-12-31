// Two facts at the head of Plans, in every state: everything runs on the person's own server, and the AI plan they already pay for
// can be connected there. Connecting needs a server: with one the second fact leads to the place, without one it says so.
import { Icon, Link, PixelSign, usePageLink, useStrings } from '@kit';
import { links as ai } from '../../ai/links';
import strings from './strings.en.json';
import s from './facts.module.css';

export function PlanFacts({ server, inside }: { /** The person has a server. */ server: boolean; /** Under the head of the plans, not over the page. */ inside?: boolean }) {
  const t = useStrings(strings);
  const page = usePageLink('ai');
  return (
    <ul className={s.facts} data-inside={inside ? '' : undefined}>
      <li><PixelSign name="server" size={20} /><span>{t('own')}</span></li>
      <li>
        <PixelSign name="plug" size={20} />
        <span>
          {t(server ? 'ai' : 'ai.needs')}
          <span className={s.marks} aria-hidden="true"><Icon name="claude" size="sm" /><Icon name="openai" size="sm" /></span>
          {server && page?.kind === 'hub' && <Link href={ai.connect()}>{t('ai.connect')}</Link>}
        </span>
      </li>
    </ul>
  );
}
