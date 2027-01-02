// Chat apps, Settings: the agent's settings of one chat app (the five main controls, then All settings by group) and of one chat.
// Values start from what the agent reports as effective; a change is held in a draft until Save sends it as one change, and a
// lost answer holds the form. The agent validates; the form checks only a number's range and a value's shape before a send.
import { key, has, emptyDraft, draftDirty, draftSendable, draftAfterSave, useRefusal, withRefusal } from './ChatSettings.pure';
import type { Key } from './ChatSettings.pure';
export { emptyDraft, draftDirty, draftSendable, draftAfterSave, useRefusal, withRefusal } from './ChatSettings.pure';
export type { SettingsDraft } from './ChatSettings.pure';
import type { SettingsDraft } from './ChatSettings.pure';
import { LeaveGuard, AnatomySection, Band, Button, CHAT_SLOTS, ChatNames, markChatApps, Checkbox, CheckboxGroup, ConfirmDialog, Dialog, Disclosure, SignText, Outcome, OutcomeBanner, Select, RowNote, SettingGroup, SettingRow, NumberTextField, Switch, TextButton, TextField, useStrings, type OutcomeLike } from '@kit';
import { hostEnv } from '@core';
import { Fragment, useEffect, useId, useState, type ReactNode } from 'react';
import { SetRow, SetRows } from '../../../kit/calm';
import calmWords from './ChatSettings.strings.en.json';
import {
  SETTING_GROUPS,
  allSettingRows,
  effectiveOf,
  enumFor,
  homeChatOptions,
  maxFor,
  parseSetting,
  reportedRows,
  settingDiffers,
  settingRows,
  sourceOf,
  unreported,
  type SettingRow as SettingRowDef,
  type SettingScope,
  type SettingsView,
} from '../chatSettings';
import type { Change, Channel, ChannelChange, ChannelHome, ChannelKind, ChannelSettings, ChannelVars, ChatRow } from '../data';
import strings from '../strings.en.json';
import openWords from './ChatOpen.strings.en.json';
import groupWords from './GroupClosed.strings.en.json';
import paging from './apps/pages.module.css';
import s from './pane.module.css';
import { withBotFather } from './botFather';

type ChangeT = Change<ChannelChange, ChannelVars>;

/** The refusals the agent says by their code alone, as the reason the page has a sentence for. */
const BY_CODE: Readonly<Record<string, string>> = { channel_identity_changed: 'binding_changed', channel_identity_in_use: 'in_use', channel_exists: 'in_use' };

/** The banner of a chat app change the agent refused: what happened, and which setting and why when the agent said. */
export function ChangeFailed({ change, adding = false, actions }: { change: ChangeT; /** The change connects a new chat app. */ adding?: boolean; /** The button for what the refusal says to do. */ actions?: React.ReactNode }) {
  const t = useStrings(strings);
  const refusal = useRefusal();
  if (change.outcome !== 'failed') return null;
  // The agent has one code for every full list (apps, people): only while connecting is it the number of chat apps.
  const reason = change.code === 'channels_exhausted' && adding ? 'most' : BY_CODE[change.code ?? ''];
  const line = refusal(reason ? { reason } : change.details);
  return <OutcomeBanner kind="failed" title={t('chan.failed')} body={line === undefined ? undefined : <ChatNames text={markChatApps(line)} />} {...(actions ? { actions } : {})} />;
}

/** A code press (Issue, Cancel) that was refused before it was sent: the code was hidden at the press, and it may still work. */
export interface RefusedPress {
  kind: 'issue' | 'cancel';
  code: string | undefined;
}

/** The line for a refused press: what was not sent and why, in the kit's words for a refusal, without the failure wording. */
export function PressRefused({ refused, onHide }: { refused: RefusedPress | null; onHide: () => void }) {
  const t = useStrings(strings);
  if (!refused) return null;
  return <OutcomeBanner kind="not_sent" title={t(refused.kind === 'cancel' ? 'chan.press.cancelNotSent' : 'chan.press.issueNotSent')} error={{ outcome: 'not_sent', code: refused.code }} attempt={refused} onDismiss={onHide} />;
}

/** The refusal line on a failed outcome's line in a dialog, with each chat app it names carrying its mark (rule 19). */
export function refusalDetail(o: OutcomeLike | undefined, line: string | undefined): React.ReactNode {
  return o && o.kind === 'failed' && line ? <ChatNames text={markChatApps(line)} /> : undefined;
}

