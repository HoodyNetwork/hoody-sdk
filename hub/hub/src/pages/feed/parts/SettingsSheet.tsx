// The settings of one Feed, a name at the left and its control beside it: what the Bots ask, who works and who pays, what the
// Feed is, and under More what is rarely needed. Everything counts at once: a choice at the press, words when one leaves their
// field (useSave.ts).
import { ConfirmDialog, Disclosure, Drawer, FormSection, NumberField, Select, SettingRow, Stack, Switch, TextButton, TextField, showToast, useDrawerParam, useStrings, useWindow, type MenuEntry, type Option, type Translate } from '@kit';
import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { useChecksOut } from '../checksOut';
import { changes, dropDeck, spotOf, useChange, useNewFeeds, type At } from '../data';
import { begunNow, keepBegun } from '../keep';
import { beginPrefix, isWritten, takeTyped } from '../own';
import type { Feed, LimitMode } from '../types';
import { useLine, useModelsNow, useSave, type Line, type ModelsNow } from '../useSave';
import { botWorks } from '../words';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { FolderField, GOAL_MOST, NAME_MOST, ToneField, folderOf, nameOf, refusalWords } from './AboutFields';
import { ChangeOutcome } from './ChangeOutcome';
import { OffRow } from './OffRow';
import first from './First.strings.en.json';
import { Panel } from './Panel';
import { BotRows } from './SettingsBots';
import { ModelRows, readersLine } from './SettingsModels';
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
  onGone: FeedGone;
}

