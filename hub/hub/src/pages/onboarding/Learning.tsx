// Onboarding tour cards, open first-task links, and optional questions section.
import { useEffect, useId, useRef, useState } from 'react';
import { ActionCards, Button, Heading, Icon, Link, Row, RowNote, Stack, Widget, motionOff, usePerf, useStrings, type LoadAsk, type ActionCard, type TourAction } from '@kit';
import type { AnswersLine } from './askCard';
import strings from './strings.en.json';
import s from './arrival.module.css';

/** Paginated overview cards and optional first-task links for onboarding. */
export function Tour({ topics, next, page, onPage }: { topics: ActionCard[]; next: TourAction[]; page: number; onPage: (page: number) => void }) {
  const t = useStrings(strings);
  const [playing, setPlaying] = useState(false);
  const still = usePerf().on || motionOff();
  useEffect(() => {
    if (!playing || still) return;
    const timer = setTimeout(() => onPage(1 - page), 16000);
    return () => clearTimeout(timer);
  }, [playing, still, onPage, page]);
  const cards = topics.slice(page * 4, page * 4 + 4);
  return (
    <Stack gap={3}>
      {next.length > 0 && (
        <Stack gap={2}>
          <Heading>{t('next.title')}</Heading>
          <div data-load-next="" role="group" aria-label={t('next.label')}>
            <Row gap={4} wrap>
              {next.map((item) => (
                <Link key={item.id} href={item.href} variant="plain">
                  <Row gap={2}><Icon name={item.icon} size="sm" /><span>{item.label}</span>{item.description}<Icon name="arrow-right" size="sm" /></Row>
                </Link>
              ))}
            </Row>
          </div>
        </Stack>
      )}
      <Row justify="between" wrap>
        <Heading>{t('cards.label')}</Heading>
        <Row wrap>
          {!still && <Button size="sm" variant="ghost" icon={playing ? 'pause' : 'play'} onPress={() => setPlaying(!playing)}>{t(playing ? 'tour.pause' : 'tour.play')}</Button>}
          <Button size="sm" iconEnd={page ? 'arrow-left' : 'arrow-right'} onPress={() => { onPage(1 - page); setPlaying(false); }}>
            {t(page ? 'tour.previous' : 'tour.more')}
          </Button>
        </Row>
      </Row>
      <ActionCards label={t('cards.label')} cards={cards} equal />
    </Stack>
  );
}

function Question({ ask }: { ask: LoadAsk }) {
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
          <Heading id={title}>{ask.title}</Heading>
          {ask.hint && <div id={hint}><RowNote>{ask.hint}</RowNote></div>}
        </Stack>
        {ask.children?.({ title, hint: ask.hint ? hint : undefined })}
        <Row wrap>{ask.actions}</Row>
        <RowNote>{ask.note}</RowNote>
      </Stack>
    </div>
  );
}

/** Optional onboarding questions card and saved answers summary. */
export function Questions({ ask, answers }: { ask?: LoadAsk; answers?: AnswersLine }) {
  if (!ask && !answers) return null;
  return (
    <Widget size="l" fit tall>
      {ask && <Question ask={ask} />}
      {answers && (
        <div data-load-answers="">
          <Stack gap={3}>
            <Row justify="between" wrap><Heading>{answers.label}</Heading>{answers.edit}</Row>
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
    </Widget>
  );
}
