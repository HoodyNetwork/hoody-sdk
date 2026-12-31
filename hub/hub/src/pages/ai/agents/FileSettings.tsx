// The settings an agent keeps only in its file (frontmatter.ts), each on its own row of one group: its value, whether
// it comes from the file or is the default, and an Edit that opens the row's editor in place. The Hub checks the typed
// value before anything is sent; a save writes the whole file with that one line changed, checked against the revision
// the file was read at (source.ts), sent once.
//   - conflict: the file changed since it was read. Nothing was written; the rows then show the file as it is now.
//   - a lost answer may have saved: nothing is sent again, every row waits, and Check again reads the file back. Only a
//     file that holds the sent text settles it. Stop tracking (asked first) sends nothing and shows the file as last read.
//   - While the host's file editor holds a draft or an unconfirmed save (`blocked`), no row offers Edit; while a row holds
//     a typed value or a save out or unconfirmed, the host locks the file editor: one writer of the file at a time.
//   - A save out or of unknown outcome outlives the rows: its attempt is kept per agent and place (account, project,
//     computer, realm) for the page's life, so leaving the agent and coming back still shows it, and the rows and the
//     file editor keep waiting until it is proved or the person stops tracking it. Its answer is told only to the rows
//     on screen then; a page left meanwhile is never touched.
import { ActionLink } from '../auto/actionLink';
import { capture, useCurrentComputer } from '@core';
import { Band, Code, ConfirmDialog, Row, SettingGroup, SettingRow, SettingSwitch, SubSection, Tag, TextButton, TextField, formatNumber, levelRefused, useStrings, type OutcomeLike, type SectionState } from '@kit';
import { Choose as Select } from '../place/Choose';
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ROUNDS_DEFAULT, ROUNDS_MAX, ROUNDS_MIN, effective, reviewValues, writeMember, type MemberRead, type MemberValue, type ReviewMember } from './autoReview';
import {
  COMPACTION_MAX, COMPACTION_MIN, FILE_KEYS, MAX_PARALLEL_LIMIT, MAX_STEPS_LIMIT, PARALLEL_AUTO, PARALLEL_OFF, REPLY_JSON, TEMPERATURE_MAX,
  checkInput, fileValues, writeKey, type FileKey, type FileValue, type InputProblem,
} from './frontmatter';
import { idText, nameOfSpec } from '../logic';
import { ReviewModel, type ModelMember, type PickRefusal } from './ReviewModel';
import { ReviewThink, type LevelMember } from './ReviewThink';
import { createSourceStore, type SourceStore } from './source';
import { agentSourceApi, type SourceApi } from './sourceApi';
import strings from './FileSettings.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

export interface AgentFileSettingsProps {
  modelWindow?: { member: ModelMember | null; pick: (member: ModelMember | null) => void };
  /** The agent's name (its file's stem). */
  name: string;
  /** Hoody owns the agent's file: the rows are read-only. */
  productOwned: boolean;
  /** Another editor of this file on the page holds a draft or an unconfirmed save: no row offers Edit. */
  blocked?: boolean;
  /** A setting was saved: the host reads again whatever shows the file. */
  onSaved?: () => void;
  /** Told whenever the rows hold something another writer of the file must not write over: a row's typed value, or a
   *  save running or of unknown outcome (the host's other writers of the file wait); false when it closes. */
  onHeldChange?: (held: boolean) => void;
  /** Requests; tests give their own. */
  api?: Pick<SourceApi, 'get' | 'put'>;
  /** The realm the file is read and written in (default: the context's). Under All realms the page names the computer's own
   *  (aiRealm.ts): the context's is then 'all', which these one-realm calls refuse unsent. */
  realm?: string;
}

const READY: SectionState = { kind: 'ready' };

/** The rows of each group: the model and turn settings, then how the agent's helpers run (a group of its own). */
const MODEL_KEYS: readonly FileKey[] = ['temperature', 'response_format', 'max_steps_per_turn', 'compaction_max_tokens', 'ask_timeout'];
const HELPER_KEYS: readonly FileKey[] = ['parallel_helpers', 'max_parallel_helpers'];
/** The automatic-review rows that choose a model, and the round counts offered. */
const MODEL_MEMBERS: readonly ModelMember[] = ['reviewer_model', 'verifier_model'];
/** How hard each of them thinks, in a row right under it. */
const LEVEL_OF: Record<ModelMember, LevelMember> = { reviewer_model: 'reviewer_effort', verifier_model: 'verifier_effort' };
const ROUND_CHOICES: readonly number[] = Array.from({ length: ROUNDS_MAX - ROUNDS_MIN + 1 }, (_, i) => ROUNDS_MIN + i);

