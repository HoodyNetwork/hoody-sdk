// The question card of the onboarding page: one question at a time in the page's question block (Learning.tsx), with kit
// choice controls, or, once they are all answered (or the computer runs), the folded answers with Edit: one short row
// per question that has a stored answer or skip, so the person sees everything they told us. A single choice
// is a radio group; several is a check group that says its limit in words. Next sends the picks and Skip a skip; both
// show the next question at once.
import { Button, Checkbox, CheckboxGroup, Icon, RadioGroup, Row, hubLocale, useStrings, type IconName } from '@kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Asking } from './ask';
import { canPick, pick, type Question } from './questions';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const goalIcons: Readonly<Record<string, IconName>> = {
  ai_agents: 'ai', browser: 'globe', learn: 'guide', files: 'files',
  host_app: 'programs', dev_env: 'terminal', automation: 'schedules', other: 'plus',
};

type Key = keyof typeof strings;
// The words of a question are looked up by its key and version: questions.ts lists only those this file holds.
const word = (t: T, q: Question, part: string): string => t(`q.${q.key}.v${q.version}.${part}` as Key);

/** One row of the folded answers: the question's short name and what is stored for it (`quiet`: a skip). */
export interface AnswerRow {
  label: string;
  value: string;
  quiet?: boolean;
}

/** The folded block: one row per question with a stored answer or skip, or (with no rows) its one line. */
export interface AnswersLine {
  label: string;
  value: string;
  rows?: readonly AnswerRow[];
  edit: ReactNode;
}

/** A question asked while the person waits: one at a time, never in the way of the page's buttons. */
export interface AskBlock {
  /** The question block's accessible name ("A few questions"). */
  label: string;
  /** Where the person is ("Question 1 of 4"). */
  place: string;
  /** The question, as the block's heading. */
  title: string;
  /** One short line under the question (how many may be picked). */
  hint: string | undefined;
  /** The choices: one kit choice control (RadioGroup, CheckboxGroup), named by the heading's id and described by the
   *  hint's (aria-labelledby, aria-describedby). */
  children: (ids: { title: string; hint: string | undefined }) => ReactNode;
  /** The block's buttons (Next, Skip). */
  actions: ReactNode;
  /** One quiet line under the buttons (what happens to the answers). */
  note: ReactNode;
  /** The block was opened by the person (Edit): its question takes the focus when it appears, so a keyboard user is
   *  not left on a button that went away. */
  focusTitle: boolean;
  /** The focus came into the block (a keyboard user on a choice or a button): the page treats the question as in
   *  progress, so nothing folds it away from under the focus. */
  onFocusIn: () => void;
}

/** Picks as one short list in the Hub's language: separated in every language (a unit list joins Chinese picks with
 *  nothing between them), with no "and" in English. */
export function joinPicks(picks: readonly string[], locale: string): string {
  return new Intl.ListFormat(locale, { style: 'narrow', type: 'conjunction' }).format(picks);
}

/** A question's stored picks in its words, in the order the page shows its options; none unless it is answered. */
function picksOf(asking: Pick<Asking, 'saved'>, q: Question, t: T): string[] {
  const row = asking.saved.get(q.key);
  return row?.state === 'answered' ? q.options.filter((o) => row.options.includes(o)).map((o) => word(t, q, `o.${o}`)) : [];
}

/** The folded answers' rows, in the order the questions are asked: each question with a stored row the page can name,
 *  by its short name, with its picks or Skipped. A question with nothing stored (or picks this page has no words for)
 *  has no row: the block never claims an answer it cannot show. null while no question is answered: then the one line
 *  says it (answersValue). */
export function answerRows(asking: Pick<Asking, 'questions' | 'saved'>, t: T): AnswerRow[] | null {
  const locale = hubLocale();
  const rows: AnswerRow[] = [];
  for (const q of asking.questions) {
    const state = asking.saved.get(q.key)?.state;
    const picks = picksOf(asking, q, t);
    if (picks.length > 0) rows.push({ label: word(t, q, 'short'), value: joinPicks(picks, locale) });
    else if (state === 'skipped') rows.push({ label: word(t, q, 'short'), value: t('ask.rowSkipped'), quiet: true });
  }
  return rows.some((r) => !r.quiet) ? rows : null;
}

/** The one line of the folded answers when no question is answered: Skipped when every question is skipped, else that
 *  the questions can still be answered. (Once one is answered the block shows answerRows instead.) */
export function answersValue(asking: Pick<Asking, 'questions' | 'saved'>, t: T): string {
  // Every question the page asks is skipped (one the API does not serve is not asked, so it is not left to answer).
  const allSkipped = asking.questions.length > 0 && asking.questions.every((q) => asking.saved.get(q.key)?.state === 'skipped');
  return allSkipped ? t('ask.skipped') : t('ask.incomplete');
}

/**
 * The page's question block for what is asked now, the folded answers, or neither.
 * `accent`: Next is the page's accent button; false once the page has its own (Open my computer), so there is one.
 */