/** Closing a dialog that holds a draft asks first. */
export function DiscardAsk({ isOpen, onOpenChange, onDiscard }: { isOpen: boolean; onOpenChange: (o: boolean) => void; onDiscard: () => void }) {
  const t = useStrings(strings);
  return <ConfirmDialog sign="chat" overlayId="bots-chat-settings-discard" isOpen={isOpen} onOpenChange={onOpenChange} title={t('set.discardAsk.title')} body={t('set.discardAsk.body')} confirmLabel={t('set.discardAsk.go')} tone="danger" onConfirm={onDiscard} />;
}

const text = (v: unknown): string => (Array.isArray(v) ? v.join('\n') : v === null || v === undefined ? '' : String(v));

interface FormProps {
  scope: SettingScope;
  kind: ChannelKind | '';
  view: SettingsView;
  rows: readonly SettingRowDef[];
  /** The notes the agent attached to a setting; shown beside it. */
  notes?: readonly { code: string; field: string }[];
  /** Chats that may be the home chat. */
  chats?: readonly ChatRow[];
  /** The home chat in force, as the agent states it: the automatic one names its chat in the home chat's "none chosen" choice. */
  home?: ChannelHome | undefined;
  /** Channel.feed. */
  feed?: Channel['feed'];
  draft: SettingsDraft;
  onDraft: (next: SettingsDraft) => void;
  disabled: boolean;
  /** One group per setting group, each under its name. */
  grouped?: boolean;
  /** Each setting is one closed row, its name and its value; a press opens it. A group is such a row too. */
  calm?: boolean;
  /** Rows of a settings page (kit SettingsForm): a list stands open under its name, a field with long choices too; the reset button
   *  alone says that a value was set here; and what the agent notes stands under the rows, over the whole width. */
  paged?: boolean;
}

/** A choice longer than this does not fit beside its name. */
const LONG_CHOICE = 22;

/** The updates about a task's own course; every other one says that something went wrong. */
const TASK_PUSH: ReadonlySet<string> = new Set(['report', 'gate', 'gone', 'stop', 'waiter']);
const pushParts = (all: readonly string[]) => [
  { part: 'tasks' as const, values: all.filter((x) => TASK_PUSH.has(x)) },
  { part: 'wrong' as const, values: all.filter((x) => !TASK_PUSH.has(x)) },
];

interface OpenedProps {
  label: ReactNode;
  help?: ReactNode;
  reset?: { shown: boolean; label: string; onPress: () => void };
  children: (ids: { nameId: string; helpId: string | undefined }) => ReactNode;
  'data-chat-field'?: string;
}

/** A setting inside its opened row: the row has said its name, so here it only names the control. */
function Opened({ label, help, reset, children, ...rest }: OpenedProps) {
  const nameId = useId(), helpId = useId();
  return (
    <div className={s.formStack} {...rest}>
      <span id={nameId} hidden>{label}</span>
      {children({ nameId, helpId: help ? helpId : undefined })}
      {help && <span id={helpId}><RowNote>{help}</RowNote></span>}
      {reset?.shown && <div><TextButton onPress={reset.onPress}>{reset.label}</TextButton></div>}
    </div>
  );
}

/** Notes that say how a setting works out, not that something is wrong: their band is neutral. */
const INFO_NOTES: ReadonlySet<string> = new Set(['home_chat_default']);

