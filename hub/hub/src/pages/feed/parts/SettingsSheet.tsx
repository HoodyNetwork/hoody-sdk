// The settings of one Feed, a name at the left and its control beside it: what the Bots ask, who works and who pays, what the
// Feed is, and under More what is rarely needed. Everything counts at once: a choice at the press, words when one leaves their
// field (useSave.ts).
import { DangerConfirm, Disclosure, Drawer, NumberField, Select, SettingRow, Stack, Switch, TextButton, TextField, useStrings, type Option } from '@kit';
import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { useChecksOut } from '../checksOut';
import { changes, dropDeck, useChange, type At } from '../data';
import { refusedOf } from '../parse';
import type { Feed, LimitMode, Suggestions } from '../types';
import { useLine, useModelsNow, useSave, type Line, type ModelsNow } from '../useSave';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { FolderField, GOAL_MOST, NAME_MOST, ToneField, folderOf, refusalWords } from './AboutFields';
import { ChangeOutcome } from './ChangeOutcome';
import { Panel } from './Panel';
import { BotRows } from './SettingsBots';
import { ModelRows } from './SettingsModels';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import tips from './Tips.strings.en.json';

/** `begin.place`: the row Model. */
export const AT_MODEL = 'model';

export interface SettingsSheetProps {
  at: At;
  feed: Feed;
  /** Where it opens, when that is not its beginning. Another object: asked for again, also while Settings is open. */
  begin?: { place?: string | undefined } | undefined;
  /** In the right frame of a wide page, not over it. */
  inline?: boolean | undefined;
  onClose: () => void;
  /** The Feed is deleted. */
  onGone: () => void;
}

