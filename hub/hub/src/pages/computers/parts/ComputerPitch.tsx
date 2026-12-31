// Computers for an account with no server: three computers as the list shows them, and the way to a server (noserver ServerPitch).
// On a wide page the same computers with their screens.
import { PRESET_COLORS, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { Desk, DeskWindow, ServerPitch, screens } from '../../noserver/links';
import s from './ComputerPitch.module.css';
import strings from './pitch.strings.en.json';

export function ComputerPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  const one = <ThingRow colour={PRESET_COLORS[1]} name="web-app" line={t('one.line')} state={{ tone: 'on', label: t('running') }} />;
  const two = <ThingRow colour={PRESET_COLORS[8]} name="bots" line={t('two.line')} state={{ tone: 'on', label: t('running') }} />;
  const three = <ThingRow colour={PRESET_COLORS[11]} name="try-out" line={t('three.line')} state={{ tone: 'off', label: t('stopped') }} />;
  return (
    <ServerPitch
      title={t('title')}
      why={t('why')}
      fact="computers"
      now={['ready', 'mail', 'domain', 'vault']}
      before={before}
      example={<Rows label={t('list')}>{one}{two}{three}</Rows>}
      wide={(
        <div className={s.cards}>
          <div className={s.card}>
            <Rows>{one}</Rows>
            <Desk>
              <DeskWindow screen={screens.DEV_SERVER} />
              <DeskWindow screen={screens.APP_CODE} second />
            </Desk>
          </div>
          <div className={s.card}>
            <Rows>{two}</Rows>
            <Desk>
              <DeskWindow screen={screens.TESTS_PASS} />
              <DeskWindow screen={screens.LAST_CHANGES} second />
            </Desk>
          </div>
          <div className={s.card} data-third="">
            <Rows>{three}</Rows>
            <Desk off />
          </div>
        </div>
      )}
    />
  );
}
