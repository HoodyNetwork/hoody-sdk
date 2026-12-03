// SiteBar.tsx: the bar along the window's bottom edge on the standalone Hub's sign-in screens (Card.tsx), the same bar
// as on Hoody's own sign-in page: Hub (this is one), SDK, CLI, Native binary, Skills, Docs, then the company line.
//
// Contract:
//   - Names, not sentences: the bar reads the same in every language and is marked English, left to right.
//   - The six links belong to the Hoody this page signs in to, as on that Hoody's own sign-in page: its hosts come
//     from the kit's platformHosts (a known platform's own hub., sdk., cli., install., docs. and /SKILLS/; any other
//     server, a local one included, the public hoody.com ones), never from text on the page. So the Hub link under a
//     card that signs in to another Hoody opens that Hoody's Hub, not a different deployment's.
//   - The company line is the company's: always hoody.com.
//   - Every link is an absolute https address and opens in a new tab: the page it is on may be a file holding a
//     sign-in in memory, and leaving it would end that.
//   - One row: the links centred, the company line at the end; a narrow window scrolls the row sideways. A tablet's
//     width stacks the company line under the links. On a phone the bar is not fixed but the end of the page: one row
//     of links that scrolls sideways, the company line small under it. A window under 480 px high leaves the bar out
//     (FirstRun.module.css). Not printed. The sign-up screen has no bar at all (Card.tsx `bar`).
import { useStrings } from '@kit/strings';
import { platformHosts } from '@kit/pure';
import { hostOf } from './boot';
import s from './FirstRun.module.css';
import strings from './strings.en.json';

type Key = keyof typeof strings;

/** The bar's links for the Hoody at `origin` (an API origin, or null: the public platform), in the order of Hoody's
 *  own pages. */
export function siteBar(origin: string | null): readonly { key: Key; href: string; current?: boolean }[] {
  const h = platformHosts(origin === null ? '' : hostOf(origin));
  return [
    { key: 'bar.hub', href: `https://${h.hub}/`, current: true },
    { key: 'bar.sdk', href: `https://${h.sdk}/` },
    { key: 'bar.cli', href: `https://cli.${h.root}/` },
    { key: 'bar.native', href: `https://${h.install}/` },
    { key: 'bar.skills', href: `https://${h.root}/SKILLS/` },
    { key: 'bar.docs', href: `https://docs.${h.root}/` },
  ];
}
/** The company's own site. */
export const COMPANY_SITE = 'https://hoody.com/';

export function SiteBar({ origin }: { origin: string | null }) {
  const t = useStrings(strings);
  return (
    <footer className={s.bar} lang="en" dir="ltr">
      <nav className={s.barLinks} aria-label={t('bar.label')}>
        {siteBar(origin).map((l) => (
          <a key={l.key} className={s.barLink} href={l.href} target="_blank" rel="noopener noreferrer" aria-current={l.current ? 'page' : undefined}>
            {t(l.key)}
          </a>
        ))}
      </nav>
      <p className={s.company}>
        <bdi translate="no">{t('bar.company')}</bdi>{' '}
        <a className={s.companyLink} href={COMPANY_SITE} target="_blank" rel="noopener noreferrer">{t('bar.site')}</a>
      </p>
    </footer>
  );
}
