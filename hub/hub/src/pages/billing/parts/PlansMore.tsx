// What every plan includes, as six short tiles under the choices; the longer explanations (Free's limits, shared or
// bare metal, paying, trust) are the page's Questions below (faq.ts), and the policies are the links under the tiles.
// Nothing here buys or sends anything: the plan cards and the Bare metal offer above hold the actions.
import { Icon, type IconName, Link, Row } from '@kit';
import { DOCS, SITE } from '../plans-compare-logic';
import s from '../concept/Showroom.module.css';
import { Section, type T } from './Bits';

export function PlansMore({ t }: { t: T }) {
  // The solid marks of the side bar, one weight for all six, each the mark its name has everywhere else: the pages
  // Computers, Bots and Domains, the Hoody Kit, the program Terminal, the Vault's padlock.
  const tiles: { icon: IconName; head: string; body: string }[] = [
    { icon: 'hoody-virtual-server', head: t('inc.computers'), body: t('inc.computersBody') },
    { icon: 'hoody-kit', head: t('plans.more.infra.kit'), body: t('inc.kitBody') },
    { icon: 'hoody-bots', head: t('inc.bots'), body: t('inc.botsBody') },
    { icon: 'terminal', head: t('plans.more.ssh.title'), body: t('inc.sshBody') },
    { icon: 'page-domains', head: t('plans.more.infra.sites'), body: t('plans.more.infra.sitesBody') },
    { icon: 'page-vault', head: t('plans.more.trust.encryption'), body: t('inc.encryptionBody') },
  ];
  return (
    <Section id="plans-included" title={t('plans.more.all.title')}>
      <div className={s.tiles}>
        {tiles.map((x) => (
          <div key={x.icon} className={s.tile}>
            <Row gap={2}><Icon name={x.icon} size="md" /><bdi className={s.use}>{x.head}</bdi></Row>
            <bdi className={s.per}>{x.body}</bdi>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Documentation and policies at the end of the plan catalogue. */
export function PlansLinks({ t }: { t: T }) {
  return (
    <Row gap={4} wrap>
      <Link href={DOCS.billing} variant="nav">{t('plans.more.link.docsBilling')}</Link>
      <Link href={SITE.infrastructure} variant="nav">{t('plans.more.link.infrastructure')}</Link>
      <Link href={SITE.terms} variant="nav">{t('plans.more.link.terms')}</Link>
      <Link href={SITE.privacy} variant="nav">{t('plans.more.link.privacy')}</Link>
      <Link href={SITE.aup} variant="nav">{t('plans.more.link.aup')}</Link>
      <Link href={SITE.subprocessors} variant="nav">{t('plans.more.link.subprocessors')}</Link>
    </Row>
  );
}