/** A row: a file-only setting's line, or one member of the automatic-review line. */
type RowKey = FileKey | ReviewMember;

/** The outcome of the last save, on the row it was made from. */
type Said = { key: RowKey; out: OutcomeLike; detail: string };

/** One agent's row saves in one place: the store that sends and checks them, the row the save out or unsure was made from,
 *  and the rows on screen now (null while none are), which alone hear a save's answer. */
interface Attempt { store: SourceStore; row: RowKey | null; host: { said(s: Said): void; saved(): void } | null }
const attempts = new Map<string, Attempt>();
/** Tests: forgets every kept attempt. */
export function resetFileSettingAttempts(): void { attempts.clear(); }
const holds = (s: SourceStore): boolean => { const p = s.view().save; return p === 'saving' || p === 'unsure'; };
/** The place an attempt is kept for; null without a computer or a realm. */
const scopeOf = (at: ReturnType<typeof capture>, realm: string | undefined, name: string): string | null => {
  const p = at.target?.project?.id, k = at.target?.container?.id, r = realm ?? at.realm;
  return p && k && r ? [at.account ?? '', p, k, r, name].join('\u0000') : null;
};
/** Whether a save of this agent's rows is out or unconfirmed. The fold over the rows opens for it: in the terminal a closed
 *  fold builds nothing, so the rows could not say it themselves (onHeldChange). */
export function fileSettingHeld(at: ReturnType<typeof capture>, realm: string | undefined, name: string): boolean {
  const key = scopeOf(at, realm, name);
  const kept = key === null ? undefined : attempts.get(key);
  return kept !== undefined && holds(kept.store);
}

/** A field's limits as said in a problem, numbers in the Hub's language (read when shown, never at module load). The
 *  example is what the person would type, so it stays unformatted. */
function boundsOf(key: FileKey): { min: string; max: string; example: string } {
  switch (key) {
    case 'temperature': return { min: formatNumber(0), max: formatNumber(TEMPERATURE_MAX), example: '0.7' };
    case 'max_steps_per_turn': return { min: formatNumber(1), max: formatNumber(MAX_STEPS_LIMIT), example: '50' };
    case 'compaction_max_tokens': return { min: formatNumber(COMPACTION_MIN), max: formatNumber(COMPACTION_MAX), example: '131072' };
    case 'max_parallel_helpers': return { min: formatNumber(0), max: formatNumber(MAX_PARALLEL_LIMIT), example: '4' };
    default: return { min: '', max: '', example: '' };
  }
}

function problemWords(t: T, key: FileKey, why: InputProblem): string {
  switch (why) {
    case 'notNumber':
      return t('bad.notNumber', { example: boundsOf(key).example });
    case 'notWhole':
      return t('bad.notWhole');
    case 'tooLow':
      return t('bad.tooLow', { min: key === 'ask_timeout' ? t('ask_timeout.min') : boundsOf(key).min });
    case 'tooHigh':
      return t('bad.tooHigh', { max: key === 'ask_timeout' ? t('ask_timeout.max') : boundsOf(key).max });
    case 'notDuration':
      return t('bad.notDuration');
    case 'notChoice':
      return t('bad.notChoice');
  }
}

function stateWord(t: T, v: FileValue): string {
  switch (v.state) {
    case 'default':
      return t('state.default');
    case 'set':
      return t('state.set');
    case 'ignored':
      return t('state.ignored');
    case 'twice':
      return t('state.twice');
  }
}