export function SettingsForm({ scope, kind, view, rows: all, notes = [], chats = [], home, feed, draft, onDraft, disabled, grouped, calm = false, paged = false }: FormProps) {
  const t = useStrings(strings);
  const c = useStrings(calmWords);
  const Row = calm ? Opened : SettingRow;
  const o = useStrings(openWords);
  const g = useStrings(groupWords);
  const [group, setGroup] = useState('all');
  const rows = reportedRows(all, view);
  const homeIds = homeChatOptions(chats).map((c) => c.id);
  const word = (r: SettingRowDef, v: unknown): string => {
    if (v === true) return t('set.on');
    if (v === false) return t('set.off');
    if (v === null || v === undefined) return '';
    const k = `set.v.${r.name}.${String(v)}`;
    return has(k) ? t(key(k)) : String(v);
  };
  // `text` is what was typed into a text field: kept in the draft so a refused value stays on screen while the draft's edits
  // hold only what was accepted.
  const setEdit = (r: SettingRowDef, value: unknown, bad: boolean, text?: string) => {
    const edits = { ...draft.edits };
    if (bad || !settingDiffers(view, r.name, value)) delete edits[r.name];
    else edits[r.name] = value;
    const refused = draft.bad.filter((n) => n !== r.name);
    // Typed text stays as typed while the field is being edited, even where it parses to what the agent reports (a separator after
    // the only ID, say, must not vanish under the cursor). It is shown only while it is an outstanding edit, a refused value or
    // still reads as the agent's value (see `shown` below), so a refresh of that value is never hidden behind old text.
    const raw = { ...draft.raw };
    if (text === undefined) delete raw[r.name];
    else raw[r.name] = text;
    onDraft({ edits, bad: bad ? [...refused, r.name] : refused, raw, shown: bad ? draft.shown : draft.shown.filter((n) => n !== r.name) });
  };
  const take = (r: SettingRowDef, raw: unknown, text?: string) => {
    const p = parseSetting(r, kind, raw, homeIds);
    setEdit(r, p.ok ? p.value : undefined, !p.ok, text);
  };
  const current = (r: SettingRowDef): unknown => (r.name in draft.edits ? draft.edits[r.name] : effectiveOf(view, r.name));

  /** A closed row's answer. */
  const says = (r: SettingRowDef): string => {
    const v = current(r);
    if (draft.bad.includes(r.name)) return draft.raw[r.name] || t('set.none');
    if (r.kind === 'set') return t('set.push.summary', { on: Array.isArray(v) ? v.length : 0, total: (r.values ?? []).length });
    if (r.kind === 'ids') return Array.isArray(v) && v.length > 0 ? c('entries', { count: v.length }) : t('set.none');
    if (r.kind === 'int' && v === 0 && r.zeroOff) return t('set.off');
    if (r.kind === 'chat') {
      const id = typeof v === 'string' && v !== '' ? v : home?.source === 'owner_dm' ? home.chatId : undefined;
      const chat = chats.find((x) => x.id === id);
      return chat ? chat.title || chat.platformChat || t('chan.chat.noTitle') : t('set.none');
    }
    return (Array.isArray(v) ? v.map((x) => word(r, x)).join(', ') : word(r, v)) || (r.name in draft.edits ? t('set.willDefault') : t('set.none'));
  };
  const notedOf = (r: SettingRowDef) => notes.filter((n) => n.field === r.name && has(`set.note.${n.code}`));
  /** Direct messages or groups open to anyone, in force or just picked: what that lets a stranger do. Said once: with both open,
   *  under direct messages, the row above. */
  const opens = (r: SettingRowDef): boolean =>
    current(r) === 'open' && (r.name === 'dm_policy' || (r.name === 'group_mode' && !rows.some((x) => x.name === 'dm_policy' && current(x) === 'open')));
  const notesOf = (r: SettingRowDef): ReactNode => {
    const noted = notedOf(r);
    return noted.length === 0 ? undefined : (
      <>
        {noted.map((n, i) => (
          <Fragment key={n.code}>
            {i > 0 && ' '}
            {withBotFather(t(key(`set.note.${n.code}`), CHAT_SLOTS), (p) => <ChatNames text={p} />)}
          </Fragment>
        ))}
      </>
    );
  };

  const row = (r: SettingRowDef) => {
    const name = t(key(`set.n.${r.name}`));
    // A setting of one chat app only names that app: its name carries the app's logo before it, and the control is named by the row.
    const app = r.only;
    const label = app === null ? name : <SignText sign={{ icon: app }}>{name}</SignText>;
    const v = current(r);
    const edited = r.name in draft.edits;
    const refused = draft.bad.includes(r.name) && draft.shown.includes(r.name);
    const source = sourceOf(view, r.name);
    // What the agent noted about this setting is a warning about its one field: the band attached under the control.
    // Under a closed row it stands outside, where it is seen without opening the row (`line`).
    const noted = notedOf(r);
    const open = !calm && !paged && opens(r);
    const warn = calm || paged ? undefined : notesOf(r);
    // Under its name, over the whole width. Only a page has such rows. A choice with long words stands there only where the page is
    // too narrow to have it beside its name (apps/pages.module.css).
    const long = r.kind === 'enum' && enumFor(r, kind).some((x) => word(r, x).length > LONG_CHOICE);
    const below = paged && (r.kind === 'set' || r.kind === 'ids' || long) ? { below: true, 'data-chat-field': long ? 'choice' : 'below' } : {};
    if (r.place === 'ro') {
      return (
        <Row key={r.name} label={label} help={t(r.name === 'shared_identity' ? 'set.readOnly' : 'set.readOnlyCli')}>
          {(ids) => (
            <Band tone="warn" /* noDetails: what the agent notes about this setting; no request was refused */ attach={<TextField aria-labelledby={ids.nameId} aria-describedby={ids.helpId} value={Array.isArray(v) ? v.map((x) => word(r, x)).join(', ') || t('set.none') : word(r, v)} isReadOnly />}>
              {warn}
            </Band>
          )}
        </Row>
      );
    }
    // Where the value comes from: plain words at the start of the row's help, under its name like every other help line.
    const from =
      edited && draft.edits[r.name] === null
        ? t('set.willDefault')
        // "Use the default" under a value says that it was set here; without it the value is the default.
        : (calm || paged) && source !== 'bot' ? undefined : source === 'bot'
          ? t('set.from.bot')
          : source === 'channel'
            ? t('set.from.channel')
            : source === 'chat'
              ? t('set.from.chat')
              : source === 'default'
                ? t('set.from.default')
                : undefined;
    // The way back to the default for a value set at this scope: the row's reset cell.
    const reset = { shown: source === scope && !edited && !disabled, label: t('set.reset'), onPress: () => setEdit(r, null, false) };
    const restart = r.restart ? t('set.restart') : undefined;
    const about = from !== undefined && restart !== undefined ? `${from} \u00b7 ${restart}` : (from ?? restart);
    // What the name alone does not say stands first: where the setting applies.
    const where = has(`set.h.${r.name}`) ? t(key(`set.h.${r.name}`)) : undefined;
    const baseHelp = where !== undefined && about !== undefined ? `${where} ${about}` : (where ?? about);
    const helpWithWarn =
      baseHelp === undefined && warn === undefined ? undefined : (
        <>
          {baseHelp}
          {baseHelp !== undefined && warn !== undefined && ' · '}
          {warn}
        </>
      );
    if (r.kind === 'bool') {
      // What the agent notes about the setting is a warn band attached to the switch, read with it.
      return (
        <Row
          key={r.name}
          label={label}
          help={baseHelp}
          data-chat-field=""
          reset={reset}
        >
          {(ids) => (
            <Band tone="warn" /* noDetails: what the agent notes about this setting; no request was refused */ attach={<Switch labelledBy={ids.nameId} aria-describedby={ids.helpId} isSelected={v === true} isDisabled={disabled} onChange={(on) => take(r, on)} />}>
              {warn}
            </Band>
          )}
        </Row>
      );
    }
    if (r.kind === 'enum') {
      // Letting a group in is not letting its members in: they stay unanswered, and nothing in the group says so.
      const known = feed !== 'shut' && r.name === 'group_mode' && (v === 'owner_approves' || v === 'allowlist') ? g('who.choice') : undefined;
      return (
        <Row key={r.name} label={label} help={known === undefined ? baseHelp : <>{baseHelp !== undefined && <>{baseHelp} · </>}{known}</>} data-chat-field="" reset={reset} {...below}>
          {(ids) => (
            <Band tone="warn" /* noDetails: what the agent notes about this setting; no request was refused */ attach={<Select aria-label={name} aria-describedby={ids.helpId} value={typeof v === 'string' ? v : undefined} isDisabled={disabled} options={enumFor(r, kind).map((x) => ({ value: x, label: word(r, x) }))} onChange={(x) => take(r, x)} />}>
              {open ? <>{o('warn')} {warn}</> : warn}
            </Band>
          )}
        </Row>
      );
    }
    if (r.kind === 'chat') {
      // No home chosen while the agent names an automatic one (the owner's direct message): that choice says where updates go.
      const auto = home?.source === 'owner_dm' ? chats.find((c) => c.id === home.chatId) : undefined;
      const none = auto ? t('set.home.auto', { chat: auto.title || auto.platformChat || t('chan.chat.noTitle') }) : t('set.home.none');
      // The one chosen stays in the list, also where it takes no updates now (muted, or a Feed keeps the Bot out of it).
      const able = homeChatOptions(chats), chosen = chats.find((c) => c.id === v && !able.includes(c));
      const options = [{ value: '', label: none }, ...(chosen ? [...able, chosen] : able).map((c) => ({ value: c.id, label: c.title || c.platformChat || t('chan.chat.noTitle') }))];
      // An informational note (the automatic home) is neutral; anything else the agent notes (updates not delivered) is a warning.
      const tone = noted.length > 0 && noted.every((n) => INFO_NOTES.has(n.code)) ? 'neutral' : 'warn';
      return (
        <Row key={r.name} label={label} help={baseHelp} data-chat-field="" reset={reset}>
          {(ids) => (
            <Band tone={tone} /* noDetails: what the agent notes about this setting; no request was refused */ attach={<Select aria-label={name} aria-describedby={ids.helpId} value={typeof v === 'string' ? v : ''} isDisabled={disabled} options={options} onChange={(x) => take(r, x)} />}>
              {warn}
            </Band>
          )}
        </Row>
      );
    }
    if (r.kind === 'set') {
      const picked = Array.isArray(v) ? v.map(String) : [];
      const total = (r.values ?? []).length;
      const boxes = (ids: { nameId: string; helpId?: string | undefined }) => (
        <CheckboxGroup aria-labelledby={ids.nameId} aria-describedby={ids.helpId} isDisabled={disabled} value={picked} onChange={(next) => take(r, next)} className={s.checkGrid}>
          {paged && r.name === 'push_events' ? (
            <div className={paging.parts}>
              {pushParts(r.values ?? []).map(({ part, values }) => (
                <div key={part} role="group" aria-label={c(`push.${part}`)} className={paging.part}>
                  <p aria-hidden="true">{c(`push.${part}`)}</p>
                  {values.map((x) => <Checkbox key={x} value={x} label={word(r, x)} />)}
                </div>
              ))}
            </div>
          ) : (r.values ?? []).map((x) => (
            <Checkbox key={x} value={x} label={word(r, x)} />
          ))}
        </CheckboxGroup>
      );
      return (
        <Row key={r.name} label={label} help={helpWithWarn} data-chat-field="" reset={reset} {...below}>
          {/* An opened row shows them at once: it has said how many are on. A page shows them too. */}
          {(ids) => (calm || paged ? boxes(ids) : (
            <Disclosure title={t('set.push.summary', { on: picked.length, total })} defaultExpanded={total <= 4}>
              {boxes(ids)}
            </Disclosure>
          ))}
        </Row>
      );
    }
    const typed = r.name in draft.raw ? (draft.raw[r.name] as string) : undefined;
    const parsedTyped = typed === undefined ? undefined : parseSetting(r, kind, typed, homeIds);
    // The typed text, while it is an edit, is refused, or still means what the agent reports; once the agent's value moves on
    // under it, the agent's value shows.
    const keepTyped = typed !== undefined && (edited || draft.bad.includes(r.name) || (parsedTyped?.ok === true && !settingDiffers(view, r.name, parsedTyped.value)));
    const shown = keepTyped ? (typed as string) : text(v);
    const why = refused ? (parseSetting(r, kind, shown) as { why?: { key: string; min?: number; max?: number } }).why : undefined;
    // A number's range and an ID list's shape are the field's own description, under the field.
    const hint = r.kind === 'int' ? t(r.zeroOff ? 'set.rangeOff' : 'set.range', { min: r.min, max: maxFor(r, kind) }) : r.kind === 'ids' ? t('set.idsHelp') : undefined;
    const typing = {
      description: hint,
      value: shown,
      isDisabled: disabled,
      errorMessage: why ? t(why.key as Key, { min: why.min ?? 0, max: why.max ?? 0 }) : undefined,
      onChange: (x: string) => take(r, x, x),
      onFocusChange: (on: boolean) => { if (!on && !draft.shown.includes(r.name)) onDraft({ ...draft, shown: [...draft.shown, r.name] }); },
    };
    return (
      <Row key={r.name} label={label} help={baseHelp} data-chat-field="" reset={reset} {...below}>
        {(ids) => (
          <Band
            tone="warn"
            /* noDetails: what the agent notes about this setting; no request was refused */
            attach={
              r.kind === 'int' ? (
                // Kept as typed: a refused value stays on screen with its error, and zero can mean off below the range's start.
                <NumberTextField {...typing} aria-labelledby={ids.nameId} aria-describedby={ids.helpId} minValue={r.zeroOff ? 0 : r.min} maxValue={maxFor(r, kind)} />
              ) : (
                <TextField {...typing} aria-labelledby={ids.nameId} aria-describedby={ids.helpId} multiline={r.kind === 'ids'} rows={4} mono />
              )
            }
          >
            {warn}
          </Band>
        )}
      </Row>
    );
  };

  /** What a setting lets others do, and what the agent notes about it, in a band of its own. */
  const said = (r: SettingRowDef) => (opens(r) || notedOf(r).length > 0) && (
    <Band key={`note-${r.name}`} tone={!opens(r) && notedOf(r).every((n) => INFO_NOTES.has(n.code)) ? 'neutral' : 'warn'} live="off" size="table" /* noDetails: what the setting lets others do, or what the agent notes about it; no request was refused */>
      {opens(r) && <>{o('warn')} </>}{notesOf(r)}
    </Band>
  );

  /** One closed row, and under it what must be seen without opening it. */
  const line = (r: SettingRowDef) => {
    const name = t(key(`set.n.${r.name}`));
    return (
      <Fragment key={r.name}>
        <SetRow id={r.name} label={scope === 'bot' && r.only ? `${name} (${t(`chan.kind.${r.only}`)})` : name} value={says(r)} problem={draft.bad.includes(r.name) && draft.shown.includes(r.name)}>
          {row(r)}
        </SetRow>
        {said(r)}
      </Fragment>
    );
  };

  if (calm && !grouped) return <SetRows label={t('set.main')}>{rows.map(line)}</SetRows>;
  if (calm) return (
    <SetRows label={t('set.all')}>
      {SETTING_GROUPS.flatMap((g) => {
        const fields = rows.filter((r) => r.group === g);
        if (fields.length === 0) return [];
        const changed = fields.filter((r) => r.name in draft.edits).length;
        const invalid = fields.some((r) => draft.bad.includes(r.name) && draft.shown.includes(r.name));
        const warned = fields.some((r) => notedOf(r).some((n) => !INFO_NOTES.has(n.code)));
        return [
          <SetRow key={g} id={g} label={t(key(`set.g.${g}`))} problem={invalid} value={changed > 0 ? c('changed', { count: changed }) : warned ? c('look') : c('settings', { count: fields.length })}>
            <div className={s.innerRows}><SetRows label={t(key(`set.g.${g}`))}>{fields.map(line)}</SetRows></div>
          </SetRow>,
        ];
      })}
    </SetRows>
  );
  if (paged) return <><SettingGroup variant="field">{rows.map(row)}</SettingGroup>{rows.map(said)}</>;
  if (!grouped) return <SettingGroup variant="field">{rows.map(row)}</SettingGroup>;
  // One draft, including unmounted fields. Keep refused values discoverable from every group.
  const groups = SETTING_GROUPS.flatMap((g) => {
    const fields = rows.filter((r) => r.group === g);
    if (fields.length === 0) return [];
    const title = t(key(`set.g.${g}`));
    const invalid = fields.some((r) => draft.bad.includes(r.name));
    const edited = fields.some((r) => r.name in draft.edits);
    const label = invalid || edited ? t(invalid ? 'set.group.fix' : 'set.group.edit', { group: title }) : title;
    return [{ value: g, title, label, fields }];
  });
  const selectedGroup = groups.some((g) => g.value === group) ? group : 'all';
  return (
    <div className={s.formStack}>
      <div className={s.groupFilter}>
        <Select<string>
          label={t('set.group')}
          description={t('set.group.help')}
          options={[{ value: 'all', label: t('set.group.all') }, ...groups.map(({ value, label }) => ({ value, label }))]}
          value={selectedGroup}
          onChange={setGroup}
        />
      </div>
      {groups.map(({ value, title, fields }) => selectedGroup === 'all' || value === selectedGroup ? (
        <SettingGroup key={value} variant="field" title={title}>
          {fields.map(row)}
        </SettingGroup>
      ) : null)}
    </div>
  );
}

