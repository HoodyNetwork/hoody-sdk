// The focal point of Home: one input whose question starts a NEW conversation in the shell's Ask dock
// (sent as its first message; the conversation open before stays in Recent, untouched), then shows
// the dock on it. Its submit is the page's one primary button: one press, one start. The text stays
// here until the agent took it; not sent, or maybe sent, the box keeps it and says so. The
// chips only fill the input; they never send. While the dock is open the card hands off to it: one
// line saying Agent is open and a Go to Agent button (into the dock's composer), never a second composer
// beside the dock's own.
import { Button, Row, SignText, StatusPill, TextField, Widget, askOn, cx, unfinishedStart, useAskDock, useIsPhone, useStrings, type AskStartOutcome } from '@kit';
import { hostEnv } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HomeComputer } from '../data';
import strings from '../strings.en.json';
import { useAskPrefill } from './askDock';
import h from './home.module.css';
import s from './parts.module.css';

// Starter ideas (each one the shipped Agent can finish with its own tools). A chip
// fills the box and never sends: its label is short (ask.chip.<id>), the words it writes are whole enough to be sent as
// they stand (ask.chip.<id>.p); 'bot' is open: it starts the sentence and the person finishes it. Each is a
// labelled suggestion in a list, and the row wraps onto more rows instead of scrolling sideways.
const IDEA_ICONS = { agents: 'ai', online: 'bolt', running: 'computer', backup: 'clock', bot: 'bot' } as const;
const CHIPS = ['agents', 'online', 'running', 'backup', 'bot'] as const;
/** A calm card shows the first three; the others stand behind More. */
const CALM = ['running', 'agents', 'bot', 'online', 'backup'] as const;
const CALM_FIRST = 3;

/** `state`: the named computer's state when Home knows it. A computer that is not running cannot answer yet: the card
 *  says so in one line, leaves out the starter that asks what is running, and its submit is not the page's primary
 *  (the Your computer card's Start or Resume is, when it shows). `quiet`: the Start here card holds the page's primary.
 *  `computer`: the named computer's id, which the question is for. `calm`: the computers stand under the card, so it counts none,
 *  and shows three starters and More. */
