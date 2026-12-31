// The Guide's first screen: ten aims, or the picked one (?do=) with its steps over the full width, and the tickets that
// wait for the person. No list stands beside the steps (the left menu is the one list), and no field: the top bar searches
// and asks, and "Look it up" searches the Guide.
import { isFramed } from '@core';
import { Button, FreePlanAvailability, Link, LinkButton, lazyPanel, usePageLink, useSearchParam, useStrings } from '@kit';
import { Area, LookPage, PageLead, ThingTiles } from '../../../kit/look';
import { links as home } from '../../home/links';
import { loadTicketsHere } from '../../support/links';
import type { GuideFactsResult } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';
import { AIMS, AIM_MORE, AIM_SIGN, AimSteps, isAim } from './aims';
import { Here } from './Here';
import s from './start.module.css';

const TicketsHere = lazyPanel(loadTicketsHere, 'TicketsHere');

interface StartProps {
  facts: GuideFactsResult;
  /** Puts words into the Agent panel as a draft; absent where there is none. */
  onAsk?: (text: string) => void;
  askKey: string;
}

export function Start({ facts, onAsk, askKey }: StartProps) {
  const t = useStrings(strings);
  const [param] = useSearchParam('do');
  const chosen = isAim(param) ? param : undefined;
  const support = usePageLink('support')?.kind === 'hub' && !isFramed();
  const homeHere = usePageLink('home')?.kind === 'hub';
  const f = facts.data;
  return (
    <LookPage>
      <PageLead
        scene="guide"
        title={t('title')}
        why={<>{onAsk && t('start.why')} {homeHere && <Link href={home.intro} variant="inline">{t('welcome.again')}</Link>}</>}
        more={<LinkButton href={links.section('lookup')}>{t('parts.title')}</LinkButton>}
        action={onAsk && <Button variant="primary" icon="sparkle" aria-label={t('ask.withKey', { keys: askKey })} onPress={() => onAsk('')}>{t('ask.title')}</Button>}
      />
      {f?.known && !f.computer && <FreePlanAvailability place="frame" accent={false} />}
      {chosen === undefined ? (
        <Area sign="map" title={t('aims.title')}>
          <div className={s.aimTiles}>
            <ThingTiles label={t('aims.title')} items={AIMS.map((id) => ({ id, sign: AIM_SIGN[id], name: t(`aim.${id}`), words: t(`aim.${id}.why`), href: links.aim(id) }))} />
          </div>
        </Area>
      ) : (
        <Area
          sign={AIM_SIGN[chosen]}
          title={t(`aim.${chosen}`)}
          note={t(`aim.${chosen}.why`)}
          action={<LinkButton size="sm" variant="ghost" icon="chevron-left" href={links.guide}>{t('aims.back')}</LinkButton>}
        >
          <AimSteps key={chosen} aim={chosen} facts={f} chosen onAsk={(x) => onAsk?.(x)} askable={onAsk !== undefined} />
          <div className={s.aimFoot}>
            <Link href={AIM_MORE[chosen].href ?? links.section(AIM_MORE[chosen].section)} variant="nav">{t('aim.more', { part: t(`ix.${AIM_MORE[chosen].section}`) })}</Link>
            {onAsk && <Button size="sm" icon="sparkle" onPress={() => onAsk(chosen === 'site' ? t('aim.site.prompt') : t('aim.together', { aim: t(`aim.${chosen}`) }))}>{t('aim.together.do')}</Button>}
          </div>
        </Area>
      )}
      {/* The top bar and the menu carry the computer; here it speaks up only when it could not be read. */}
      {facts.error ? <Here facts={f} error={facts.error} onRetry={() => void facts.refetch()} /> : null}
      {support && <TicketsHere />}
    </LookPage>
  );
}