/** What the drawer's foot shows for a chat app's settings draft: the status line, Discard and the one Save. */
export interface SettingsFoot {
  /** The draft's writer for the form: a new edit ends "Saved". */
  onDraft: (d: SettingsDraft) => void;
  reason: string | undefined;
  /** "Saved." after a save, as the kit's Outcome line (a status, so it is announced); undefined otherwise. */
  outcome: React.ReactNode;
  secondary: React.ReactNode;
  primary: React.ReactNode;
}

/** Save and Discard for a chat app's draft, as the parts of the drawer's foot; what Save sends is one change of the whole draft.
 *  `active`: the Settings section is the one shown ("Saved" does not outlive a visit to another section). */
export function useSettingsSave({
  channel,
  change,
  draft,
  onDraft,
  active,
  extraDirty = false,
  extraSendable = false,
  onSaveExtra,
  onDiscardExtra,
}: {
  channel: Channel | undefined;
  change: ChangeT;
  draft: SettingsDraft;
  onDraft: (d: SettingsDraft) => void;
  active: boolean;
  extraDirty?: boolean;
  extraSendable?: boolean;
  onSaveExtra?: () => Promise<boolean>;
  onDiscardExtra?: () => void;
}): SettingsFoot {
  const t = useStrings(strings);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!active) setSaved(false);
  }, [active]);
  // The agent was put back to an older one while a change waited: a change whose row is gone would make it refuse the whole Save.
  const gone = channel ? unreported(Object.keys(draft.edits), channel.view) : [];
  useEffect(() => {
    if (gone.length > 0) onDraft({ ...draft, edits: Object.fromEntries(Object.entries(draft.edits).filter(([name]) => !gone.includes(name))) });
  });
  const busy = change.running || change.outcome === 'pending';
  const dirty = draftDirty(draft) || extraDirty;
  const canSend = draftSendable(draft) || extraSendable;
  const edit = (d: SettingsDraft) => {
    setSaved(false);
    onDraft(d);
  };
  const save = async () => {
    if (!channel) return;
    let ok = true;
    if (extraSendable && onSaveExtra) {
      ok = await onSaveExtra();
      if (!ok) return;
    }
    if (draftSendable(draft)) {
      const r = await change.run({ channelId: channel.id, action: 'settings', settings: draft.edits });
      if (r.outcome !== 'done') return;
      onDraft(draftAfterSave(draft));
    }
    setSaved(true);
  };
  if (!dirty && !saved && draft.bad.length === 0) {
    return { onDraft: edit, reason: undefined, outcome: undefined, secondary: undefined, primary: undefined };
  }
  const savedNow = saved && !dirty && draft.bad.length === 0;
  return {
    onDraft: edit,
    reason: draft.bad.length > 0 ? t('set.skipsBad') : dirty ? t('set.unsaved') : undefined,
    // Announced (role status), where the footer line drawn as plain text was not.
    outcome: savedNow ? <Outcome outcome="done" doneText={t('set.saved')} /> : undefined,
    secondary: dirty ? (
      <Button
        variant="ghost"
        isDisabled={busy}
        onPress={() => {
          edit(emptyDraft);
          onDiscardExtra?.();
        }}
      >
        {t('set.discard')}
      </Button>
    ) : undefined,
    // Save stays after a save, off with its reason (focusable): the press that saved keeps its focus, where a Save taken
    // away under the focus dropped it to the page.
    primary: dirty || saved ? (
      <Button variant="primary" busy={change.running} isDisabled={!dirty || !canSend || busy} {...(!dirty ? { disabledReason: t('set.saved') } : {})} onPress={() => void save()}>
        {t('set.save')}
      </Button>
    ) : undefined,
  };
}