export function SettingsSheet({ at, feed, begin, inline, onClose, onGone }: SettingsSheetProps) {
  const t = useStrings(strings);
  const line = useLine();
  const models = useModelsNow(feed);
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const [deleting, setDeleting] = useWindow(`feed-remove.${feed.id}.${spotOf(at)}`);
  const rows = { feed, line };
  // The same before the start: the start page only says these, and its Change leads here.
  const body = (
    <div>
      <FormSection title={t('set.questions')}>
        <BotRows at={at} {...rows} />
        <ToneRow {...rows} />
      </FormSection>
      <FormSection title={t('set.models')} description={t('set.modelHelp')}>
        <ModelRows {...rows} models={models} begin={begin?.place === AT_MODEL ? begin : null} />
      </FormSection>
      <FormSection title={t('top.label')}>
        <WordsRow {...rows} field="name" />
        <WordsRow {...rows} field="goal" />
        <WordsRow {...rows} field="folder" at={at} />
      </FormSection>
      {/* A Feed that stands still at its limit was sent here for it. */}
      <div className={s.setMore}>
        <Disclosure title={t('set.more')} description={t('set.moreHelp')} defaultExpanded={feed.problem?.code === 'daily_limit'}>
          <div className={s.moreRows}>
            <Stack gap={4}>
              <LimitRow {...rows} />
              <ChecksRow {...rows} models={models} />
              <SettingRow label={t('set.deleteDo')} help={goneHelp(feed, 'set.deleteHelp', t)} tone="danger" wide>
                <TextButton tone="danger" onPress={() => setDeleting(true)}>{t('set.deletePress')}</TextButton>
              </SettingRow>
              <OffRow at={at} />
            </Stack>
          </div>
        </Disclosure>
      </div>
      {deleting && <FeedDialog at={at} feed={feed} action="delete" onClose={() => setDeleting(false)} onGone={(target, restart) => { line.stop(); onGone(target, restart); }} />}
    </div>
  );
  if (inline) return <Panel title={t('set.title')}>{body}</Panel>;
  return (
    <Drawer sign="feed" isOpen onOpenChange={(o) => { if (!o) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-settings" resizeKey="feed-settings" size="md" title={t('set.title')} subtitle={t('set.sub')}>
      {body}
    </Drawer>
  );
}

interface RowProps {
  feed: Feed;
  line: Line;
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
        ? <FolderField at={at} aria-label={label} description={t(botWorks(feed) ? 'start.folderHelpWorks' : 'start.folderHelp')} width="full" value={value} onChange={(v, how) => { write(v); if (how !== 'typed') commit(); }} onCommit={commit} />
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

/** What goes with the Feed, and that a Bot at work is not stopped by it. */
const goneHelp = (feed: Feed, key: 'set.deleteHelp' | 'set.restartHelp', t: Translate<typeof strings>): string => (botWorks(feed) ? `${t(key)} ${t('set.goneWorks')}` : t(key));

/** The least a Feed's daily limit can be, in dollars. */
const LEAST_USD = 0.01;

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
    // The agent takes only an amount above zero; one below a cent stays in its field, which says so.
    if (Number.isFinite(usd) && usd >= LEAST_USD && !(await save.set({ limit: 'amount', limitUsd: usd })) && stored) setAmount(stored);
  };
  return (
    <SettingRow label={t('set.limit')} {...(botWorks(feed) ? { help: t('set.limitBots') } : {})} wide {...save.ended}>
      <Stack gap={3}>
        <Select letters={false} aria-label={t('set.limit')} width="full" descriptionSlots options={options} value={value} {...(value === 'auto' ? { description: t('set.limit.autoHelp') } : {})} onChange={(limit) => { if (limit !== value) void (limit === 'amount' ? send(amount) : save.set({ limit })); }} />
        {value === 'amount' && <NumberField label={t('set.limitUsd')} description={t('set.limitUsdHelp')} value={amount} minValue={LEAST_USD} step={0.01} onChange={(v) => { setAmount(v); void send(v); }} width="sm" />}
      </Stack>
    </SettingRow>
  );
}

function ChecksRow({ feed, line, models: { now, send } }: RowProps & { models: ModelsNow }) {
  const t = useStrings(strings);
  const save = useSave(feed, line, t('set.checks'));
  const out = useChecksOut(feed, t);
  if (!now) return null;
  // Switched off, Hoody AI leaves the sentence about who reads the notes.
  const help = [t('set.checksHelp'), now.checks && out ? out.text : '', readersLine(now, t)].filter(Boolean).join(' ');
  return (
    <SettingRow label={t('set.checks')} help={help} wide {...save.ended}>
      <Switch label="" aria-label={t('set.checks')} isSelected={now.checks} onChange={(checks) => send(save, { ...now, checks })} />
    </SettingRow>
  );
}

export type FeedGone = (feed: Feed, restart: boolean) => void;
type Action = 'rename' | 'restart' | 'delete';

/** Undo restores the open field as well as the answers, even if its tab was closed. */
export function useBegunActions(at: At) {
  const t = useStrings(strings);
  const tf = useStrings(first);
  const begun = useNewFeeds();
  const clear = (bot: string, reopen?: () => void): void => {
    const where = { key: at.key, computer: at.target.container.id, bot };
    const prefix = beginPrefix(at.key, bot);
    // Read now, not at the last drawing: a restart can finish after the answers changed in another tab.
    const said = begunNow(where);
    const restore = takeTyped(prefix);
    // Nothing answered and nothing written: nothing is gone, so nothing says so.
    if (!said.length && !restore) return;
    if (said.length) keepBegun(where, []);
    showToast({
      title: tf('cleared', { name: said[0] ? nameOf(said[0].text) : t('top.newFeed') }), tone: 'info',
      action: {
        label: t('card.undo'),
        onAction: () => {
          // Answered or written anew since: that stays, and the old answers don't come over it.
          if (begunNow(where).length > 0 || isWritten(prefix)) return;
          restore?.();
          if (said.length) keepBegun(where, said);
          reopen?.();
        },
      },
    });
  };
  return { begun, clear };
}

/** A context menu can belong to a tab other than the one on screen. */
export function useFeedMenu(at: At, onGone: FeedGone, feeds: readonly Feed[]) {
  const t = useStrings(strings);
  const [win, show, close] = useDrawerParam('win');
  // A tab can name a different Feed from the one on screen. A recreated Feed can reuse an id, and so can one on another
  // computer or in another realm: the address names both, so Back never asks it there.
  const address = (feed: Feed, action: Action) => `feed-${action}.${feed.id}.${spotOf(at)}`;
  const actions: Action[] = ['rename', 'restart', 'delete'];
  const target = feeds.find((f) => actions.some((a) => address(f, a) === win));
  const action = target && actions.find((a) => address(target, a) === win);
  const rows = (feed: Feed): MenuEntry[] => [
    { id: 'rename', label: t('set.rename'), icon: 'pen', onAction: () => show(address(feed, 'rename')) },
    { id: 'restart', label: t('set.restart'), icon: 'reload', onAction: () => show(address(feed, 'restart')) },
    { id: 'delete', label: t('set.deleteDo'), icon: 'trash', tone: 'danger', opens: true, onAction: () => show(address(feed, 'delete')) },
  ];
  const dialog = target && action && <FeedDialog key={win} at={at} feed={target} action={action} onClose={close} onGone={onGone} />;
  return { rows, dialog };
}

interface FeedDialogProps {
  at: At;
  feed: Feed;
  action: Action;
  onClose: () => void;
  onGone: FeedGone;
}

function FeedDialog({ at, feed, action, onClose, onGone }: FeedDialogProps) {
  const t = useStrings(strings);
  const update = useChange(changes.update);
  const remove = useChange(changes.remove);
  const [created] = useState(feed.createdAt);
  const [name, setName] = useState(feed.name);
  const rename = action === 'rename';
  const restart = action === 'restart';
  const change = rename ? update : remove;
  const disabled = change.outcome === 'pending' || (rename && (!name.trim() || name.trim() === feed.name));
  const done = (): void => {
    if (!rename) {
      dropDeck(at, feed);
      onGone(feed, restart);
    } else onClose();
  };
  const confirm = async (): Promise<void> => {
    if (change.running || disabled || created !== feed.createdAt) return;
    const answer = rename ? await update.run({ feed: feed.id, edit: { name: name.trim() } }) : await remove.run(feed.id);
    if (answer !== null) done();
  };
  const check = async (): Promise<boolean> => {
    const proved = await change.check();
    if (proved && change.attempt > 0) done();
    return proved;
  };
  if (created !== feed.createdAt) return null;
  return (
    <ConfirmDialog
      sign="feed"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      overlayId="feed-menu-dialog"
      title={rename ? t('set.rename') : t(restart ? 'set.restartTitle' : 'set.deleteTitle', { name: feed.name })}
      why={rename ? t('set.renameHelp') : undefined}
      body={rename ? undefined : goneHelp(feed, restart ? 'set.restartHelp' : 'set.deleteHelp', t)}
      tone={rename ? 'default' : 'danger'}
      confirmLabel={t(rename ? 'set.save' : restart ? 'set.over' : 'set.deleteDo')}
      confirmDisabled={disabled}
      busy={change.running}
      onConfirm={() => void confirm()}
    >
      {(rename || change.outcome) && (
        <>
          {rename && (
            <TextField
              label={t('start.name')}
              value={name}
              onChange={(v) => setName(v.slice(0, NAME_MOST))}
              maxLength={NAME_MOST}
              isDisabled={change.running || change.outcome === 'pending'}
              // The one field of a question that was just opened to write in it.
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
            />
          )}
          <ChangeOutcome change={{ ...change, check }} words={rename ? refusalWords(change.error, t) : undefined} />
        </>
      )}
    </ConfirmDialog>
  );
}
