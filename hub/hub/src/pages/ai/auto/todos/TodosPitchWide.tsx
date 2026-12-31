// To-dos on a wide page without a server: the list, the one that waits with its steps and its question, and the agent's work on it.
import { Button, Checkbox, useStrings } from '@kit';
import { Rows, StateWord, ThingRow } from '@kit/look';
import { Cut, CutPane, Desk, DeskWindow, screens } from '../../../noserver/links';
import s from './TodosPitchWide.module.css';
import strings from './pitch.strings.en.json';

export function TodosPitchWide() {
  const t = useStrings(strings);
  return (
    <Cut
      list={(
        <Rows label={t('list')}>
          <ThingRow sign="todo" name={t('one')} line={t('one.line')} state={{ tone: 'wait', label: t('waits') }} selected />
          <ThingRow sign="todo" name={t('two')} line={t('two.line')} state={{ tone: 'on', label: t('works') }} />
          <ThingRow sign="todo" name={t('three')} line={t('three.line')} state={{ tone: 'off', label: t('done') }} />
        </Rows>
      )}
    >
      <CutPane name={t('one')} end={<StateWord tone="wait" label={t('waits')} />}>
        <Checkbox isSelected label={t('step.list')} />
        <Checkbox isSelected label={t('step.safe')} />
        <Checkbox isSelected label={t('step.tests')} />
        <div className={s.asks}>
          <p>{t('one.line')}</p>
          <div className={s.answers}>
            <Button variant="secondary">{t('answer.go')}</Button>
            <Button variant="secondary">{t('answer.leave')}</Button>
          </div>
        </div>
      </CutPane>
      <CutPane name="web-app" flush third><Desk><DeskWindow screen={screens.REACT_UPDATE} /></Desk></CutPane>
    </Cut>
  );
}
