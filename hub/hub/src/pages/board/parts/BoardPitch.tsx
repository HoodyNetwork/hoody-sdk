// The Board of an account with no server, under what works without one (a web page, a page of the Hub): a Board with programs of a
// computer beside each other, and the way to a server (noserver ServerPitch).
import { PixelSign, useStrings, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../noserver/links';
import type { Part } from './arrange';
import b from './BoardPitch.module.css';
import { Inside } from './Inside';
import strings from './pitch.strings.en.json';
import { programSigns } from './programSigns';
import s from './ready.module.css';
import { useT } from './text';

const SIGNS: Record<Part, PixelSignName> = { ...programSigns, bot: 'bot', agent: 'chat' };

function Panes({ parts }: { parts: readonly Part[] }) {
  const t = useT();
  return parts.map((part, i) => (
    <div className={s.pane} key={i} data-part={part}>
      <div className={s.paneHead}><PixelSign name={SIGNS[part]} size={16} /><span>{part === 'bot' ? t('picker.bots') : t(`program.${part}`)}</span></div>
      <Inside part={part} index={0} name="" alone />
    </div>
  ));
}

export function BoardPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <div className={b.place}><ServerPitch
      quiet
      title={t('title')}
      why={t('why')}
      fact="computers"
      now={['ready', 'mail', 'domain']}
      before={before}
      example={<div className={`${s.preview} ${b.small}`} aria-hidden="true"><Panes parts={['browser', 'code', 'terminal']} /></div>}
      wide={<div className={b.wide} aria-hidden="true"><Panes parts={['browser', 'code', 'terminal', 'agent']} /></div>}
    /></div>
  );
}
