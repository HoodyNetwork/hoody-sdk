// The words of a Feed that nobody can know who is here for the first time, each explained in one sentence and only when asked:
// the kit's small i beside them (a mouse over it, a tap, the keyboard). What explains itself has none.
import { InfoTip, useStrings } from '@kit';
import pageStrings from '../strings.en.json';
import strings from './Tips.strings.en.json';

/** What a Feed is, behind the sentence that says what this one does. */
export function FeedTip() {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  return <InfoTip subject={p('title')} text={t('feed')} />;
}

/** The three views beside Now and Settings, behind their tabs. */
export function ViewsTip() {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  return (
    <InfoTip
      subject={t('views')}
      text={[
        { label: p('top.map'), value: p('map.sub') },
        { label: p('top.made'), value: p('made.sub') },
        { label: p('top.learned'), value: p('learned.sub') },
      ]}
    />
  );
}

/** The two answers every question has besides its own. */
export function AnswersTip() {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  return <InfoTip subject={t('answers')} text={[{ label: p('card.unsure'), value: t('unsure') }, { label: p('card.skip'), value: t('skip') }]} />;
}

/** Beside Start: what stays as it was for the others who write to a Bot, and until when the rule holds. */
export function WorkTip() {
  const t = useStrings(strings);
  return <InfoTip subject={t('workOf')} text={t('work')} />;
}

/** Behind the line that All realms has over the page: why the Feeds of a realm are not in it. */
export function RealmTip() {
  const p = useStrings(pageStrings);
  return <InfoTip subject={p('realm.title')} text={p('realm.body')} />;
}

/** Beside the file a draft would become. */
export function PutInTip() {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  return <InfoTip subject={p('made.put')} text={t('putIn')} />;
}
