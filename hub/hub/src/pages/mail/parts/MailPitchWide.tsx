// Email on a wide page without a server: the inbox, the open email and the answer sent to it. The two emails from programs stay as
// those programs write them, so they are never translated.
import { useStrings } from '@kit';
import { Rows, StateWord, ThingRow } from '@kit/look';
import { Cut, CutPane } from '../../noserver/links';
import s from './MailPitchWide.module.css';
import strings from './pitch.strings.en.json';

export function MailPitchWide() {
  const t = useStrings(strings);
  return (
    <Cut
      list={(
        <Rows label={t('list')}>
          <ThingRow sign="mail" name="Mia" line={t('subject')} end={t('one.at')} selected />
          <ThingRow sign="mail" name="GitHub" line="[my-project] Release v1.4.0" end="8:40" />
          <ThingRow sign="mail" name="npm" line="Published my-project@1.4.0" end="8:31" />
        </Rows>
      )}
    >
      <CutPane name={t('subject')}>
        <div className={s.thread}>
          <div className={s.mail}>
            <p className={s.from}><b>Mia</b><span>{t('one.at')}</span></p>
            <p>{t('question')}</p>
          </div>
          <div className={s.mail} data-own="">
            <p className={s.from}><b>{t('you')}</b><StateWord tone="on" label={t('two.line')} /><span>{t('two.at')}</span></p>
            <p>{t('answer')}</p>
          </div>
        </div>
      </CutPane>
    </Cut>
  );
}
