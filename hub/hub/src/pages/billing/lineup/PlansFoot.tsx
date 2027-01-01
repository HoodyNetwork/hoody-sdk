// The last line under the plans: the small questions one still has before choosing, answered in a few words each. The tip says
// what is meant and, where there is more to read, leads to the docs. At the end stand the SDK's repository and how the prices are meant.
import { InfoTip, lazyPanel, PixelSign, useStrings, type PixelSignName } from '@kit';
import { loadStarLink } from '../../home/links';
import strings from './PlansFoot.strings.en.json';
import page from './lineup.module.css';
import s from './plansFoot.module.css';

const StarLink = lazyPanel(loadStarLink, 'StarLink', { failed: 'nothing', ahead: false, fallback: <span aria-hidden="true" /> });

const FACTS = [
  { id: 'sites', sign: 'window', docs: 'https://docs.hoody.com/start/website/' },
  { id: 'http', sign: 'web', docs: 'https://docs.hoody.com/understand/addresses/' },
  { id: 'api', sign: 'code', docs: 'https://docs.hoody.com/developers/sdk/' },
  { id: 'agents', sign: 'bot', docs: 'https://docs.hoody.com/reference/for-agents/' },
  { id: 'root', sign: 'terminal', docs: undefined },
  { id: 'folders', sign: 'share', docs: undefined },
  { id: 'pay', sign: 'paycard', docs: undefined },
] as const satisfies readonly { id: string; sign: PixelSignName; docs: string | undefined }[];

export function PlansFoot({ vat }: { /** How the prices are meant: "USD excl. VAT". */ vat: string }) {
  const t = useStrings(strings);
  return (
    <div className={`${s.foot} ${page.quiet}`}>
      <ul className={`${s.facts} ${page.ink}`}>
        {FACTS.map((x) => (
          <li key={x.id}>
            <PixelSign name={x.sign} size={18} />
            <InfoTip sign={x.sign} text={t(`${x.id}.tip`)} subject={t(x.id)} {...(x.docs ? { link: { href: x.docs, label: t('docs') } } : {})}>{t(x.id)}</InfoTip>
          </li>
        ))}
      </ul>
      <div className={s.end}>
        <span className={`${s.star} ${page.ink}`}><StarLink /></span>
        <span>{vat}</span>
      </div>
    </div>
  );
}
