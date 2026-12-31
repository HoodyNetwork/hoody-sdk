// What a Bot's key can do: the choice in the key form, and the notice about full keys nobody has decided about (made before
// there was a choice, or without naming one), with its two ways out (limit them all, or decide key by key).
import { Band, Checkbox, CheckboxGroup, ChoiceCards, ConfirmDialog, Drawer, FormSection, OutcomeBanner, RowNote, SettingSwitch, Stack, TextButton, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useEffect, useRef, useState } from 'react';
import { heldAttempt, type Change, type EditKeyFields, type KeyAccess, type KeyAccessCap, type LinkKey } from '../../data';
import { DrawerFooter, dialogOutcome } from '../Bits';
import strings from '../../strings.en.json';
import { TooOldLine } from '../AgentTooOld';
import openWords from '../ChatOpen.strings.en.json';
import words from './Access.strings.en.json';

export type KeyChange = Change<LinkKey, { keyId: string; action: 'pause' | 'resume' | 'revoke' | 'edit'; fields?: EditKeyFields }>;

/** What the chosen right means, one short line each: a check for what the key opens, a cross for what it never does, the info mark
 *  for what is good to know. */
function Means({ lines }: { lines: readonly { mark: 'check' | 'x' | 'info'; text: string }[] }) {
  return (
    <Stack gap={1}>
      {lines.map((x) => (
        <RowNote key={x.text} sign={{ icon: x.mark, tone: 'muted' }}>{x.text}</RowNote>
      ))}
    </Stack>
  );
}

/** The two cards of the key form: what each is for in one sentence, the rest under the chosen one. `was`: the key's current
 *  right (none for a new key), so the form says what a change does. */
export function KeyAccessField({ value, was, cap, computerId = '', onChange, locked }: { value: KeyAccess; was?: KeyAccess; cap: KeyAccessCap; computerId?: string; onChange: (v: KeyAccess) => void; locked: boolean }) {
  const a = useStrings(words);
  const o = useStrings(openWords);
  // In a browser the cards stay short: the one warning stands under them, the other lines in a row of their own (KeyAccessMeans).
  const short = hostEnv().browserPage === true;
  const chatBands = cap === false || was === 'full';
  const fullBands = was === 'chat' || (was === undefined && cap === false);
  return (
    <FormSection title={a('title')}>
      <ChoiceCards<KeyAccess>
        label={a('title')}
        value={value}
        onChange={onChange}
        isDisabled={locked}
        options={[
          {
            value: 'chat',
            icon: 'message',
            name: a('chat'),
            line: a('chat.line'),
            detail: short && !chatBands ? undefined : (
              <Stack gap={2}>
                {cap === false && <Band tone="warn" size="table" /* noDetails: the computer's agent is older; nothing was refused */><TooOldLine computerId={computerId} needs="bot_key_access">{a('chat.agentOld')}</TooOldLine></Band>}
                {was === 'full' && <Band size="table">{a('chat.stops')}</Band>}
                {!short && <Means lines={[{ mark: 'x', text: a('chat.not') }, { mark: 'x', text: a('chat.web') }, { mark: 'info', text: a('chat.note') }, { mark: 'info', text: o('warn') }]} />}
              </Stack>
            ),
          },
          {
            value: 'full',
            icon: 'key',
            name: a('full'),
            line: a('full.line'),
            detail: short && !fullBands ? undefined : (
              <Stack gap={2}>
                {was === 'chat' ? <Band tone="warn" size="table" /* noDetails: says what Save will do; nothing was refused */>{a('full.before')}</Band>
                  : was === undefined && cap === false ? <Band size="table" /* noDetails: the computer's agent is older; nothing was refused */><TooOldLine computerId={computerId} needs="bot_key_access">{a('full.agentOld')}</TooOldLine></Band>
                  : null}
                {!short && <Means lines={[{ mark: 'check', text: a('full.work') }, { mark: 'info', text: a('full.approve') }]} />}
              </Stack>
            ),
          },
        ]}
      />
      {short && <Band tone="warn" live="off" size="table" /* noDetails: says what whoever holds the key can ask for; nothing was refused */>{o('warn')}</Band>}
    </FormSection>
  );
}

/** The lines the short cards leave out: what the chosen right opens and what it never does. */
export function KeyAccessMeans({ value }: { value: KeyAccess }) {
  const a = useStrings(words);
  return value === 'chat'
    ? <Means lines={[{ mark: 'x', text: a('chat.not') }, { mark: 'x', text: a('chat.web') }, { mark: 'info', text: a('chat.note') }]} />
    : <Means lines={[{ mark: 'check', text: a('full.work') }, { mark: 'info', text: a('full.approve') }]} />;
}

