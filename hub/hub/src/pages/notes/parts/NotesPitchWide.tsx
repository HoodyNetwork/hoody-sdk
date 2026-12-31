// Notes on a wide page without a server: the list, the open note with what an agent added to it, and that agent at work.
import { Checkbox, PixelSign, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { Cut, CutPane, Desk, DeskWindow, screens } from '../../noserver/links';
import s from './NotesPitchWide.module.css';
import strings from './pitch.strings.en.json';

export function NotesPitchWide() {
  const t = useStrings(strings);
  return (
    <Cut
      list={(
        <Rows label={t('list')}>
          <ThingRow sign="notes" name={t('one')} line={t('one.line')} selected />
          <ThingRow sign="notes" name={t('two')} line={t('two.line')} />
          <ThingRow sign="notes" name={t('three')} line={t('three.line')} />
        </Rows>
      )}
    >
      <CutPane name={t('one')}>
        <Checkbox isSelected label={t('point.search')} />
        <Checkbox isSelected label={t('point.import')} />
        <Checkbox isSelected={false} label={t('point.docs')} />
        <div className={s.added}>
          <span className={s.by}><PixelSign name="ai" size={20} />{t('added')}</span>
          <Checkbox isSelected={false} label={t('point.large')} />
          <Checkbox isSelected={false} label={t('point.errors')} />
        </div>
      </CutPane>
      <CutPane name="web-app" flush third><Desk><DeskWindow screen={screens.PLAN_READ} /></Desk></CutPane>
    </Cut>
  );
}
