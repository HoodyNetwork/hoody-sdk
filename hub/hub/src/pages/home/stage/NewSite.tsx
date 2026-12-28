// "Put a website online": one question at the top of the open computer. The answer goes to the agent as the first message of a new
// conversation, by the same call as Home's Ask box (../parts/askDock.ts): one press, one start. The words stay until the agent
// took them, also while another program or computer stands in front (the stage holds them); not sent, or maybe sent, the page
// says so in the Ask box's own words.
import { Button, TextField, useStrings, type AskStartOutcome } from '@kit';
import { useRef, useState } from 'react';
import { useAskPrefill } from '../parts/askDock';
import homeStrings from '../strings.en.json';
import s from './stage.module.css';
import strings from './strings.en.json';

export interface SiteAsk {
  readonly about: string;
  readonly state: 'idle' | 'sending' | AskStartOutcome;
  readonly write: (about: string) => void;
  readonly send: () => void;
  /** The question is opened: what was said of a website the agent already has is over. */
  readonly begin: () => void;
}

/** The words, and what became of the last press. Held by the stage, so both outlive the question's own place. */
export function useSiteAsk(computer: string | undefined): SiteAsk {
  const t = useStrings(strings);
  const open = useAskPrefill(computer);
  const [about, setAbout] = useState('');
  const [state, setState] = useState<SiteAsk['state']>('idle');
  const busy = useRef(false);
  const opened = useRef(-Infinity);
  const over = () => setState((was) => (was === 'sent' ? 'idle' : was));
  const begin = () => { opened.current = performance.now(); over(); };
  const send = () => {
    const words = about.trim();
    // Kept words make the button work at once, and it can come up under the finger that opened the question: a quick second tap
    // sends nothing.
    if (words === '' || busy.current || performance.now() - opened.current < 600) return;
    busy.current = true;
    setState('sending');
    open(t('new.ask', { about: words }), (o) => {
      busy.current = false;
      setState(o);
      if (o === 'sent') setAbout((now) => (now.trim() === words ? '' : now));
    });
  };
  return { about, state, write: (next) => { setAbout(next); over(); }, send, begin };
}

export function NewSite({ ask, name }: { ask: SiteAsk; name: string }) {
  const t = useStrings(strings);
  const h = useStrings(homeStrings);
  const { about, state } = ask;
  const said = state === 'idle' ? '' : state === 'sending' ? t('new.sending') : state === 'sent' ? t('new.sent') : h(state === 'unknown' ? 'ask.startUnknown' : 'ask.startNotSent');
  return (
    <form className={s.place} onSubmit={(e) => { e.preventDefault(); ask.send(); }}>
      <h2 className={s.newTitle} id="home-new-site">{t('new.title')}</h2>
      <div className={s.newLine}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the person just pressed for this question */}
        <TextField aria-labelledby="home-new-site" placeholder={t('new.hint')} value={about} onChange={ask.write} autoFocus />
        <Button type="submit" variant="secondary" size="toolbar" busy={state === 'sending'} isDisabled={about.trim() === ''}>{t('new.go')}</Button>
      </div>
      <p className={s.quiet}>{t('new.body', { computer: name })}</p>
      <p className={s.quiet} role="status">{/* reason: says of the one press beside it what became of it, in the Ask box's words */}{said}</p>
    </form>
  );
}