/** Whether whoever holds the key can send files. Off for every key until its owner turns it on. */
export function KeyFilesField({ value, onChange, locked }: { value: boolean; onChange: (v: boolean) => void; locked: boolean }) {
  const a = useStrings(words);
  return (
    <FormSection title={a('files.title')}>
      <SettingSwitch label={a('files')} help={a('files.line')} isSelected={value} onChange={onChange} isDisabled={locked} />
    </FormSection>
  );
}

/** Where the API offers no choice every key has full access: what that opens, said where a key is made or changed. `form`: before
 *  the key is made, so also what whoever holds it can ask the Bot for, and when not to give it away. */
export function KeyOpens({ form = false }: { form?: boolean }) {
  const a = useStrings(words);
  const o = useStrings(openWords);
  return <Band tone="warn" live="off" size="table" /* noDetails: says what the key opens; nothing was refused */>{form ? `${a('opens')} ${o('warn')}` : a('opens')}</Band>;
}

/** Beside a key just made: that it can only chat, and whether its computer takes such a key yet; what it opens where the API
 *  offers no choice. Nothing for a key whose full access was picked. */
export function MadeAccess({ access, cap, computerId = '' }: { access: KeyAccess | undefined; cap: KeyAccessCap; computerId?: string }) {
  const a = useStrings(words);
  if (access === undefined) return <KeyOpens />;
  if (access !== 'chat') return null;
  return (
    <>
      <RowNote>{a('chat.made')}</RowNote>
      {cap === false && <Band tone="warn" size="table" /* noDetails: the computer's agent is older; nothing was refused */><TooOldLine computerId={computerId} needs="bot_key_access">{a('chat.agentOld')}</TooOldLine></Band>}
    </>
  );
}

/**
 * The notice about keys nobody has decided about (logic.ts undecidedKeys). Shown only where the computer's agent takes a key
 * that can only chat: limiting one elsewhere would shut it out. Each key is a change of its own, sent one after the other; the
 * first that is not confirmed stops the row, and what is left stays in the notice.
 */
type OldKeyChoice = 'all' | 'choose';