/** The settings of one chat app: the main controls, then All settings. Its Save and Discard are the drawer's foot (useSettingsSave). */
export function ChannelSettingsSection({ channel, change, draft, onDraft }: { channel: Channel; change: ChangeT; draft: SettingsDraft; onDraft: (d: SettingsDraft) => void }) {
  const t = useStrings(strings);
  const locked = change.running || change.outcome === 'pending';
  const common = { scope: 'channel' as const, kind: channel.kind, view: channel.view, notes: channel.notes, chats: channel.chatRows, home: channel.home, feed: channel.feed, draft, onDraft, disabled: locked };
  if (hostEnv().browserPage === true) return (
    <>
      <AnatomySection id="bot-chat-settings-main" title={t('set.main')} state={{ kind: 'ready' }}>
        <SettingsForm {...common} rows={settingRows('channel', channel.kind, 'main')} calm />
      </AnatomySection>
      <AnatomySection id="bot-chat-settings-all" title={t('set.all')} state={{ kind: 'ready' }}>
        <SettingsForm {...common} rows={allSettingRows('channel', channel.kind)} grouped calm />
      </AnatomySection>
    </>
  );
  return (
    <>
      <AnatomySection id="bot-chat-settings-main" title={t('set.main')} description={t('set.mainHelp')} state={{ kind: 'ready' }}>
        <SettingsForm {...common} rows={settingRows('channel', channel.kind, 'main')} />
      </AnatomySection>
      <Disclosure title={t('set.all')} description={t('set.allHelp')}>
        <SettingsForm {...common} rows={allSettingRows('channel', channel.kind)} grouped />
      </Disclosure>
    </>
  );
}

