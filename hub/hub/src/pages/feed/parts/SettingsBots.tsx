// Questions a day: one line per Bot of the Feed, its name at the left and the control beside it, and which Bots are in it.
import { Outcome, Select, SettingRow, Stack, TextButton, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { useBots } from '../bots';
import { changes, refreshFeeds, useChange, type At } from '../data';
import { refusedOf } from '../parse';
import type { Attached, Feed } from '../types';
import { useSave, type Line } from '../useSave';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { BotsField, refusalWords } from './AboutFields';
import { BotSignIn } from './BotWaits';
import { ChangeOutcome } from './ChangeOutcome';

export function BotRows({ at, feed, line }: { at: At; feed: Feed; line: Line }) {
  const t = useStrings(strings);
  const { nameOf } = useBots(at);
  const attached = feed.attached ?? [];
  const save = useSave(feed, line, t('start.bots'), (e) => refusalWords(e, t));
  /** What was chosen last: a refusal takes it back from the boxes, and the same is asked for again after a sign-in. */
  const tried = useRef<string[]>([]);
  const set = (bots: string[]): void => {
    tried.current = bots;
    void save.set({ bots });
  };
  // Without a Bot, and with an agent that says nothing about their questions, the list is all there is.
  const [choosing, setChoosing] = useState(attached.length === 0);
  return (
    <SettingRow label={t(attached.length > 0 ? 'set.day' : 'start.bots')} {...(attached.length > 0 ? { help: t('set.day.always') } : {})} wide {...save.ended}>
      <Stack gap={2}>
        {attached.map((a) => <DayRow key={a.bot} feed={feed.id} name={nameOf(a.bot) ?? t('set.day.deleted')} row={a} />)}
        {choosing
          ? <><BotsField at={at} named={attached.length === 0} value={save.sent.bots ?? feed.bots} error={save.refused} onChange={set} /><BotSignIn at={at} error={save.refused} onAgain={() => set(tried.current)} /></>
          : <div><TextButton aria-expanded={false} onPress={() => setChoosing(true)}>{t('set.bots')}</TextButton></div>}
      </Stack>
    </SettingRow>
  );
}

const SAVED_MS = 2400;
const DAYS: readonly (number | null)[] = [0, 3, 10, null];
const dayId = (n: number | null): string => (n === null ? 'none' : String(n));

/** How many questions a day one Bot may put in. */
function DayRow({ feed, name, row }: { feed: string; name: string; row: Attached }) {
  const t = useStrings(strings);
  const change = useChange(changes.setBot);
  /** What was pressed, shown until the agent has answered; a refusal puts the old choice back. */
  const [asked, setAsked] = useState<number | null | undefined>(undefined);
  /** "Saved", for as long as the kit's rows show it. */
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => setDone(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [done]);
  // A number of its own is a choice as well, for this visit also after another one was pressed: one can go back to it.
  const [own] = useState(row.cardsDay);
  useEffect(() => { setAsked(undefined); }, [row.cardsDay]);
  const day = asked === undefined ? row.cardsDay : asked;
  const pick = async (id: string): Promise<void> => {
    const n = id === 'none' ? null : Number(id);
    if (n === row.cardsDay) return;
    setAsked(n);
    setDone(false);
    if ((await change.run({ feed, bot: row.bot, day: n })) === null) setAsked(undefined);
    else setDone(true);
  };
  const gone = change.outcome === 'failed' && refusedOf(change.error).code === 'bot_not_attached';
  // It was taken out elsewhere: the list says who is still in.
  useEffect(() => { if (gone) refreshFeeds(); }, [gone]);
  const all = [...new Set([...DAYS, own, day])].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return (
    <Stack gap={1}>
      <div className={s.dayRow}>
        <div className={s.dayName}>
          <div data-literal="">{name}</div>
          {/* Only what there is to say: nothing asked yet needs no line at every Bot. */}
          {day !== 0 && row.cardsToday > 0 && <div className={s.small}>{day === null ? t('set.day.some', { done: row.cardsToday }) : t('set.day.today', { done: row.cardsToday, count: day })}</div>}
        </div>
        <Select<string> letters={false} aria-label={t('set.day.of', { bot: name })} width="xs" options={all.map((n) => ({ value: dayId(n), label: n === 0 ? t('set.day.off') : n === null ? t('set.day.none') : t('set.day.count', { n }) }))} value={dayId(day)} isDisabled={change.running} onChange={(id) => void pick(id)} />
      </div>
      {day === 0 && <span className={s.small}>{t('set.day.offHelp')}</span>}
      {done && <Outcome outcome="done" doneText={t('set.saved')} />}
      {change.outcome && <ChangeOutcome change={change} words={gone ? t('set.day.gone', { bot: name }) : undefined} />}
    </Stack>
  );
}
