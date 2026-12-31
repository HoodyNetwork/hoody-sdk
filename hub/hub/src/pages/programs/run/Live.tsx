// The small live picture of a web program: the page itself, drawn small in the Hub's own sandboxed frame. It takes no press
// and no focus, sends no referrer and loads only once it is in sight. A program that is off shows a dark screen; one whose
// port gives no web page (a database) shows a plug and says so.
import { fixtureModeActive, type Target } from '@core';
import { PixelSign, useStrings } from '@kit';
import { FRAME_SANDBOX } from '../../../kit/widgets/WebFrame.pure';
import { usePortAnswer } from './answer';
import { samplePage } from './samples';
import strings from './strings.en.json';
import s from './run.module.css';

export function Live({ target, url, up, name }: { target: Target | null; url: string; up: boolean; name: string }) {
  const t = useStrings(strings);
  const answer = usePortAnswer(target, url, up);
  if (!up) return <span className={s.screen} data-off=""><PixelSign name="screen" size={24} /><span>{t('live.off')}</span></span>;
  if (answer === 'none') return <span className={s.screen} data-plain=""><PixelSign name="plug" size={24} /><span>{t('live.plain')}</span></span>;
  if (answer === 'waiting') return <span className={s.screen} aria-hidden="true" />;
  return (
    <span className={s.screen}>
      <iframe
        className={s.frame}
        title={t('live.of', { name })}
        {...(__HUB_FIXTURES__ && fixtureModeActive() ? { srcDoc: samplePage(name), sandbox: '' } : { src: url, sandbox: FRAME_SANDBOX })}
        allow=""
        referrerPolicy="no-referrer"
        loading="lazy"
        tabIndex={-1}
      />
    </span>
  );
}