/** The Bot's own settings, for every chat app, saved as one change. With `onOpenChange` the caller opens it (the Chat apps
 *  head menu; it mounts this while open, so each opening starts from an empty draft) and no button is drawn. */
export function AllAppsSettings({ settings, change, open, onOpenChange, discard }: {
  settings: ChannelSettings;
  change: ChangeT;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  discard?: { open: boolean; set: (open: boolean) => void };
}) {
  const t = useStrings(strings);
  const refusal = useRefusal();
  const [own, setOwn] = useState(false);
  const isOpen = onOpenChange ? open === true : own;
  const setOpen = (o: boolean) => (onOpenChange ? onOpenChange(o) : setOwn(o));
  const [asking, ask] = useState(false);
  const setAsking = discard?.set ?? ask;
  const [draft, setDraft] = useState(emptyDraft);
  const busy = change.running || change.outcome === 'pending';
  const last: OutcomeLike | undefined = change.outcome === 'pending' || change.outcome === 'failed' ? { kind: change.outcome, code: change.code } : undefined;
  const show = () => {
    setDraft(emptyDraft);
    setOpen(true);
  };
  const close = (o: boolean) => {
    if (o) return;
    if (draftDirty(draft)) setAsking(true);
    else setOpen(false);
  };
  return (
    <>
      <LeaveGuard active={isOpen && draftDirty(draft)} saving={change.running} params={['sel', 'tab', 'app', 'win']} />
      {!onOpenChange && (
        <Button variant="secondary" icon="settings" isDisabled={busy} onPress={show}>
          {t('set.bot.open')}
        </Button>
      )}
      {isOpen && (
        <Dialog sign="chat"
          overlayId="bots-chat-settings-bot"
          isOpen
          onOpenChange={close}
          title={t('set.bot.title')}
          body={t('set.bot.help')}
          size="lg"
          primaryLabel={t('set.save')}
          primaryDisabled={!draftSendable(draft)}
          busy={change.running}
          outcome={withRefusal(last, refusal(change.details))}
          outcomeDetail={refusalDetail(last, refusal(change.details))}
          onCheck={() => change.readBack()}
          onPrimary={() =>
            void change.run({ channelId: '', action: 'botSettings', settings: draft.edits }).then((r) => {
              if (r.outcome !== 'done') return;
              if (draft.bad.length > 0) setDraft(draftAfterSave(draft));
              else setOpen(false);
            })
          }
        >
          {draft.bad.length > 0 && <Band tone="warn" size="table" /* noDetails: typed values the form holds back; no request was refused */>{t('set.skipsBad')}</Band>}
          <SettingsForm scope="bot" kind="" view={settings.view} rows={allSettingRows('bot', '')} draft={draft} onDraft={setDraft} disabled={busy} calm={hostEnv().browserPage === true} grouped={hostEnv().browserPage === true} />
        </Dialog>
      )}
      <DiscardAsk
        isOpen={isOpen && (discard?.open ?? asking) && draftDirty(draft)}
        onOpenChange={setAsking}
        onDiscard={() => {
          if (!discard) ask(false);
          setOpen(false);
        }}
      />
    </>
  );
}
