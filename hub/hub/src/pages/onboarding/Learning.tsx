// Onboarding tour cards and optional questions section.
import { useEffect, useId, useRef, useState } from 'react';
import { ActionCards, Button, Heading, Meter, Row, RowNote, Stack, Widget, motionOff, useNow, usePerf, useStrings, type ActionCard } from '@kit';
import { Area } from '@kit/look';
import { hostEnv } from '@core';
import type { AnswersLine, AskBlock } from './askCard';
import strings from './strings.en.json';
import s from './arrival.module.css';

/** How long the shown topics stay while the tour plays, and how often the bar beside Pause moves on. */
export const TURN_MS = 8000;
const TICK_MS = 200;

/** The shown topics' time as a small bar that fills, then the turn. It stands still while `held` and in a hidden tab. */
function TurnBar({ label, held, onTurn }: { label: string; held: boolean; onTurn: () => void }) {
  const [passed, setPassed] = useState(0);
  const turn = useRef(onTurn);
  turn.current = onTurn;
  // The kit's clock ticks only while the topics are not held; the time since its last tick counts in a tab in view.
  const now = useNow(!held, TICK_MS);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const from = seen.current;
    seen.current = held ? null : now;
    if (held || from === null || !hostEnv().visible()) return;
    setPassed((ms) => Math.min(TURN_MS, ms + now - from));
  }, [now, held]);
  const over = passed >= TURN_MS;
  useEffect(() => {
    if (over) turn.current();
  }, [over]);
  return <span aria-hidden="true" data-tour-time={held ? 'held' : ''}><Meter tone="neutral" value={(passed / TURN_MS) * 100} label={label} /></span>;
}

/** Paginated overview cards for onboarding. Play turns to the other topics at once, then again and again; pointing at a
 *  card, or a focus inside one, holds the shown topics. */
export function Tour({ topics, page, onPage }: { topics: ActionCard[]; page: number; onPage: (page: number) => void }) {
  const t = useStrings(strings);
  const [playing, setPlaying] = useState(false);
  const [over, setOver] = useState(false);
  const [inside, setInside] = useState(false);
  const still = usePerf().on || motionOff();
  const runs = playing && !still;
  const turn = () => onPage(1 - page);
  const cards = topics.slice(page * 4, page * 4 + 4);
  const turns = (
    <Row wrap align="center">
      {runs && <TurnBar key={page} label={t('tour.next')} held={over || inside} onTurn={turn} />}
      {!still && (
        <Button size="sm" variant="ghost" icon={playing ? 'pause' : 'play'} onPress={() => { if (!playing) turn(); setPlaying(!playing); }}>
          {t(playing ? 'tour.pause' : 'tour.play')}
        </Button>
      )}
      <Button size="sm" chip={page ? false : undefined} icon={page ? 'arrow-left' : undefined} iconEnd={page ? undefined : 'arrow-right'} onPress={() => { turn(); setPlaying(false); }}>
        {t(page ? 'tour.previous' : 'tour.more')}
      </Button>
    </Row>
  );
  const list = (
    <div className={`${s.tasks} ${s.topics}`} data-tour-topics="" onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={() => setInside(true)} onBlur={() => setInside(false)}>
      <ActionCards label={t('cards.label')} cards={cards} equal />
    </div>
  );
  if (hostEnv().browserPage === true) return <Area title={t('cards.label')} sign="book" action={turns}>{list}</Area>;
  return (
    <Stack gap={3}>
      <Row justify="between" wrap>
        <Heading sign={{ pixel: 'book' }}>{t('cards.label')}</Heading>
        {turns}
      </Row>
      {list}
    </Stack>
  );
}

function Question({ ask }: { ask: AskBlock }) {
  const title = useId();
  const hint = useId();
  const root = useRef<HTMLDivElement>(null);
  const focus = useRef(ask.focusTitle);
  useEffect(() => {
    if (!focus.current) return;
    const heading = root.current?.ownerDocument.getElementById(title);
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  }, [title]);
  return (
    <div ref={root} role="group" aria-label={ask.label} onFocus={ask.onFocusIn} data-load-ask="">
      <Stack gap={3}>
        <Stack gap={1}>
          <RowNote>{ask.place}</RowNote>
          <Heading id={title} sign={{ pixel: 'chat' }}>{ask.title}</Heading>
          {ask.hint && <div id={hint}><RowNote>{ask.hint}</RowNote></div>}
        </Stack>
        {ask.children({ title, hint: ask.hint ? hint : undefined })}
        <Row wrap>{ask.actions}</Row>
        <RowNote>{ask.note}</RowNote>
      </Stack>
    </div>
  );
}

/** Optional onboarding questions card and saved answers summary. */
export function Questions({ ask, answers, inline }: { ask?: AskBlock; answers?: AnswersLine; inline?: boolean }) {
  if (!ask && !answers) return null;
  const content = (
    <>
      {ask && <Question ask={ask} />}
      {answers && (
        <div data-load-answers="">
          <Stack gap={3}>
            <Row justify="between" wrap><Heading sign={{ pixel: 'list' }}>{answers.label}</Heading>{answers.edit}</Row>
            {answers.rows ? (
              <Row gap={4} wrap>
                {answers.rows.map((row) => (
                  <div key={row.label} className={s.item}>
                    <Stack gap={1}>
                      <RowNote>{row.label}</RowNote>
                      {row.value}
                    </Stack>
                  </div>
                ))}
              </Row>
            ) : <RowNote>{answers.value}</RowNote>}
          </Stack>
        </div>
      )}
    </>
  );
  return inline ? content : <Widget size="l" fit tall>{content}</Widget>;
}
