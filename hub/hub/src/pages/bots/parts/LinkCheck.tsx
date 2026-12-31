// LinkCheck: who can open the links of a Bot's reply, under its words: "Checked by Hoody  Anyone who has this link can open it." One quiet
// line, not the Bot's words: the agent found it out (linkCheck.ts). The links it checked open on the first words. They stand in the
// line itself where a sentence alone could be taken for another link: two different answers, or an address nobody checked.
import { maskAddress } from '@core';
import { InfoTip, useStrings } from '@kit';
import { namesOthers, type LinkAnswer } from '../linkCheck';
import strings from '../strings.en.json';
import s from './pane.module.css';

/** The tip names this many links; the rest are counted. */
const NAMED = 2;
const hostsOf = (hosts: readonly string[]): string => [...hosts.slice(0, NAMED).map(maskAddress), ...(hosts.length > NAMED ? [`+${hosts.length - NAMED}`] : [])].join(', ');

export function LinkCheck({ answers, words }: { answers: readonly LinkAnswer[]; words: string }) {
  const t = useStrings(strings);
  const named = answers.length > 1 || namesOthers(words, answers);
  const all = [...new Set(answers.flatMap((a) => a.hosts))];
  return (
    <div className={s.linkCheck} data-link-check="">
      {answers.map((a, i) => (
        <p key={i}>
          {i === 0 && <><InfoTip text={[{ label: t('linkCheck.links'), value: hostsOf(all) }]} subject={t('linkCheck.by')}>{t('linkCheck.by')}</InfoTip>{' '}</>}
          {named && <><bdi dir="ltr" translate="no">{hostsOf(a.hosts)}</bdi>{' '}</>}
          <bdi>{a.says}</bdi>
        </p>
      ))}
    </div>
  );
}