export function AgentFileSettings({ modelWindow, name, productOwned, blocked = false, onSaved, onHeldChange, api: given, realm }: AgentFileSettingsProps) {
  const t = useStrings(strings);
  const computer = useCurrentComputer();
  // The place the rows opened in. With no computer there is no place to keep an attempt for: the rows keep their own.
  const [opened] = useState(() => capture(computer));
  const scope = useMemo(() => scopeOf(opened, realm, name), [opened, realm, name]);
  // Every call goes to that place, never to the computer shown at the call: a Check again after a switch reads the file the save went to.
  // (The realm stays the given one, or the context's at the call, as before: only the computer was ever taken from the wrong place.)
  const api = useMemo(() => given ?? agentSourceApi(name, { ...(opened.target ? { target: opened.target } : {}), ...(realm ? { realm } : {}) }), [given, name, realm, opened]);
  const attempt = useMemo<Attempt>(() => {
    const own = (): Attempt => ({ store: createSourceStore({ api }), row: null, host: null });
    // Requests a test gives belong to that test's rows alone.
    if (scope === null || given) return own();
    let a = attempts.get(scope);
    if (!a) { a = own(); attempts.set(scope, a); }
    return a;
  }, [api, scope, given]);
  const store = attempt.store;
  const view = useSyncExternalStore(store.subscribe, store.view, store.view);
  useEffect(() => {
    // A kept save out or of unknown outcome stays as it is (its answer still lands in the store); anything else is read fresh.
    if (!holds(store)) store.reset();
    void store.load();
    return () => { if (!holds(store)) store.reset(); };
  }, [store]);

  const [said, setSaid] = useState<Said | null>(null);
  const savedCb = useRef(onSaved);
  savedCb.current = onSaved;
  useEffect(() => {
    const host = { said: setSaid, saved: () => savedCb.current?.() };
    attempt.host = host;
    return () => { if (attempt.host === host) attempt.host = null; };
  }, [attempt]);
  // What each open editor holds (a key with no entry shows the file's value).
  const [drafts, setDrafts] = useState<Partial<Record<RowKey, string>>>({});
  const setDraft = (key: RowKey, text: string | null) => setDrafts((d) => { const n = { ...d }; if (text === null) delete n[key]; else n[key] = text; return n; });
  const [stopAsk, setStopAsk] = useState(false);
  // The row whose editor sent the running save: it keeps its editor until the save has settled and the editor closed.
  const [busyKey, setBusyKey] = useState<RowKey | null>(null);
  // The review model whose chooser is open.
  const [localModel, setLocalModel] = useState<ModelMember | null>(null);
  const setPicking = modelWindow?.pick ?? setLocalModel;

  const held = view.save === 'saving' || view.save === 'unsure';
  // A typed value counts too: the file editor writing the file meanwhile would close the row and drop it.
  const holding = held || Object.keys(drafts).length > 0;
  const heldCb = useRef(onHeldChange);
  heldCb.current = onHeldChange;
  useEffect(() => { heldCb.current?.(holding); }, [holding]);
  useEffect(() => () => heldCb.current?.(false), []);

  const read = useMemo(() => (view.base === null ? null : fileValues(view.base)), [view.base]);
  const review = useMemo(() => (view.base === null ? null : reviewValues(view.base)), [view.base]);
  // Whether a save may go out now: a file read, no save running or unsure, nothing behind, nobody else writing.
  const free = (v: ReturnType<typeof store.view>): v is typeof v & { base: string } =>
    v.base !== null && (v.save === 'idle' || v.save === 'saved' || v.save === 'refused') && !v.stale && !blocked && !productOwned;

  // Sends the file as `content` (one line changed), once, at the revision it was read at; `row` is the row that hears the answer.
  // False when nothing was written; a save of unknown outcome is not that.
  const send = async (row: RowKey, content: string): Promise<boolean> => {
    setSaid(null);
    setBusyKey(row);
    attempt.row = row;
    store.setDraft(content);
    await store.save();
    const now = store.view();
    // An unsure save keeps its row; any other answer ends the attempt.
    if (now.save !== 'unsure') attempt.row = null;
    if (now.save === 'saved') {
      attempt.host?.said({ key: row, out: { kind: 'done' }, detail: t('saved') });
      attempt.host?.saved();
    } else if (now.save === 'conflict') {
      // Nothing was written. Their file replaces what the rows show (the draft was this one line).
      await store.reload();
      const after = store.view();
      attempt.host?.said({ key: row, out: { kind: 'failed' }, detail: after.save === 'conflict' || after.stale ? t('conflict.unread') : t('conflict') });
    } else if (now.save === 'refused') {
      const r = now.refusal;
      if (now.base !== null) store.setDraft(now.base);
      attempt.host?.said({ key: row, out: { kind: r?.unsent ? 'not_sent' : 'failed' }, detail: r?.unsent ? t('refused.unsent') : r?.level ? levelRefused(r.level) : t('refused', { code: r?.code || String(r?.status ?? 0) }) });
    } else if (now.save !== 'unsure' && now.base !== null && now.dirty) {
      // Never sent (the page moved under the call): the line edit is dropped.
      store.setDraft(now.base);
      attempt.host?.said({ key: row, out: { kind: 'not_sent' }, detail: t('refused.unsent') });
    }
    return now.save === 'saved' || now.save === 'unsure';
  };

  const save = async (key: FileKey): Promise<boolean> => {
    const text = drafts[key];
    // Only what the person typed or chose is saved: an editor opened and left as it was changes nothing.
    if (text === undefined) return true;
    const checked = checkInput(key, text);
    const v = store.view();
    if (!checked.ok || !free(v)) return false;
    const next = writeKey(v.base, key, checked.value);
    if (!next.ok) { setSaid({ key, out: { kind: 'failed' }, detail: t('cannot') }); return false; }
    return next.content === v.base || send(key, next.content);
  };

  // One member of the automatic-review line: the switch, a model pick, the rounds.
  const saveMember = async (member: ReviewMember, value: MemberValue | null): Promise<boolean> => {
    const v = store.view();
    if (!free(v)) return false;
    const next = writeMember(v.base, member, value);
    if (!next.ok) { setSaid({ key: member, out: { kind: 'failed' }, detail: t('cannot') }); return false; }
    if (next.content === v.base) return true;
    try { return await send(member, next.content); } finally { setTimeout(() => setBusyKey((k) => (k === member ? null : k)), 0); }
  };

  // A row's open editor: what was typed goes only once it is written (or may have been). Refused, or changed elsewhere
  // meanwhile, it stays in the open editor (a rejected save keeps it open) beside what the row says about it.
  const fromEditor = async (key: RowKey, saving: Promise<boolean>): Promise<void> => {
    if (!(await saving)) throw new Error('nothing was written');
    setDraft(key, null);
  };

  // A model pick the chooser did not let through: nothing was sent.
  const refusedPick = (member: ModelMember, spec: string, why: PickRefusal) =>
    setSaid({ key: member, out: { kind: 'not_sent' }, detail: why === 'unread' ? t('review.pick.unread') : t('review.pick.cannot', { model: nameOfSpec(spec) }) });

  const check = async (): Promise<boolean> => {
    // Only a save still of unknown outcome is checked: an earlier Check again (a kept toast) after it settled does nothing.
    if (store.view().save !== 'unsure') return false;
    await store.check();
    const now = store.view();
    if (now.save !== 'saved') return false;
    const key = attempt.row;
    attempt.row = null;
    if (key) attempt.host?.said({ key, out: { kind: 'done' }, detail: t('saved') });
    attempt.host?.saved();
    return true;
  };

  const stop = () => {
    setStopAsk(false);
    store.abandon();
    const now = store.view();
    if (now.save !== 'unsure') attempt.row = null;
    // The one-line edit is dropped: the rows show the file as last read.
    if (now.save === 'idle' && now.base !== null && now.dirty) store.setDraft(now.base);
  };

  if (view.load === 'gone') return <Band size="table" /* noDetails: the agent is no longer listed; nothing failed */>{t('gone')}</Band>;
  // The read's states are the kit's (a skeleton while it reads, its error with Try again when it failed).
  const state: SectionState | undefined =
    view.load === 'failed' ? { kind: 'failed', error: view.loadError, onRetry: () => void store.load(), busy: view.reading } : !read ? { kind: 'loading', rows: FILE_KEYS.length } : undefined;
  if (state || !read) return <SubSection title={t('title')} state={state} />;
  if (!read.ok) return <SubSection title={t('title')} state={READY}><Band size="table" /* noDetails: the file was read; it has no settings block */>{t('noBlock')}</Band></SubSection>;

  const unsure = view.save === 'unsure';
  const seen = view.checked === 'same' ? t('unsure.same') : view.checked === 'changed' ? t('unsure.changed') : view.checked === 'failed' ? t('unsure.failed') : view.checked === 'gone' ? t('unsure.gone') : null;
  // The rows may be behind the file (a conflict whose re-read failed): no edit until Reload has read it.
  const behind = view.stale || view.save === 'conflict';
  const canEdit = !productOwned && !blocked && !held && !view.reading && !behind;
  const note = productOwned ? t('owned') : blocked ? t('blocked') : view.path === null ? t('newCopy') : null;

  // One file-only setting's row: its value, where it comes from, and its editor.
  const fileRow = (key: FileKey) => {
    const v = read.values[key];
    const was = v.state === 'set' ? v.raw : '';
    const typed = drafts[key];
    const checked = checkInput(key, typed ?? was);
    const next = typed !== undefined && checked.ok && view.base !== null ? writeKey(view.base, key, checked.value) : null;
    const changed = !!next && next.ok && next.content !== view.base;
    const mine = unsure && attempt.row === key;
    const outcome: OutcomeLike | undefined = mine ? { kind: 'pending' } : said?.key === key ? said.out : undefined;
    const detail = mine ? `${t('unsure')}${seen ? ` ${seen}` : ''}` : said?.key === key ? said.detail : undefined;
    // The value the agent uses: the file's when it can use it, else the default (a key listed twice shows none).
    const value =
      v.state === 'twice' ? null
      : v.state !== 'set' ? t(`${key}.default`)
      : key === 'response_format' ? t('response_format.json')
      : key === 'temperature' ? t('temperature.value', { n: formatNumber(Number(v.raw)) })
      : key === 'max_steps_per_turn' ? t('max_steps_per_turn.value', { n: formatNumber(Number(v.raw)), count: Number(v.raw) })
      : key === 'compaction_max_tokens' ? t('compaction_max_tokens.value', { n: formatNumber(Number(v.raw)) })
      : key === 'parallel_helpers' ? (v.raw === PARALLEL_OFF ? t('parallel_helpers.off') : t('parallel_helpers.auto'))
      : key === 'max_parallel_helpers' ? (Number(v.raw) === 0 ? t('max_parallel_helpers.none') : t('max_parallel_helpers.value', { n: formatNumber(Number(v.raw)) }))
      : t('ask_timeout.value', { time: v.raw });
    const odd = v.state === 'ignored' || v.state === 'twice';
    return (
      <SettingRow
        key={key}
        label={t(`${key}.label`)}
        help={t(`${key}.help`)}
        outcome={outcome}
        // noDetails: the store keeps only the outcome and the agent's code; the sentence says what it means.
        detail={detail}
        onCheck={mine ? check : undefined}
        reveal={(canEdit || busyKey === key) && v.state !== 'twice' ? {
          label: t('edit'),
          canSave: changed,
          // The editor closes on the save's answer; only after that does the row stop keeping it.
          onSave: () => fromEditor(key, save(key)).finally(() => { setTimeout(() => setBusyKey((k) => (k === key ? null : k)), 0); }),
          onCancel: () => setDraft(key, null),
          editor: key === 'response_format' ? (
            <Select<string>
              label={t('response_format.field')}
              options={[{ value: 'default', label: t('response_format.default') }, { value: REPLY_JSON, label: t('response_format.json') }]}
              value={typed !== undefined ? (typed === '' ? 'default' : typed) : v.state === 'set' ? REPLY_JSON : 'default'}
              isDisabled={view.save === 'saving'}
              onChange={(c) => setDraft(key, c === 'default' ? '' : c)}
            />
          ) : key === 'parallel_helpers' ? (
            <Select<string>
              label={t('parallel_helpers.field')}
              options={[{ value: PARALLEL_AUTO, label: t('parallel_helpers.auto') }, { value: PARALLEL_OFF, label: t('parallel_helpers.off') }]}
              value={(typed ?? was) === PARALLEL_OFF ? PARALLEL_OFF : PARALLEL_AUTO}
              isDisabled={view.save === 'saving'}
              // At the same time is the agent's default: it keeps a line that already says auto, else it is no line.
              onChange={(c) => setDraft(key, c === PARALLEL_OFF ? PARALLEL_OFF : was === PARALLEL_AUTO ? PARALLEL_AUTO : '')}
            />
          ) : (
            <TextField
              label={t(`${key}.field`)}
              value={typed ?? was}
              isDisabled={view.save === 'saving'}
              onChange={(x) => setDraft(key, x)}
              errorMessage={typed !== undefined && !checked.ok ? problemWords(t, key, checked.why) : undefined}
              mono
            />
          ),
        } : undefined}
      >
        {value}{value !== null && ' '}
        <Tag tone={odd ? 'warn' : 'neutral'} {...(odd ? { tip: v.state === 'twice' ? t('twice') : t('ignored') } : {})}>{stateWord(t, v)}</Tag>
      </SettingRow>
    );
  };

  // The automatic-review rows: the outcome of a row's own save, its words, and Check again while it is unsure.
  const rowMine = (row: RowKey) => unsure && attempt.row === row;
  const rowOutcome = (row: RowKey): OutcomeLike | undefined => (rowMine(row) ? { kind: 'pending' } : said?.key === row ? said.out : undefined);
  const rowDetail = (row: RowKey) => (rowMine(row) ? `${t('unsure')}${seen ? ` ${seen}` : ''}` : said?.key === row ? said.detail : undefined);
  const rowCheck = (row: RowKey) => (rowMine(row) ? check : undefined);
  const stateTag = (r: MemberRead) => {
    const odd = r.state === 'ignored' || r.state === 'twice';
    const word = r.state === 'default' ? t('state.default') : r.state === 'set' ? t('state.set') : r.state === 'ignored' ? t('state.ignored') : t('state.twice');
    return <Tag tone={odd ? 'warn' : 'neutral'} {...(odd ? { tip: r.state === 'twice' ? t('review.twice') : t('ignored') } : {})}>{word}</Tag>;
  };
  const members = review && review.ok ? review.members : null;
  const requested = modelWindow ? modelWindow.member : localModel;
  const picking = requested && members && canEdit && members[requested].state !== 'twice' ? requested : null;
  // While the switch's own save is out or unsure, it shows what was sent; otherwise what the file says.
  const sentRead = held && attempt.row === 'enabled' ? reviewValues(view.draft) : null;
  const enabledRead = sentRead && sentRead.ok ? sentRead.members.enabled : members?.enabled;
  const modelRow = (m: ModelMember) => {
    const r = members![m];
    // The model the agent uses ('' = Automatic): a member set twice shows the one it takes, and offers no change.
    const spec = String(effective(r, m));
    return (
      <SettingRow
        label={t(`review.${m}.label`)}
        help={t(`review.${m}.help`)}
        outcome={rowOutcome(m)}
        // noDetails: the store keeps only the outcome and the agent's code; the sentence says what it means.
        detail={rowDetail(m)}
        onCheck={rowCheck(m)}
      >
        <Row gap={2} align="center" wrap>
          <ReviewModel
            member={m} name={name} value={spec} target={computer} realm={realm ?? capture(computer).realm ?? null}
            isOpen={picking === m} onOpenChange={(open) => setPicking(open ? m : null)} isDisabled={!canEdit || r.state === 'twice' || (busyKey === m && view.save === 'saving')}
            onPick={(to, model) => void saveMember(to, model)} onRefused={refusedPick}
          />
          {stateTag(r)}
        </Row>
      </SettingRow>
    );
  };
  // Its thinking level, where the computer is known and its agent has the setting (ReviewThink).
  const levelRow = (m: ModelMember) => {
    const key = LEVEL_OF[m], r = members![key];
    const outcome = rowOutcome(key), detail = rowDetail(key), onCheck = rowCheck(key);
    return opened.target && (
      <ReviewThink
        member={key}
        read={r}
        spec={String(effective(members![m], m))}
        target={opened.target}
        of={t(`review.${m}.label`)}
        // noDetails: the store keeps only the outcome and the agent's code; the sentence says what it means.
        ended={{ ...(outcome ? { outcome } : {}), ...(detail ? { detail } : {}), ...(onCheck ? { onCheck } : {}) }}
        isDisabled={!canEdit || r.state === 'twice'}
        onPick={(to, level) => void saveMember(to, level)}
      />
    );
  };
  const rounds = members?.max_rounds;
  const roundsTyped = drafts.max_rounds;
  const roundsNext = roundsTyped !== undefined && view.base !== null ? writeMember(view.base, 'max_rounds', roundsTyped === '' ? null : Number(roundsTyped)) : null;
  const roundsChanged = !!roundsNext && roundsNext.ok && roundsNext.content !== view.base;
  const roundsShown = rounds ? Number(effective(rounds, 'max_rounds')) : ROUNDS_DEFAULT;

  return (
    <SubSection title={t('title')} state={READY}>
      {behind ? (
        <Band tone="warn" size="table" /* noDetails: nothing was written; the file only has to be read again */ actions={<TextButton onPress={() => void store.reload()} isDisabled={view.reading}>{t('reload')}</TextButton>}>{t('conflict.unread')}</Band>
      ) : note ? (
        <Band size="table" /* noDetails: a note on what can be edited here, nothing failed */>{note}</Band>
      ) : null}
      <SettingGroup label={t('group', { name })}>{MODEL_KEYS.map(fileRow)}</SettingGroup>
      <SettingGroup title={t('helpers.title')} label={t('helpers.group', { name })}>{HELPER_KEYS.map(fileRow)}</SettingGroup>
      {members && rounds && enabledRead && (
        <SettingGroup title={t('review.title')} label={t('review.group', { name })}>
          <SettingSwitch
            label={t('review.enabled.label')}
            // A value the agent skips, or a key set twice, is said in the help: a switch row has no value cell for a tag.
            help={enabledRead.state === 'ignored' ? t('review.enabled.ignored') : enabledRead.state === 'twice' ? t('review.twice') : t('review.enabled.help')}
            isSelected={effective(enabledRead, 'enabled') === true}
            onChange={(on) => void saveMember('enabled', on)}
            isDisabled={!canEdit || members.enabled.state === 'twice'}
            outcome={rowOutcome('enabled')}
            // noDetails: the store keeps only the outcome and the agent's code; the sentence says what it means.
            detail={rowDetail('enabled')}
            onCheck={rowCheck('enabled')}
          />
          {MODEL_MEMBERS.map((m) => <Fragment key={m}>{modelRow(m)}{levelRow(m)}</Fragment>)}
          <SettingRow
            label={t('review.max_rounds.label')}
            help={t('review.max_rounds.help')}
            outcome={rowOutcome('max_rounds')}
            // noDetails: the store keeps only the outcome and the agent's code; the sentence says what it means.
            detail={rowDetail('max_rounds')}
            onCheck={rowCheck('max_rounds')}
            reveal={(canEdit || busyKey === 'max_rounds') && rounds.state !== 'twice' ? {
              label: t('edit'),
              canSave: roundsChanged,
              onSave: () => { const text = drafts.max_rounds; return text === undefined ? undefined : fromEditor('max_rounds', saveMember('max_rounds', text === '' ? null : Number(text))); },
              onCancel: () => setDraft('max_rounds', null),
              editor: (
                <Select<string>
                  label={t('review.max_rounds.field')}
                  options={[
                    { value: '', label: t('review.max_rounds.byDefault', { n: formatNumber(ROUNDS_DEFAULT) }) },
                    ...ROUND_CHOICES.map((n) => ({ value: String(n), label: t('review.max_rounds.value', { n: formatNumber(n), count: n }) })),
                  ]}
                  value={roundsTyped ?? (rounds.state === 'set' ? String(rounds.value) : '')}
                  isDisabled={view.save === 'saving'}
                  onChange={(c) => setDraft('max_rounds', c)}
                />
              ),
            } : undefined}
          >
            {t('review.max_rounds.value', { n: formatNumber(roundsShown), count: roundsShown })}{' '}
            {stateTag(rounds)}
          </SettingRow>
        </SettingGroup>
      )}
      {unsure && <TextButton onPress={() => setStopAsk(true)} isDisabled={view.reading}>{t('stop')}</TextButton>}
      {modelWindow && <ActionLink prefix="settings-" review={(what) => {
        if (what === 'stop' && unsure && !view.reading) setStopAsk(true);
      }} />}
      <ConfirmDialog sign="ai"
        overlayId="ai-agent-file-setting-stop"
        isOpen={stopAsk}
        onOpenChange={setStopAsk}
        tone="danger"
        title={t('stop.title')}
        body={t('stop.body')}
        confirmLabel={t('stop.confirm')}
        onConfirm={stop}
      />
    </SubSection>
  );
}
