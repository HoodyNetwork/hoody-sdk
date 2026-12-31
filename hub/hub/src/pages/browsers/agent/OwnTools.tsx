// The browser's connection address, for a program of the person's own. An agent needs none: it is told which browser (brief.ts).
import { CopyButton, useStrings } from '@kit';
import strings from './strings.en.json';
import s from './agent.module.css';

export function OwnTools({ cdp }: { cdp: string }) {
  const t = useStrings(strings);
  return (
    <div className={s.tools}>
      <span className={s.toolsWords}><strong>{t('own')}</strong><span>{t('ownWhy')}</span></span>
      <CopyButton variant="secondary" secret label={t('ownCopy')} getValue={() => cdp} />
    </div>
  );
}
