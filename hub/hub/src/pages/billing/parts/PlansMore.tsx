// What every plan includes, as six short tiles; the longer explanations (Free's limits, shared or bare metal, paying,
// trust) are the page's Questions below (faq.ts), and the policies are the links under the tiles.
// Nothing here buys or sends anything: the plans and the Bare metal offer hold the actions.
import { SignText, type PixelSignName, Link } from '@kit';
import { DOCS, SITE } from '../plans-compare-logic';
import type { T } from './Bits';
import s from './look.module.css';

export function PlansMore({ t }: { t: T }) {
  // Each the mark its name has everywhere else: the pages Computers, Bots and Domains, the Hoody Kit, the program Terminal,
  // the Vault's padlock.
  const tiles: { pixel: PixelSignName; head: string; body: string }[] = [
    { pixel: 'computer', head: t('inc.computers'), body: t('inc.computersBody') },
    { pixel: 'hub', head: t('plans.more.infra.kit'), body: t('inc.kitBody') },
    { pixel: 'bot', head: t('inc.bots'), body: t('inc.botsBody') },
    { pixel: 'terminal', head: t('plans.more.ssh.title'), body: t('inc.sshBody') },
    { pixel: 'web', head: t('plans.more.infra.sites'), body: t('plans.more.infra.sitesBody') },
    { pixel: 'lock', head: t('plans.more.trust.encryption'), body: t('inc.encryptionBody') },
  ];
  return (
    <div className={s.tiles}>
      {tiles.map((x) => (
        <div key={x.pixel} className={s.tile}>
          <SignText sign={{ pixel: x.pixel }}><bdi className={s.use}>{x.head}</bdi></SignText>
          <bdi className={s.sentence}>{x.body}</bdi>
        </div>
      ))}
    </div>
  );
}

/** Documentation and policies at the end of the plan catalogue. */
export function PlansLinks({ t }: { t: T }) {
  return (
    <div className={s.links}>
      <Link href={DOCS.billing} variant="nav">{t('plans.more.link.docsBilling')}</Link>
      <Link href={SITE.infrastructure} variant="nav">{t('plans.more.link.infrastructure')}</Link>
      <Link href={SITE.terms} variant="nav">{t('plans.more.link.terms')}</Link>
      <Link href={SITE.privacy} variant="nav">{t('plans.more.link.privacy')}</Link>
      <Link href={SITE.aup} variant="nav">{t('plans.more.link.aup')}</Link>
      <Link href={SITE.subprocessors} variant="nav">{t('plans.more.link.subprocessors')}</Link>
    </div>
  );
}