export function AskStrip({ name, calm = false, computer, bare, state, fleet, quiet = false }: { name: string; calm?: boolean; computer?: string; fleet?: readonly HomeComputer[]; bare?: boolean; quiet?: boolean; state?: 'running' | 'starting' | 'stopped' | 'down' }) {
  const t = useStrings(strings);
  const open = useAskPrefill(computer);
  const dock = useAskDock();
  const phone = useIsPhone();
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<AskStartOutcome | null>(null);
  // The box itself (the kit field's inputRef: the same element on the web, the field's handle in a terminal).
  const inputRef = useRef<HTMLInputElement>(null);
  // The box's words and the 'running' chip's label name the computer only while that name is known (never a raw {{name}}
  // or "Ask  to…"). The sentence a chip writes says "this computer": it is sent to the agent that runs there.
  const named = String(name ?? '').trim() !== '';
  const up = state === undefined || state === 'running';
  const [allIdeas, setAllIdeas] = useState(false);
  const offered = (calm ? CALM : CHIPS).filter((id) => id !== 'running' || (named && up));
  const chips = calm && !allIdeas ? offered.slice(0, CALM_FIRST) : offered;
  // A chip's words into the box, then focus there with the cursor at the end, so the person can finish or edit them.
  const toEnd = useCallback((v: string) => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(v.length, v.length);
  }, []);
  // A web page waits a frame (the box holds the words by then). A terminal has no frames: after the commit, below.
  const [picked, setPicked] = useState<{ v: string } | null>(null);
  const pick = (v: string) => {
    setText(v);
    if (hostEnv().browserPage === true) requestAnimationFrame(() => toEnd(v));
    else setPicked({ v });
  };
  useEffect(() => {
    if (picked) toEnd(picked.v);
  }, [picked, toEnd]);
  // One start in flight at a time: a second press (a double click) starts nothing.
  const busy = useRef(false);
  // The Bot's sentence as the idea wrote it says nothing yet: Ask and Enter wait until something was added to it.
  const unfinished = unfinishedStart(text, [t('ask.chip.botStart')]);
  const submit = () => {
    const q = text.trim();
    if (!q) { open(''); return; }
    if (busy.current || unfinished) return;
    busy.current = true;
    setOutcome(null);
    open(q, (o) => {
      busy.current = false;
      if (o === 'sent') { setText((cur) => (cur.trim() === q ? '' : cur)); setOutcome(null); }
      else setOutcome(o);
    });
  };
  // One status line, mounted empty from the start and kept in the same place whether the dock is open or not (the
  // card's body changes around it), so a screen reader announces the words when they come.
  const said = <p className={cx(s.askNote, !outcome && s.askNoteEmpty)} role="status">{outcome ? t(outcome === 'unknown' ? 'ask.startUnknown' : 'ask.startNotSent') : ''}</p>; // reason: an always-mounted live region for a start's change outcome; the kit Outcome mounts only with an outcome and words saves
  // Ask is off until a live turn is proven: no input that would do nothing.
  if (!askOn()) return null;
  if (dock.isOpen) {
    const line = (
      <div className={s.askOpen}>
        <p className={s.askOpenText}>{t(phone ? 'ask.open.phone' : 'ask.open')}</p>
        <Button variant="secondary" onPress={() => dock.focus()}>
          {t('ask.open.focus')}
        </Button>
      </div>
    );
    return bare ? <>{line}{said}</> : <Widget size="l" fit>{line}{said}</Widget>;
  }
  const running = fleet?.filter((c) => c.running).length ?? 0;
  const hero = !bare && up && hostEnv().browserPage === true;
  const rawName = String(name ?? '');
  const chipName = rawName.length > 18 ? `${rawName.slice(0, 17)}…` : rawName;
  const form = (
    <form
      className={s.ask}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className={hero ? h.composer : undefined}>
        {hero && (
          <div className={h.askHeading}>
            <Row>
              <div className={h.agent}><bdi>{t('ask.question')}</bdi></div>
              {!calm && <SignText sign={{ pixel: 'ai' }} tone="note">{t('ask.heading')}</SignText>}
            </Row>
            {!calm && fleet && fleet.length > 0 && (
              <div className={h.fleet}>
                <SignText sign={{ pixel: 'computer' }}><StatusPill tone="neutral">{running === fleet.length ? t('ask.running', { count: running }) : t('ask.fleet', { running, total: fleet.length })}</StatusPill></SignText>
              </div>
            )}
          </div>
        )}
        <div className={s.askRow}>
          <div className={s.askField}>
            <TextField description={!up && named ? t(state === 'starting' ? 'ask.state.starting' : state === 'stopped' ? 'ask.state.stopped' : 'ask.state.down', { name }) : unfinished ? t('ask.unfinished') : undefined} aria-label={named ? t('ask.label', { name }) : t('ask.labelNoName')} placeholder={named ? t('ask.placeholder', { name }) : t('ask.placeholderNoName')} value={text} onChange={setText} inputRef={inputRef} />
          </div>
          <Button type="submit" variant={up && !quiet ? 'primary' : 'secondary'} size="toolbar" className={s.askBtn} isDisabled={unfinished} disabledReason={t('ask.unfinished')}>
            {t('ask.submit')}
          </Button>
        </div>
      </div>
      <ul className={cx(s.chips, hero && s.heroIdeas)} aria-label={t('ask.chips')}>
        {chips.map((id) => (
          <li key={id}>
            <Button variant="ghost" size="sm" wrap className={s.ideaButton} onPress={() => pick(id === 'bot' ? t('ask.chip.botStart') : t(`ask.chip.${id}.p`))}>
              <SignText sign={{ pixel: IDEA_ICONS[id] }}>{t(`ask.chip.${id}`, { name: chipName })}</SignText>
            </Button>
          </li>
        ))}
        {calm && offered.length > CALM_FIRST && (
          <li>
            <Button variant="ghost" size="sm" className={s.ideaButton} aria-expanded={allIdeas} iconEnd={allIdeas ? 'chevron-up' : 'chevron-down'} onPress={() => setAllIdeas(!allIdeas)}>{t(allIdeas ? 'ask.less' : 'action.more')}</Button>
          </li>
        )}
      </ul>
    </form>
  );
  return bare ? <>{form}{said}</> : (
    <Widget size="l" fit tall flush={hero}>
      {form}
      {said}
    </Widget>
  );
}