export function useAskBlock(asking: Asking & { total: number }, o: { accent: boolean }): { ask?: AskBlock; answers?: AnswersLine } {
  const t = useStrings(strings);
  const { question: q } = asking;
  // The picks belong to one question (and one pass of Edit): another question starts from what it has stored.
  const [held, setHeld] = useState<{ key: string; mode: string; picked: readonly string[] }>({ key: '', mode: '', picked: [] });
  const picked = q && held.key === q.key && held.mode === asking.mode ? held.picked : asking.prefill;
  const forget = () => setHeld({ key: '', mode: '', picked: [] });
  // Edit's own press opens the questions with the focus on the first one (the block takes it).
  const [opened, setOpened] = useState(false);
  // The person folds the questions themselves (Close, or Next / Skip on the last one) while the focus was in them: it
  // goes to Edit, never to the page's top. The fold Ready makes on its own moves no focus (the person may be reading).
  const editButton = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const was = useRef(asking.mode);
  // The focus stays on the pressed button, in the block: the question shown after it is in progress too (a focus
  // event does not come again for a button that keeps it).
  const own = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    pressed.current = true;
    f(...a);
    asking.touch();
  };
  useEffect(() => {
    const from = was.current;
    const theirs = pressed.current;
    was.current = asking.mode;
    // One press, one change: the next question (or the fold) it caused uses it up.
    pressed.current = false;
    if (!theirs || asking.mode !== 'summary' || (from !== 'ask' && from !== 'edit')) return;
    // The button's own document (no page global: a terminal has none); no button, nothing to focus.
    const doc = editButton.current?.ownerDocument;
    if (!doc) return;
    const lost = !doc.activeElement || doc.activeElement === doc.body;
    if (lost) editButton.current?.focus();
  }, [asking.mode, q?.key]);

  if (asking.mode === 'summary') {
    const rows = answerRows(asking, t);
    return {
      answers: {
        label: t('ask.summary'),
        value: answersValue(asking, t),
        ...(rows ? { rows } : {}),
        edit: (
          <Button
            ref={editButton}
            icon="pen"
            variant="secondary"
            size="sm"
            chip={false}
            onPress={() => {
              // A draft that Close left behind is not brought back: Edit opens on what is stored.
              forget();
              setOpened(true);
              asking.edit();
            }}
          >
            {t('ask.edit')}
          </Button>
        ),
      },
    };
  }
  if (!q) return {};

  const set = (next: readonly string[]) => {
    asking.touch();
    setHeld({ key: q.key, mode: asking.mode, picked: next });
  };
  const none = picked.length === 0;
  return {
    ask: {
      label: t('ask.label'),
      place: t('ask.place', { n: asking.at, total: asking.total }),
      title: word(t, q, 'title'),
      hint: q.max === 1 ? undefined : q.max < q.options.length ? picked.length ? t('ask.selected', { picked: picked.length, max: q.max }) : t('ask.upTo', { max: q.max }) : t('ask.any'),
      children: (ids) =>
        q.max === 1 ? (
          <RadioGroup variant="cards" aria-labelledby={ids.title} options={q.options.map((x) => ({ value: x, label: word(t, q, `o.${x}`) }))} value={picked[0]} onChange={(v) => set([v])} />
        ) : (
          <CheckboxGroup variant="cards" columns={2} aria-labelledby={ids.title} aria-describedby={ids.hint} value={[...picked]} onChange={(next) => set(pick(q, picked, next))}>
            {q.options.map((x) => (
              <Checkbox
                key={x}
                value={x}
                label={
                  q.key === 'first_goal' && goalIcons[x] ? (
                    <Row gap={2} align="center">
                      <Icon name={goalIcons[x]} size="sm" />
                      <span>{word(t, q, `o.${x}`)}</span>
                    </Row>
                  ) : (
                    word(t, q, `o.${x}`)
                  )
                }
                isDisabled={!canPick(q, picked, x)}
              />
            ))}
          </CheckboxGroup>
        ),
      actions: (
        <>
          <Button iconEnd="arrow-right" variant={o.accent ? 'primary' : 'secondary'} size="sm" onPress={own(() => asking.answer(picked))} isDisabled={none || asking.busy} disabledReason={none ? t('ask.pickFirst') : undefined}>
            {t('ask.next')}
          </Button>
          <Button variant="ghost" size="sm" onPress={own(asking.skip)} isDisabled={asking.busy}>
            {t('ask.skip')}
          </Button>
          {asking.mode === 'edit' ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={own(() => {
                forget();
                asking.close();
              })}
            >
              {t('ask.close')}
            </Button>
          ) : null}
        </>
      ),
      note: t('ask.note'),
      focusTitle: asking.mode === 'edit' && opened,
      // Focus in the question is a question in progress, as a pick is: Ready leaves it open until its Next or Skip.
      onFocusIn: asking.touch,
    },
  };
}