export function OldKeys({ keys: listed, cap, change, question, onQuestion, onClose }: {
  keys: readonly LinkKey[];
  cap: KeyAccessCap;
  change: KeyChange;
  question?: OldKeyChoice | null;
  onQuestion?: (how: OldKeyChoice) => void;
  onClose?: () => void;
}) {
  const t = useStrings(strings);
  const ts = useStrings(words);
  // Changed here, confirmed by its answer: decided at once, also while the list was not read again since.
  const [decided, setDecided] = useState<readonly string[]>([]);
  const keys = listed.filter((k) => !decided.includes(k.id));
  // The keys a dialog was opened over: a key that turns up later is never changed by a press that did not show it.
  const [open, setOpen] = useState<{ how: 'all' | 'choose'; ids: readonly string[] } | null>(null);
  const [picks, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [stopped, setStopped] = useState(false);
  /** The key whose answer never came when the row stopped. */
  const [unsure, setUnsure] = useState<string | null>(null);
  const now = useRef({ keys, change, live: true });
  now.current.keys = keys;
  now.current.change = change;
  useEffect(() => {
    const n = now.current;
    n.live = true;
    return () => { n.live = false; };
  }, []);
  // A question opened by address has the same snapshot as one opened by a press.
  if (question !== undefined && !sending && question !== (open?.how ?? null)) {
    if (!question) setOpen(null);
    else if (cap === true && keys.length && !change.running && change.outcome !== 'pending') {
      setPicked([]);
      setStopped(false);
      setUnsure(null);
      setOpen({ how: question, ids: keys.map((k) => k.id) });
    }
  }
  const close = () => onClose ? onClose() : setOpen(null);
  const shown = open ? keys.filter((k) => open.ids.includes(k.id)) : [];
  const picked = picks.filter((id) => shown.some((k) => k.id === id));
  // Nothing is left to ask: every key it was opened over is decided or gone, or the computer's agent refuses such keys.
  const over = open !== null && (shown.length === 0 || cap === false);
  useEffect(() => {
    if (over && !sending && change.outcome !== 'pending') {
      if (onClose) onClose();
      else setOpen(null);
    }
  }, [over, sending, change.outcome, onClose]);
  const start = (how: 'all' | 'choose'): void => {
    change.reset();
    setPicked([]);
    setStopped(false);
    setUnsure(null);
    if (onQuestion) onQuestion(how);
    else setOpen({ how, ids: keys.map((k) => k.id) });
  };
  const send = async (limit: (id: string) => boolean): Promise<void> => {
    if (sending || !open) return;
    setSending(true);
    setUnsure(null);
    let whole = true;
    for (const id of open.ids) {
      // The tab went (another Bot, a sign-out): nothing more is sent. A key decided or revoked meanwhile is passed over.
      if (!now.current.live) return;
      if (!now.current.keys.some((k) => k.id === id)) continue;
      const r = await now.current.change.run({ keyId: id, action: 'edit', fields: limit(id) ? { access: 'chat' } : { accessChosen: true } });
      if (r.outcome !== 'done') {
        whole = false;
        if (r.outcome === 'pending') setUnsure(id);
        break;
      }
      setDecided((l) => [...l, id]);
    }
    if (!now.current.live) return;
    setSending(false);
    setStopped(!whole);
    if (whole) close();
  };
  const pending = change.outcome === 'pending';
  // The row stopped and keys are left: said also after a lost answer was proved since (the change itself is then idle again).
  // Not after Stop tracking: whether that key was changed is not known, so nothing is said of the keys left.
  const idle = change.outcome === 'idle';
  const left = stopped && !sending && !pending && shown.length > 0 && !(idle && shown.some((k) => k.id === unsure));
  return (
    <>
      {cap === true && keys.length > 0 && (
        <Band
          tone="warn"
          live="off"
          size="table" /* noDetails: no refusal: keys nobody has decided about, with both ways to decide */
          actions={
            <>
              <TextButton isDisabled={change.running || pending} onPress={() => start('all')}>{ts('old.limitAll')}</TextButton>
              <TextButton isDisabled={change.running || pending} onPress={() => start('choose')}>{ts('old.choose')}</TextButton>
            </>
          }
        >
          {ts('old', { count: keys.length })} {ts('old.body', { count: keys.length })}
        </Band>
      )}
      <ConfirmDialog sign="key"
        overlayId="bots-link-keys-limit"
        isOpen={open?.how === 'all'}
        onOpenChange={(o) => !o && !sending && close()}
        title={ts('limit.title', { count: shown.length })}
        // Idle here is a lost answer proved since: nothing failed, so it is said in the dialog's words, not as an error.
        body={left && idle ? ts('limit.failedLine') : ts('limit.body')}
        consequences={[ts('limit.stops'), ts('limit.running'), ts('limit.back')]}
        confirmLabel={ts('limit.go')}
        busy={sending}
        outcome={sending ? undefined : left && !idle ? { kind: 'failed', code: change.code } : dialogOutcome(change)}
        outcomeDetail={left && !idle ? ts('limit.failedLine') : undefined}
        onCheck={() => change.readBack()}
        onConfirm={() => void send(() => true)}
      />
      <Drawer sign="key"
        overlayId="bots-link-keys-choose"
        resizeKey="bots-link-keys-choose"
        isOpen={open?.how === 'choose'}
        onOpenChange={(o) => !o && !sending && close()}
        size="md"
        title={ts('choose.title')}
        subtitle={ts('choose.desc')}
        dirty={picked.length > 0}
        {...(sending ? {} : { guardParams: ['sel', 'tab', 'win'] })}
        footer={
          <DrawerFooter
            cancelLabel={t('ui.cancel')}
            submitLabel={t('ui.save')}
            busy={sending}
            pending={pending}
            isDisabled={pending || shown.length === 0}
            onSubmit={() => void send((id) => picked.includes(id))}
            note={
              sending ? null : pending ? (
                <OutcomeBanner kind="pending" /* noDetails: the answer never came, there is no refusal to show */ title={t('keys.notConfirmed')} attempt={heldAttempt(change)} onCheck={() => change.readBack()} onDismiss={() => change.dismiss()} />
              ) : left ? (
                <OutcomeBanner kind="failed" /* noDetails: idle here is a lost answer proved since: nothing was refused */ error={idle ? undefined : { outcome: change.outcome === 'not_sent' ? 'not_sent' : 'failed', code: change.code }} title={ts('limit.failed')} body={ts('limit.failedBody')} />
              ) : null
            }
          />
        }
      >
        <CheckboxGroup label={ts('choose.list')} value={picked} onChange={setPicked} isDisabled={sending}>
          {shown.map((k) => (
            <Checkbox key={k.id} value={k.id} label={k.name} />
          ))}
        </CheckboxGroup>
      </Drawer>
    </>
  );
}