export function SettingsSheet({ at, feed, begin, inline, onClose, onGone }: SettingsSheetProps) {
  const t = useStrings(strings);
  const line = useLine();
  const models = useModelsNow(feed);
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const gone = (): void => {
    line.stop();
    dropDeck(at, feed.id);
    onGone();
  };
  const rows = { feed, line };
  // The same before the start: the start page only says these, and its Change leads here.
  const body = (
    <div>
      <Group>
        <BotRows at={at} {...rows} />
        <SuggestRow {...rows} />
        <ToneRow {...rows} />
      </Group>
      <Group><ModelRows {...rows} models={models} begin={begin?.place === AT_MODEL ? begin : null} /></Group>
      <Group>
        <WordsRow {...rows} field="name" />
        <WordsRow {...rows} field="goal" />
        <WordsRow {...rows} field="folder" at={at} />
      </Group>
      {/* A Feed that stands still at its limit was sent here for it. */}
      <div className={s.setMore}>
        <Disclosure title={t('set.more')} description={t('set.moreHelp')} defaultExpanded={feed.problem?.code === 'daily_limit'}>
          <div className={s.moreRows}>
            <Stack gap={4}>
              <LimitRow {...rows} />
              <ChecksRow {...rows} models={models} />
              <DeleteRow feed={feed} onGone={gone} />
            </Stack>
          </div>
        </Disclosure>
      </div>
    </div>
  );
  if (inline) return <Panel title={t('set.title')}>{body}</Panel>;
  return (
    <Drawer isOpen onOpenChange={(o) => { if (!o) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-settings" resizeKey="feed-settings" size="md" title={t('set.title')} subtitle={t('set.sub')}>
      {body}
    </Drawer>
  );
}

const Group = ({ children }: { children: ReactNode }) => <div className={s.setGroup} data-group=""><Stack gap={4}>{children}</Stack></div>;

interface RowProps {
  feed: Feed;
  line: Line;
}

function SuggestRow({ feed, line }: RowProps) {
  const t = useStrings(strings);
  const { same, of, enough } = feed.matchSmall;
  const save = useSave(feed, line, t('set.suggest'), (e) => {
    const { early } = refusedOf(e);
    return early ? t('set.suggest.early', early) : undefined;
  });
  const on = feed.settings.suggestions === 'by_itself';
  const compared = of > 0 ? t('learned.same', { same, of }) : '';
  // Switched on while too few answers were like the person's: it is on and rests, it is not off.
  const itself = enough ? t('set.suggest.itselfHelp') : on ? t('set.suggest.rests') : t('set.suggest.itselfLater');
  const says: Record<Suggestions, string> = { when_asked: '', every_card: t('set.suggest.everyHelp'), by_itself: [itself, compared].filter(Boolean).join(' ') };
  const options: Option<Suggestions>[] = [
    { value: 'when_asked', label: t('set.suggest.asked') },
    { value: 'every_card', label: t('set.suggest.every'), description: says.every_card },
    { value: 'by_itself', label: t('set.suggest.itself'), isDisabled: !enough && !on, description: says.by_itself },
  ];
  const value = save.sent.suggestions ?? feed.settings.suggestions ?? undefined;
  return (
    <SettingRow label={t('set.suggest')} wide {...save.ended}>
      <Select aria-label={t('set.suggest')} width="full" descriptionSlots options={options} value={value} {...(value && says[value] ? { description: says[value] } : {})} onChange={(suggestions) => { if (suggestions !== value) void save.set({ suggestions }); }} />
    </SettingRow>
  );
}

function ToneRow({ feed, line }: RowProps) {
  const t = useStrings(strings);
  const tip = useStrings(tips);
  const save = useSave(feed, line, t('start.tone'));
  const value = save.sent.tone ?? feed.settings.tone;
  return <SettingRow label={t('start.tone')} info={tip('tone')} wide {...save.ended}><ToneField value={value} onChange={(tone) => { if (tone !== value) void save.set({ tone }); }} /></SettingRow>;
}

const LABEL = { name: 'start.name', goal: 'start.goal', folder: 'start.folder' } as const;

/** One of the three that are written. It is saved when one leaves the field, also by closing Settings or by another tab. */
function WordsRow({ feed, line, field, at }: RowProps & ({ field: 'name' | 'goal'; at?: undefined } | { field: 'folder'; at: At })) {
  const t = useStrings(strings);
  const label = t(LABEL[field]);
  const tried = useRef('');
  const save = useSave(feed, line, label, (e) => [t('set.notTaken', { value: tried.current }), refusalWords(e, t)].filter(Boolean).join(' '));
  const stored = feed[field];
  /** null: nothing is being written, the Feed's own words stand there. */
  const [typed, setTyped] = useState<string | null>(null);
  const written = useRef<string | null>(null);
  /** What stood there before the first letter. The same again is no change, whatever another device has saved since. */
  const began = useRef('');
  const write = (v: string | null): void => {
    if (written.current === null) began.current = save.sent[field] ?? stored;
    written.current = v;
    setTyped(v);
  };
  const commit = (): void => {
    const v = written.current;
    if (v === null) return;
    const next = field === 'folder' ? folderOf(v) : v.trim();
    write(null);
    // A Feed has a name and a goal: an empty field gets its words back. A folder can be left empty.
    if (next === began.current || next === (save.sent[field] ?? stored) || (next === '' && field !== 'folder')) return;
    tried.current = next;
    void save.set({ [field]: next });
  };
  const leave = useRef(commit);
  useEffect(() => { leave.current = commit; });
  useEffect(() => () => leave.current(), []);
  const value = typed ?? save.sent[field] ?? stored;
  const onBlur = (e: FocusEvent<HTMLDivElement>): void => { if (!e.currentTarget.contains(e.relatedTarget)) commit(); };
  return (
    <SettingRow label={label} wide {...save.ended}>
      {field === 'folder'
        ? <FolderField at={at} aria-label={label} description={t('start.folderHelp')} width="full" value={value} onChange={(v, how) => { write(v); if (how !== 'typed') commit(); }} onCommit={commit} />
        : (
          <div onBlur={onBlur}>
            {field === 'name'
              ? <TextField aria-label={label} width="full" value={value} onChange={write} onEnter={commit} maxLength={NAME_MOST} />
              : <TextField aria-label={label} width="full" value={value} onChange={write} maxLength={GOAL_MOST} multiline rows={2} />}
          </div>
        )}
    </SettingRow>
  );
}

function LimitRow({ feed, line }: RowProps) {
  const t = useStrings(strings);
  const save = useSave(feed, line, t('set.limit'));
  const stored = feed.settings.limitUsd;
  const [amount, setAmount] = useState(stored || 0.5);
  // Changed elsewhere: the field shows what counts.
  useEffect(() => { if (stored) setAmount(stored); }, [stored]);
  const options: Option<LimitMode>[] = [
    { value: 'auto', label: t('set.limit.auto'), description: t('set.limit.autoHelp') },
    { value: 'off', label: t('set.limit.off') },
    { value: 'amount', label: t('set.limit.amount') },
  ];
  const value = save.sent.limit ?? feed.settings.limit ?? undefined;
  const send = async (usd: number): Promise<void> => {
    // The agent takes only an amount above zero.
    if (Number.isFinite(usd) && usd > 0 && !(await save.set({ limit: 'amount', limitUsd: usd })) && stored) setAmount(stored);
  };
  return (
    <SettingRow label={t('set.limit')} wide {...save.ended}>
      <Stack gap={3}>
        <Select aria-label={t('set.limit')} width="full" descriptionSlots options={options} value={value} {...(value === 'auto' ? { description: t('set.limit.autoHelp') } : {})} onChange={(limit) => { if (limit !== value) void (limit === 'amount' ? send(amount) : save.set({ limit })); }} />
        {value === 'amount' && <NumberField label={t('set.limitUsd')} value={amount} minValue={0.01} step={0.01} onChange={(v) => { setAmount(v); void send(v); }} width="sm" />}
      </Stack>
    </SettingRow>
  );
}

function ChecksRow({ feed, line, models: { now, send } }: RowProps & { models: ModelsNow }) {
  const t = useStrings(strings);
  const save = useSave(feed, line, t('set.checks'));
  const out = useChecksOut(feed, t);
  if (!now) return null;
  return (
    <SettingRow label={t('set.checks')} help={now.checks && out ? `${t('set.checksHelp')} ${out.text}` : t('set.checksHelp')} wide {...save.ended}>
      <Switch label="" aria-label={t('set.checks')} isSelected={now.checks} onChange={(checks) => send(save, { ...now, checks })} />
    </SettingRow>
  );
}

function DeleteRow({ feed, onGone }: { feed: Feed; onGone: () => void }) {
  const t = useStrings(strings);
  const remove = useChange(changes.remove);
  const [asking, setAsking] = useState(false);
  const go = async (): Promise<void> => { if ((await remove.run(feed.id)) !== null) onGone(); };
  return (
    <SettingRow label={t('set.deleteDo')} help={t('set.deleteHelp')} tone="danger" wide>
      <TextButton tone="danger" onPress={() => setAsking(true)}>{t('set.deletePress')}</TextButton>
      <DangerConfirm
        isOpen={asking}
        onOpenChange={setAsking}
        overlayId="feed-delete"
        title={t('set.deleteTitle', { name: feed.name })}
        body={t('set.deleteHelp')}
        confirmText={feed.name}
        confirmLabel={t('set.deleteDo')}
        busy={remove.running}
        outcomeDetail={remove.outcome ? <ChangeOutcome change={remove} /> : undefined}
        onConfirm={() => void go()}
      />
    </SettingRow>
  );
}
