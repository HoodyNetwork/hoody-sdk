// Drawers for the smaller edit flows: SSH key, realms (and picking a computer from another realm), copy a computer,
// make an alias.
// Each keeps its form only while open (nothing is kept after close) and shows the change outcome in
// its footer; a change whose answer was lost is read back, never sent again.
import { Band, Button, CodeLine, ConfirmDialog, Drawer, DrawerCancel, errorSentence, Facts, Form, FormFooter, type FormFooterProps, Why, IconButton, Notice, PickerPanel, ProjectPicker, PropagatingNote, Select, Row, SettingRow, SshKeyFinish, Stack, StateBody, SuggestionActions, TextButton, TextField, useComputerStateWord, useComputerStateWords, useErrorInfo, useGo, useRenameRealms, useServedPageLink, useStrings, useWipeOn, type ListMore } from '@kit';
import { computerShownState, useCan, useRealms } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { aliasesBefore, copyOriginUnsaid, keptBefore, pressBefore, pressRealm, readRealmIds, useAccountComputers, useAliases, useAllAccountComputers, useComputers, useCopy, useCreateAlias, useHostRealm, useRemoveAlias, useRuntime, useSetRealms, useSetSshKey, useShownRealm, type CopyVars } from '../data';
import { holdWatch, sameSet, type ShownHold } from './holdWatch';
import { aliasProblem, bucket, computerColor, hasSshKey, maskUrl, copyRoom, copyWait, sshHost, suggestAliasName, validName } from '../logic';
import { pageFaq } from '../faq';
import { serverOptions } from '../create-logic';
import { SSH_KEY_TEXT_MAX, checkSshKey, keySummary, secretLike } from '../ssh-logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm, Server } from '../types';
import { portUrl } from '../urls';
import { RealmDot, StatePill } from './Bits';
import { MachineMark } from './MachineMark';
import { SshKeyHelp } from './SshKeyHelp';
import { Held } from './Held';
import { KIT_PORTS } from './Firewall.logic';
import { aliasSender } from './aliasHold';
import { ProjectPick, realmProject, realmRefused } from './ProjectPick';
import { refusal, useRunner } from './runner';
import { paidWaitWords } from './create/Paid';
import { PaidNotice } from './create/PaidNotice';
import { copyReason } from './create/readiness';
import { useServersLate } from './create/useServersLate';
import { ServerPicker, ServerReadError } from './create/Where';
import { QuietNote } from './TabA';
import s from './parts.module.css';

interface DrawerProps {
  c: Computer | null;
  onClose: () => void;
  onDone: () => void;
}

const IN_USE = 'SSH_PUBLIC_KEY_IN_USE';

/** Change the SSH public key and explain any conflicts. */
export function SshDrawer({ c, onClose, onDone }: DrawerProps) {
  const t = useStrings(strings);
  const set = useRunner(useSetSshKey(), { lock: 'computer.ssh_key', change: 'sshKey', pick: (i) => i.computer === c?.id, vars: (i) => ({ id: String(i.computer ?? ''), key: null as string | null }) });
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  // Remove key… asks first (a ConfirmDialog); the removal then runs through the same runner as a save, so a held or
  // refused answer still shows in this drawer's footer.
  const [asking, setAsking] = useState(false);
  // Counts the private keys (and pieces of one) the field refused since the drawer opened on this computer. Each
  // refusal gives the field a new editor, so the refused text goes with its undo; after the first one the field is
  // strict (secretLike).
  const [refusals, setRefusals] = useState(0);
  // A key made in the help: its public line and the file it was downloaded as. Once that key is saved, the drawer stays
  // and shows how to put the file in place and connect (`finished`: the file's name), as Keys does.
  const [made, setMade] = useState<{ line: string; file: string } | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  /** The file of the key last sent, when it was made here. */
  const sentFile = useRef<string | null>(null);
  // A route change, page hide, the lock or the session ending drops what was typed: a private key pasted by mistake
  // is never left in the box.
  useWipeOn(() => {
    setText('');
    setError(undefined);
    setAsking(false);
    setMade(null);
  }, c?.id);
  useEffect(() => {
    setText('');
    setError(undefined);
    setAsking(false);
    setRefusals(0);
    setMade(null);
    setFinished(null);
    sentFile.current = null;
    set.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  const has = c ? hasSshKey(c) : false;
  /** The change went through: the last steps of a key made here, else the drawer is done. */
  const finish = () => {
    if (sentFile.current === null) return onClose();
    setText('');
    setFinished(sentFile.current);
  };
  const check = async () => {
    const ok = await set.check();
    onDone();
    if (ok) finish();
  };

  async function save(key: string | null) {
    if (!c) return;
    // What is sent: the checked key, its spaces made plain (a full-width or non-breaking space, a tab, a line
    // end), shown in the box as sent.
    let send: string | null = null;
    if (key !== null) {
      const r = checkSshKey(key);
      if (!r.ok) {
        // A refused text may be a private key pasted by mistake: it does not stay in the box.
        setText('');
        if (r.why === 'private') setRefusals((n) => n + 1);
        setError(t(`ssh.error.${r.why}`));
        return;
      }
      send = r.key;
      setText(r.key);
    }
    setError(undefined);
    // The same key: its key data (the comment after it may have been changed in the box).
    sentFile.current = made && send?.split(' ')[1] === made.line.split(' ')[1] ? made.file : null;
    const r = await set.run({ id: c.id, key: send });
    if (r.outcome === 'done') {
      onDone();
      finish();
    } else if (r.outcome === 'failed' && r.code === IN_USE) {
      // The API keeps a key on one computer only: say so at the field, with what to do, not only in the footer.
      setError(t('sshd.inUse'));
    }
  }
  const inUse = set.outcome?.kind === 'failed' && set.outcome.code === IN_USE;

  return (
    <Drawer overlayId="computers-ssh" resizeKey="computers-ssh" height="fit"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('sshd.title', { name: c?.name ?? '' })}
      subtitle={t('sshd.lede')}
      size="sm"
      dirty={text.trim() !== '' && !set.held}
      // The last steps have nothing to save: Done closes the drawer.
      cancel={false}
      primary={finished && !set.held ? <DrawerCancel variant="primary" label={t('sshd.done')} /> : undefined}
      footer={finished && !set.held ? undefined : (
        <FormFooter
          dirty={text.trim() !== '' && !set.held}
          submitDisabled={set.held !== null}
          busy={set.busy}
          outcome={set.held || inUse ? undefined : set.outcome}
          error={refusal(set.outcome)}
          onCheck={check}
          submitLabel={has ? t('sshd.replace') : t('sshd.save')}
          onDiscard={() => { setText(''); setError(undefined); }}
          onSubmit={() => void save(text)}
          // A held change has its own words in the body (Held), and a send in flight its busy button: neither says
          // "No changes yet." or asks for a key.
          explain={!set.held}
          reason={!set.held && !set.busy && text.trim() === '' ? t('sshd.needKey') : undefined}
        />
      )}
    >
      {set.held ? (
        <Held kind="ssh" name={c?.name ?? ''} elsewhere={set.elsewhere} onCheck={check} onDismiss={set.dismiss} />
      ) : finished ? (
        <SshKeyFinish file={finished} savedOn={c?.name ?? ''} {...(c?.ssh_hostname && sshHost(c) ? { host: c.ssh_hostname } : {})} />
      ) : (
      <div className={s.stack}>
        <Facts
          layout="spec"
          columns={1}
          label={t('sshd.currentLabel')}
          items={[
            { label: t('sshd.currentLabel'), value: has && c?.ssh_public_key ? <span className={s.mono}>{keySummary(c.ssh_public_key)}</span> : t('sshd.currentNone') },
            ...(c && sshHost(c) ? [{ label: t('sshd.address'), value: <span className={s.mono}>{sshHost(c)}</span>, copy: sshHost(c) }] : []),
          ]}
        />
        <TextField
          key={refusals}
          label={t('sshd.field')}
          multiline
          rows={5}
          mono
          value={text}
          // Locked while a save or a removal runs: a key typed then would be dropped when the drawer closes.
          isDisabled={set.busy}
          onChange={(v) => {
            // Size first: no key is that long, so none of it is read or kept.
            if (v.length > SSH_KEY_TEXT_MAX) {
              setText('');
              setError(t('ssh.error.notkey'));
              return;
            }
            // A private key pasted by mistake is refused at once: it never stays on screen until Save. So is a piece
            // of one with no armour words and, once a private key was refused here, anything that does not start as
            // a public key line.
            if (secretLike(v, refusals > 0)) {
              setText('');
              setError(t('ssh.error.private'));
              setRefusals((n) => n + 1);
              return;
            }
            setText(v);
          }}
          description={t('sshd.fieldHelp')}
          errorMessage={error}
          focusOnError
          autoComplete="off"
          spellCheck="false"
          {...{ 'data-secret': 'masked' }}
        />
        <SshKeyHelp
          {...(c && sshHost(c) ? { host: sshHost(c) } : {})}
          computer={c?.name}
          isDisabled={set.busy}
          value={text}
          saveLabel={has ? t('sshd.replace') : t('sshd.save')}
          finishesAfterSave
          onKey={(line, file) => {
            setText(line);
            setError(undefined);
            setMade(line ? { line, file } : null);
          }}
        />
        {has ? (
          <Stack gap={1}>
            <Row>
              <Button size="sm" variant="ghost" tone="danger" icon="trash" isDisabled={set.busy} onPress={() => setAsking(true)}>{t('sshd.remove')}</Button>
            </Row>
            <QuietNote>{t('sshd.removeHelp')}</QuietNote>
          </Stack>
        ) : null}
      </div>
      )}
      <ConfirmDialog
        overlayId="computers-ssh-remove"
        isOpen={asking && c !== null}
        onOpenChange={(o) => { if (!o) setAsking(false); }}
        tone="danger"
        title={t('sshd.removeTitle')}
        body={t('sshd.removeBody', { name: c?.name ?? '' })}
        confirmIcon="trash"
        confirmLabel={t('sshd.removeGo')}
        onConfirm={() => {
          setAsking(false);
          void save(null);
        }}
      />
    </Drawer>
  );
}

/** add: a realm ticked from the start (the import flow's own realm); nothing is sent until Save. */
export function RealmsDrawer({ c, realms, add, onBack, onClose, onDone }: DrawerProps & { realms: Realm[] | undefined; add?: string; /** The import flow's second step: back to its computer list, the pick kept. */ onBack?: () => void }) {
  const t = useStrings(strings);
  const set = useRunner<{ id: string; realmIds: string[]; expected?: string[] }>(useSetRealms(), { lock: 'computer.realms', change: 'setRealms', pick: (i) => i.computer === c?.id, vars: (i) => ({ id: String(i.computer ?? ''), realmIds: Array.isArray(i.realms) ? (i.realms as string[]) : [] }) });
  const [picked, setPicked] = useState<string[]>([]);
  const now = useShownRealm();
  // The shell's Rename realms dialog (null where renaming isn't offered: hide the action). Names come from core's realm
  // list, which the shell reloads after a rename, so the rows below follow.
  const rename = useRenameRealms();
  // New realm…, beside Rename: the realms page's own gate, as the shell's realm menu: this load serves the
  // page, the session holds 'account', and no token pins it to one realm.
  const go = useGo();
  const realmsPage = useServedPageLink('realms');
  const account = useCan('account');
  const { pinned } = useRealms();
  const newRealm = realmsPage !== null && account && pinned === null ? realmsPage : null;
  // The realms a read after a held change found, in place of the row's (which may be older): the form's baseline.
  const [base, setBase] = useState<string[] | null>(null);
  // Save reads the computer's realms fresh first (the API takes the whole set, with no version to send against):
  // 'reading' while that read is out; 'moved' when they differ from the form's baseline (another tab or person
  // changed them: the form takes them, nothing is sent); 'unread' when the read did not answer (nothing is sent).
  const [pre, setPre] = useState<'reading' | 'moved' | 'unread' | null>(null);
  // The API answered that it cannot read this computer's stored realms (REALM_IDS_UNREADABLE: nothing saved, and every
  // write that names the set read before is refused the same). `unreadable`: the one way on is offered, the person's
  // confirmed replacement of the stored list by exactly the selection shown, sent once as a whole set WITHOUT the
  // precondition (the API's own repair). `repairing`: that question, with the selection it was opened on. Never after
  // any other refusal, and never without the question.
  const [unreadable, setUnreadable] = useState(false);
  const [repairing, setRepairing] = useState<string[] | null>(null);
  // Back (the import flow's second step) over ticks the person changed: asks before it drops them.
  const [askBack, setAskBack] = useState(false);
  // The ticks this step opened with (the computer's realms plus the import realm), taken once per computer and import
  // realm. A read that moves the Save baseline never moves it: going back, or closing the import, asks only when the
  // person's ticks differ from these.
  const [opened, setOpened] = useState<string[]>([]);
  // A shown hold whose end is not settled yet (held now, or ended and not yet judged or released): the form stays
  // locked meanwhile, so nothing proved can be sent again before the drawer knows (the hold itself no longer
  // blocks once core freed it). Judgments and releases act only while their hold is still the one `ending` holds
  // (same computer and token): a newer hold, a close, reopen or other computer drops them. `gen` also drops a read's
  // answer after a close, reopen, other computer or unmount. An import-context (add) change keeps the lock: it
  // changes the picks, not which hold is unresolved.
  const [ending, setEnding] = useState<ShownHold | null>(null);
  const endingNow = useRef<ShownHold | null>(null);
  const markEnding = (e: ShownHold | null) => { endingNow.current = e; setEnding(e); };
  const isEnding = (h: ShownHold) => endingNow.current !== null && endingNow.current.computer === h.computer && endingNow.current.hold === h.hold;
  const gen = useRef({ n: 0 });
  useEffect(() => {
    markEnding(null);
    const g = gen.current;
    g.n++;
    return () => { g.n++; };
  }, [c?.id]);
  useEffect(() => {
    const own = c?.realm_ids ?? [];
    const first = add && !own.includes(add) ? [...own, add] : own;
    setPicked(first);
    setOpened(first);
    setBase(null);
    setPre(null);
    setUnreadable(false);
    setRepairing(null);
    setAskBack(false);
    set.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, add]);
  // A held change ends here only on proof (holdWatch says which ends need it). The drawer reads the computer fresh:
  // exactly the set that was sent (as sets, both ways) is proof, and the drawer closes (its old form could send that
  // set again). Any other set (dismissed elsewhere, or changed since) becomes the form's baseline, so nothing old is
  // dirty. A read that does not answer, or answers no list of realm ids, closes the drawer with no claim: nothing is
  // left that could send.
  const cbs = useRef({ onDone, onClose, add });
  useEffect(() => { cbs.current = { onDone, onClose, add }; });
  const [watch] = useState(() => holdWatch({
    release: (was: ShownHold) => { if (isEnding(was)) markEnding(null); },
    judge: (was: ShownHold) => {
      if (!isEnding(was)) return;
      const g = gen.current.n;
      void readRealmIds(was.computer).then((now) => {
        if (gen.current.n !== g || !isEnding(was)) return;
        const { onDone: done, onClose: close, add: extra } = cbs.current;
        if (now === null) { close(); return; }
        if (sameSet(now, was.realms)) { done(); close(); return; }
        setBase(now);
        setPicked(extra && !now.includes(extra) ? [...now, extra] : now);
        markEnding(null);
      });
    },
  }));
  useEffect(() => () => watch.drop(), [watch]);
  const held = set.held;
  const heldRealms = held && Array.isArray(held.realms) ? (held.realms as unknown[]).filter((r): r is string => typeof r === 'string') : [];
  const heldComputer = held ? String(held.computer ?? '') : '';
  const heldKey = held ? JSON.stringify([heldComputer, set.hold ?? null, heldRealms]) : '';
  // Observed after commit, never during render: a render React drops must not move the watch.
  useEffect(() => {
    const shown: ShownHold | null = held ? { computer: heldComputer, realms: heldRealms, hold: set.hold } : null;
    if (shown && shown.computer === c?.id) markEnding(shown);
    watch.seen(shown, c?.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey, c?.id]);
  const dismissHeld = () => watch.dismiss(set.dismiss);
  const settling = set.held !== null || ending !== null;
  const before = base ?? c?.realm_ids ?? [];
  const dirty = picked.length !== before.length || picked.some((r) => !before.includes(r));
  // Leaving the import flow's step (Back, or a close) keeps nothing of it: it asks only while the person's ticks differ
  // from the ones it opened with. While a save is held or settling the ticks were already sent: Back goes at once (the
  // sent change stays tracked) and nothing asks. Elsewhere a close asks over any unsaved change, as before. Save's own
  // eligibility (a change from the stored realms, at least one realm) is the footer's `dirty`, unchanged.
  const importing = onBack !== undefined;
  const changedHere = !sameSet(picked, opened);
  const closeAsks = importing ? changedHere && !settling : dirty && picked.length > 0 && !settling;
  const back = onBack ? () => (settling || !changedHere ? onBack() : setAskBack(true)) : undefined;
  // A held or settling save withdraws an open Back question: nothing is left to drop.
  useEffect(() => { if (settling) setAskBack(false); }, [settling]);
  return (
    <Drawer overlayId="computers-realms" resizeKey="computers-realms" height="fit"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('realmsd.title', { name: c?.name ?? '' })}
      subtitle={t('realmsd.lede')}
      {...(back ? { onBack: back, backLabel: t('importd.back') } : {})}
      size="sm"
      dirty={closeAsks}
      footer={
        <FormFooter
          dirty={dirty && picked.length > 0 && !settling}
          submitDisabled={settling}
          busy={set.busy || pre === 'reading'}
          outcome={set.held ? undefined : set.outcome}
          error={refusal(set.outcome)}
          onCheck={async () => { await set.check(); onDone(); }}
          submitLabel={t('realmsd.save')}
          onDiscard={() => { setPicked(before); setPre(null); }}
          onSubmit={() => {
            if (!c || pre === 'reading') return;
            // The set the form was built on (a row without realm_ids has none: never an empty baseline to write over).
            const from = base ?? (Array.isArray(c.realm_ids) ? c.realm_ids : null);
            const sent = picked;
            const g = gen.current.n;
            setUnreadable(false);
            setPre('reading');
            void readRealmIds(c.id, { own: true }).then((fresh) => {
              if (gen.current.n !== g) return;
              if (fresh === null) { setPre('unread'); return; }
              if (from === null || !sameSet(fresh, from)) {
                // Changed since the form was built (or never known): the form takes the fresh set, nothing is sent.
                setBase(fresh);
                setPicked(add && !fresh.includes(add) ? [...fresh, add] : fresh);
                setPre('moved');
                return;
              }
              setPre(null);
              // Sent with the set just read: the API saves only while the stored set is still that one.
              void set.run({ id: c.id, realmIds: sent, expected: fresh }).then((r) => {
                if (r.outcome === 'done') {
                  onDone();
                  onClose();
                  return;
                }
                // Changed between that read and the write (REALM_IDS_CHANGED: nothing was saved): the same as a set
                // found moved before the send. The form takes a new read; nothing is shown as refused.
                if (r.outcome === 'failed' && r.code === 'REALM_IDS_UNREADABLE' && gen.current.n === g) { setUnreadable(true); return; }
                if (r.outcome !== 'failed' || r.code !== 'REALM_IDS_CHANGED' || gen.current.n !== g) return;
                set.reset();
                setPre('reading');
                void readRealmIds(c.id, { own: true }).then((again) => {
                  if (gen.current.n !== g) return;
                  if (again === null) { setPre('unread'); return; }
                  setBase(again);
                  setPicked(add && !again.includes(add) ? [...again, add] : again);
                  setPre('moved');
                });
              });
            });
          }}
        />
      }
    >
      {set.held ? (
        <Held kind="realms" name={c?.name ?? ''} elsewhere={set.elsewhere} onCheck={async () => { await set.check(); onDone(); }} onDismiss={dismissHeld} />
      ) : (
      <div className={s.stack}>
        {/* The kit's picker: its live line says how many realms the computer will show in, or asks for one. No
            minPicked: unticking the last realm is allowed and Save waits (dirty needs a pick), as before. */}
        <PickerPanel
          label={t('col.realms')}
          mode="multi"
          items={realms?.map((r) => ({
            id: r.id,
            label: r.name,
            facts: [typeof r.computers === 'number' ? t('realmsd.count', { count: r.computers }) : null, r.id === now ? t('realmsd.now') : null].filter(Boolean).join(' · ') || undefined,
            lead: <RealmDot color={r.color} />,
          }))}
          value={picked}
          onChange={setPicked}
          searchLabel={t('realmsd.search')}
          emptyText={t('realmsd.none')}
          summary={(n) => (n === 0 ? t('realmsd.atLeastOne') : t('realmsd.summary', { count: n, name: c?.name ?? '' }))}
          isDisabled={set.busy || settling || pre === 'reading'}
        />
        {/* One band: what the read before Save found, or (after the API could not read the stored list: its refusal and
            details are in the footer) the way on, the confirmed replacement. */}
        {pre === 'moved' || pre === 'unread' || (unreadable && picked.length > 0 && !set.busy) ? (
          <Band tone="warn" /* noDetails: the Hub's own read before Save, or a refusal whose details the footer shows */
            actions={pre === null ? <TextButton onPress={() => setRepairing(picked)}>{t('realmsd.repair')}</TextButton> : undefined}>
            {t(pre === 'moved' ? 'realmsd.moved' : pre === 'unread' ? 'realmsd.unread' : 'realmsd.unreadable', { name: c?.name ?? '' })}
          </Band>
        ) : null}
        <ConfirmDialog
          overlayId="computers-realms-repair"
          isOpen={repairing !== null && unreadable}
          onOpenChange={(o) => { if (!o) setRepairing(null); }}
          tone="danger"
          title={t('realmsd.repairTitle')}
          body={t('realmsd.repairBody', { name: c?.name ?? '', realms: (repairing ?? []).map((id) => realms?.find((r) => r.id === id)?.name ?? id).join(', ') })}
          confirmIcon="realm"
          confirmLabel={t('realmsd.repairGo')}
          onConfirm={() => {
            const sent = repairing;
            setRepairing(null);
            if (!c || sent === null || sent.length === 0) return;
            setUnreadable(false);
            // The whole set, with no expected_realm_ids: once, under the write's own lock, hold and proof.
            void set.run({ id: c.id, realmIds: sent }).then((r) => {
              if (r.outcome === 'done') { onDone(); onClose(); }
            });
          }}
        />
        {picked.length > 0 ? <QuietNote>{t('realmsd.note')}</QuietNote> : null}
        {rename || newRealm ? (
          <Row gap={3} wrap>
            {rename ? <Button size="sm" variant="ghost" onPress={() => rename()}>{t('realmsd.rename')}</Button> : null}
            {newRealm ? <Button size="sm" variant="ghost" icon="plus" onPress={() => go(newRealm.href)}>{t('realmsd.newRealm')}</Button> : null}
          </Row>
        ) : null}
      </div>
      )}
      {/* Outside the held switch: a Back question is never left mounted only in a form that went away. */}
      <ConfirmDialog
        overlayId="computers-realms-back"
        isOpen={askBack && onBack !== undefined && !settling}
        onOpenChange={(o) => { if (!o) setAskBack(false); }}
        title={t('importd.backAsk')}
        body={t('importd.backAskBody', { name: c?.name ?? '' })}
        confirmIcon="trash"
        confirmLabel={t('importd.backDiscard')}
        cancelLabel={t('importd.backKeep')}
        onConfirm={() => { setAskBack(false); onBack?.(); }}
      />
    </Drawer>
  );
}

/** An empty realm takes one of the account's computers. This lists the account's computers (base host: every realm
 *  and none; the first page at once, the others behind it) that the realm shown now does not hold; Next hands the pick to the Realms drawer with this
 *  realm ticked, so the only change is that drawer's own (one send; an unknown outcome held there). A computer in no
 *  realm is in no realm's list (the API: an empty realm_ids on a computer means no realm, never every realm), so it
 *  is offered too and says so. Nothing is kept after close. */
/** The rows an empty realm may take: those whose realms are known (a list of ids, empty = in no realm) and do not
 *  hold `here`. A row whose realm_ids is missing or not a list of strings is never offered: the Realms drawer starts
 *  from the row's realms and sends the whole set, so an unknown set read as "none" could drop realms it has. */
export function importableRows(rows: readonly Computer[], here: string): Computer[] {
  return rows.filter((c) => {
    const ids: unknown = c.realm_ids;
    return Array.isArray(ids) && ids.every((r) => typeof r === 'string') && !ids.includes(here);
  });
}

/** Pick a computer outside the current realm for the realm membership step. */
export function ImportDrawer({ isOpen, realms, initial, onClose, onPick }: { isOpen: boolean; realms: Realm[] | undefined; /** The computer picked before Back from its realms step. */ initial?: string; onClose: () => void; onPick: (c: Computer) => void }) {
  const t = useStrings(strings);
  const stateWord = useComputerStateWord();
  const here = useShownRealm();
  const q = useAccountComputers(isOpen);
  const [opening, setOpening] = useState(0);
  const all = useAllAccountComputers(q.isFetching || q.isError ? undefined : q.data, isOpen, opening);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!isOpen) return;
    setPicked(initial ? [initial] : []);
    // A fresh list each time it opens: a computer moved in since must not be offered from a kept answer.
    setOpening((n) => n + 1);
    void q.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const listed = all.rows ?? q.data?.rows;
  const rows = useMemo(() => (listed && !q.isError ? importableRows(listed, here) : undefined), [listed, q.isError, here]);
  const stateWords = useComputerStateWords((rows ?? []).map(computerShownState));
  const nameOf = (id: string) => realms?.find((r) => r.id === id)?.name;
  // The reason line and Next's description speak only of a list that answered and has rows: while it loads, failed or
  // is empty the body says so (its skeleton, Retry or empty line), and Next is plainly off.
  const ready = !q.isFetching && !q.isError && rows !== undefined;
  const choice = ready ? rows.find((c) => c.id === picked[0]) : undefined;
  const canPick = ready && rows.length > 0;
  return (
    <Drawer overlayId="computers-import" resizeKey="computers-import"
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      title={t('importd.title')}
      subtitle={t('importd.lede')}
      size="sm"
      reasonIcon={choice ? 'computer' : undefined}
      cancel
      // What Next does, or why it is off: the pick is named beside it.
      {...(choice ? { reason: t('importd.picked', { name: choice.name }) } : canPick ? { reason: t('importd.pickFirst') } : {})}
      primary={
        <Button variant="primary" isDisabled={!choice} {...(!choice && canPick ? { disabledReason: t('importd.pickFirst') } : {})} onPress={() => choice && onPick(choice)}>
          {t('importd.next')}
        </Button>
      }
    >
      <div className={s.stack}>
        {q.isError && (!rows || rows.length === 0) ? (
          <StateBody state={{ kind: 'failed', title: t('widget.listUnread'), error: q.error, onRetry: () => void q.refetch() }} />
        ) : (
          <PickerPanel
            label={t('importd.pick')}
            mode="single"
            items={q.isFetching && !q.isError ? undefined : rows?.map((c) => {
              const named = (c.realm_ids ?? []).map(nameOf).filter((n): n is string => !!n);
              return {
                id: c.id,
                label: c.name,
                lead: <MachineMark item={c} />,
                facts: (c.realm_ids ?? []).length === 0 ? t('importd.inNone') : named.length > 0 ? t('importd.in', { realms: named.join(', ') }) : undefined,
                aside: <StatePill computer={c} columnLabels={stateWords} />,
                // The state drawn at the row's end, for the search and for a screen reader in the terminal.
                keywords: [stateWord(computerShownState(c))],
              };
            })}
            more={all.more}
            value={picked}
            onChange={setPicked}
            searchLabel={t('importd.search')}
            emptyText={t('importd.none')}
            status={q.isError ? { error: q.error, onRetry: () => void q.refetch() } : undefined}
          />
        )}
      </div>
    </Drawer>
  );
}

/** onNewProject: leave for New project (the page brings this Copy back after it); asked first when the name was edited. */
export interface CopyFormOpts {
  projects: Project[] | undefined;
  /** What `projects` leaves out of the account's list (data.ts useAllProjects). */
  projectsMore?: ListMore | undefined;
  projectsError?: unknown;
  projectsBusy?: boolean;
  onProjectsRetry?: () => void;
  servers: Server[] | undefined;
  onClose: () => void;
  onDone: () => void;
  /** Opens New project. Leaving drops the typed name (and, with `alsoLost`, edits the host form holds), so it asks first. */
  onNewProject?: () => void;
  alsoLost?: boolean;
  /** The question's body when the host is not Copy's own drawer (what is dropped, and what opens again). */
  newProjectAskBody?: string;
  onCancel?: () => void;
  /** The project the copy starts on in place of its source's own (Add a computer to a project). */
  startProject?: string | undefined;
  /** Get a computer shows the fixed realm alongside its project, also in copy mode. */
  realmNote?: React.ReactNode;
  serversError?: boolean;
  serverError?: unknown;
  onServersRetry?: () => void;
}

/** Copy `c`: its runner (one copy at a time, held per source computer), fields, footer and New project question.
 *  Copy's own drawer and Get a computer's "A copy of one of yours" both draw it, so a copy is made one way. With no
 *  computer it is inert: nothing to send, and the footer's Make copy stays off. */
export function useCopyForm(c: Computer | null, o: CopyFormOpts) {
  const t = useStrings(strings);
  const shownRealm = useShownRealm();
  // The realm the copy lands in, as a create's (data.ts useHostRealm): a token session's pinned realm, else the realm
  // shown; undefined is the base host ('all' in the held change).
  const hostRealm = useHostRealm();
  // The page's list (the same read the table shows), for `before` at the press.
  const listed = useComputers().data;
  // Typed by the copy's own variables: inferred from `vars` alone it would take only the four sent keys, and the press
  // passes `before` and `realm` too (CopyVars, never sent).
  const copy = useRunner<CopyVars>(useCopy(), {
    lock: 'computer.copy',
    change: 'copy',
    pick: (i) => c !== null && i.computer === c.id,
    vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? ''), project: String(i.project ?? ''), server: '' }),
  });
  const [name, setName] = useState('');
  const [suggested, setSuggested] = useState('');
  const [newAsk, setNewAsk] = useState(false);
  const [project, setProject] = useState('');
  const [server, setServer] = useState('');
  // Only the computer's own server: a copy stays on its machine (logic.ts copyRoom).
  const room = useMemo(() => (c ? copyRoom(o.servers, c) : []), [o.servers, c]);
  // Under the Server field: while the servers are still being read (the drawer reads them again as it opens), that they
  // are, never "no room" (nothing is known yet); then the one server a copy goes on, or that it has no room.
  // A paid server that takes no computer now (a payment due, on hold, being set up or changed) says that, in the words
  // Get a computer uses: it is not out of room.
  const wait = c ? copyWait(o.servers, c) : null;
  const serverNote = o.servers === undefined ? t('state.loading') : room.length ? t('copyd.sameServer', { name: c?.name ?? '' }) : wait ? paidWaitWords(t, wait) : t('copyd.noServer', { name: c?.name ?? '' });
  // The standalone Copy drawer keeps its own Select.
  const serverRows = useMemo(() => serverOptions(room, { t: t as unknown as (k: string, v?: Record<string, string | number>) => string, computers: undefined, inRealm: shownRealm !== 'all', market: false }), [room, t, shownRealm]);
  useEffect(() => {
    if (!c) return;
    const sug = `${c.name}-copy`.slice(0, 100);
    setSuggested(validName(sug) ? sug : '');
    setName(validName(sug) ? sug : '');
    setProject(o.startProject ?? c.project_id);
    setServer(room[0]?.id ?? '');
    copy.reset();
    // Once per source computer: a list read again behind the form never takes back what the person typed or picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  // The server is picked again only when the one shown is no longer offered (or none was offered yet).
  useEffect(() => {
    if (!c || room.some((x) => x.id === server)) return;
    setServer(room[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, room, server]);
  // The copy is made in this realm, which refuses a project it does not hold (ProjectPick).
  const pick = realmProject(o.projects, o.projectsError, o.projectsBusy, project, shownRealm, c?.project_id ?? '', o.projectsMore);
  const { dest, state: projectState } = pick;
  // A successful list can omit a shared server. A failed list cannot prove an omission.
  // A paid server can still be known from its own read even when the rental list failed.
  const selectedServer = room.find((x) => x.id === server);
  const { late, retry: retryServers } = useServersLate(c !== null && !o.serversError && o.servers === undefined, o.onServersRetry);
  const unread = (!!o.serversError || late) && !wait && !o.servers?.some((x) => x.id === selectedServer?.id);
  const valid = c !== null && validName(name) && projectState === 'ok' && !!selectedServer && !unread;
  const inRealm = realmRefused(copy.outcome, shownRealm);
  // Only a typed name is lost by leaving (the rest comes back from the computer when this Copy opens again). Not
  // offered while the copy is being sent or held: its answer closes this drawer, and with it the New project opened.
  const canLeave = !copy.busy && !copy.held;
  // A held copy's name was sent: it is no unsaved edit (Copy's own drawer is not dirty while held either).
  const edited = c !== null && name !== suggested && !copy.held;
  const toNewProject = o.onNewProject && canLeave ? () => (edited || o.alsoLost ? setNewAsk(true) : o.onNewProject?.()) : undefined;
  const submit = () => {
    if (!c || !valid || copy.held) return;
    // Every computer the list shows now: a read-back proves the copy only by a row not among them (data.ts
    // copyMadeNew), so a copy to a taken name, refused, is never read as made, nor is one whose name a listed computer
    // takes later. With no list read yet, or a list that may not be the whole list (a full page: data.ts pressBefore),
    // there is none, and no read proves it. The realm it lands in goes with them (pressRealm: 'all' when the page
    // names no realm API domain, as core then sends it to the base host, where the copy takes its source's realms).
    const before = pressBefore(listed);
    void copy.run({ id: c.id, name, project: dest, server, realm: pressRealm(hostRealm), ...(before ? { before } : {}) }).then((r) => {
      if (r.outcome === 'done') {
        o.onDone();
        o.onClose();
      }
    });
  };
  const copyErr = refusal(copy.outcome);
  const copyInfo = useErrorInfo(copyErr);
  const copyFailedDetail = inRealm && copyErr ? [copyInfo ? errorSentence(copyInfo) : null, t('copyd.realmRefused')].filter(Boolean).join(' ') : undefined;
  const reason = !o.onCancel || copy.held || valid ? undefined : copyReason(t, {
    source: c !== null, named: validName(name), unread, loading: o.servers === undefined, wait, hasServer: !!selectedServer, projectState,
  });
  const footer: FormFooterProps = {
    onCancel: o.onCancel,
    dirty: o.onCancel ? edited : valid && !copy.held,
    requireDirty: !o.onCancel,
    submitDisabled: !valid || copy.held !== null,
    ...(reason ? { reason, explain: true } : {}),
    busy: copy.busy,
    outcome: copy.held ? undefined : copy.outcome,
    failedDetail: copyFailedDetail,
    onCheck: async () => { const ok = await copy.check(); o.onDone(); if (ok) o.onClose(); },
    submitLabel: t('copyd.go'),
    onSubmit: submit,
  };
  // The list shows a row that may be the held copy but does not say where it came from (copyOriginUnsaid): no read
  // here can confirm it, and the band says so. The hold and its warned Stop tracking are unchanged.
  const heldName = copy.held ? String(copy.held.name ?? '') : '';
  const unsaid = copyOriginUnsaid(copy.held, listed);
  const held = copy.held ? (
    <Held kind="copy" name={heldName} {...(unsaid ? { text: t('held.copyUnsaid', { name: heldName }) } : {})} elsewhere={copy.elsewhere} onCheck={async () => { const ok = await copy.check(); o.onDone(); if (ok) o.onClose(); }} onDismiss={copy.dismiss} />
  ) : null;
  // Everything the copy sent is locked while it is in flight (the kit Form locks its fields while busy): a change
  // would show but never be sent. Enter sends the same guarded copy as the footer.
  const body = c ? (
    <Form busy={copy.busy} onSubmit={submit}>
      <TextField label={t('field.name')} value={name} onChange={setName} description={t('field.nameRule')} errorMessage={name && !validName(name) ? t('field.nameRule') : undefined} />
      <Select label={t('field.server')} value={server || undefined} onChange={setServer} options={serverRows} description={unread ? undefined : serverNote} />
      {unread ? <ServerReadError error={o.serverError} retry={retryServers} /> : null}
      <ProjectPick pick={pick} onChange={setProject} onRetry={o.onProjectsRetry} error={o.projectsError} outsideText={t('copyd.projectOutside')} noneText={t('copyd.noProject')} sameText={t('copyd.sameProject', { name: c.name })} onNewProject={toNewProject} inRealm={shownRealm !== 'all'} />
    </Form>
  ) : null;
  // The same fields as rows of a SettingGroup (Get a computer draws its copy mode with them; Copy's own drawer keeps
  // `body`). The caller's group names each row, so the fields carry the name without a second visible label; the
  // caller locks them while the copy is sent (the kit Form around its group) and sends with `submit`. The project is
  // always shown when it is settled, also when the list holds one; every other state is ProjectPick's own.
  const projectChoices = [...pick.listed.map((p) => ({ id: p.id, name: p.name, color: computerColor(p) ?? undefined })), ...(pick.own && c ? [{ id: pick.own, name: t('copyd.sameProject', { name: c.name }) }] : [])];
  const rows = c ? (
    <>
      <SettingRow label={t('field.name')} data-create-row="name" help={validName(name) ? t('field.nameRule') : undefined}>
        {(ids) => <TextField aria-label={t('field.name')} aria-describedby={ids.helpId} value={name} onChange={setName} errorMessage={!validName(name) ? t('field.nameRule') : undefined} />}
      </SettingRow>
      <SettingRow label={t('create.where')} data-create-row="server" align="start">
        {unread ? <ServerReadError error={o.serverError} retry={retryServers} /> : wait ? <PaidNotice wait={wait} /> : o.servers !== undefined && !room.length ? (
          <QuietNote>{t('create.copyFull', { name: c.name })}</QuietNote>
        ) : (
          <ServerPicker servers={o.servers === undefined ? undefined : room} value={server} onChange={setServer} inRealm={shownRealm !== 'all'} />
        )}
      </SettingRow>
      <SettingRow label={t(o.realmNote ? 'create.projectRealm' : 'field.project')} help={projectState === 'ok' ? t('create.accessHelp') : undefined} align="start" data-create-row="project">
        <Stack gap={2}>
          {projectState === 'ok' && c ? (
            <>
              <ProjectPicker label={t('field.project')} projects={projectChoices} more={pick.more} value={dest || undefined} onChange={setProject} />
              {toNewProject ? (
                <Row>
                  <Button size="sm" variant="ghost" icon="plus" onPress={toNewProject}>{t(shownRealm !== 'all' ? 'create.newProject' : 'proj.new')}</Button>
                </Row>
              ) : null}
            </>
          ) : c ? (
            // A pick owed, no project, a list unread or loading: ProjectPick's own states and words.
            <ProjectPick pick={pick} onChange={setProject} onRetry={o.onProjectsRetry} error={o.projectsError} outsideText={t('copyd.projectOutside')} noneText={t('copyd.noProject')} sameText={t('copyd.sameProject', { name: c.name })} onNewProject={toNewProject} inRealm={shownRealm !== 'all'} />
          ) : null}
          {o.realmNote}
        </Stack>
      </SettingRow>
    </>
  ) : null;
  const dialogs = (
    <ConfirmDialog overlayId="computers-new-project-ask"
      isOpen={newAsk}
      onOpenChange={(open) => !open && setNewAsk(false)}
      title={t('create.newProjectAskTitle')}
      body={o.newProjectAskBody ?? t('copyd.newProjectAskBody', { name: c?.name ?? '' })}
      confirmIcon="arrow-left"
      confirmLabel={t('create.newProjectAskGo')}
      onConfirm={() => {
        setNewAsk(false);
        if (canLeave) o.onNewProject?.();
      }}
    />
  );
  return { held, body, rows, submit, name, server, selectedServer, valid, project: dest, footer, error: copyErr, dialogs, busy: copy.busy, isHeld: copy.held !== null, edited, dirty: name.trim() !== '' && !copy.held };
}

/** Configure a copy and verify that its project is available. */
export function CopyDrawer({ c, projects, projectsMore, projectsError, projectsBusy, onProjectsRetry, servers, serversError, serverError, onServersRetry, onClose, onDone, onNewProject }: DrawerProps & Pick<CopyFormOpts, 'serversError' | 'serverError' | 'onServersRetry'> & { projects: Project[] | undefined; projectsMore?: ListMore | undefined; projectsError?: unknown; projectsBusy?: boolean; onProjectsRetry?: () => void; servers: Server[] | undefined; onNewProject?: () => void }) {
  const t = useStrings(strings);
  const form = useCopyForm(c, { projects, projectsMore, projectsError, projectsBusy, onProjectsRetry, servers, serversError, serverError, onServersRetry, onClose, onDone, ...(onNewProject ? { onNewProject } : {}) });
  return (
    <>
    <Drawer overlayId="computers-copy" resizeKey="computers-copy"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('copyd.title', { name: c?.name ?? '' })}
      subtitle={t('copyd.lede', { name: c?.name ?? '' })}
      size="sm"
      dirty={form.dirty}
      footer={<FormFooter {...form.footer} error={form.error} />}
    >
      {form.held ?? <div className={s.stack}>{form.body}</div>}
    </Drawer>
    {form.dialogs}
    </>
  );
}

/** A typed port as the API takes it: digits only, 1 to 65535 (the rule links.alias's reader keeps); null for anything else. */
const typedPort = (v: string): number | null => {
  const n = /^[0-9]{1,5}$/.test(v) ? Number(v) : 0;
  return n >= 1 && n <= 65535 ? n : null;
};
/** The most listening ports offered under the Port field (the kit's SuggestionActions holds at most eight). */
const PORT_SUGGESTIONS = 8;

/**
 * Create an alias for a web port. With `port` it is that port's drawer (a port row, a link from another page). With no
 * port (the Aliases section's own button, links.alias without a port) the person types one: any port from 1 to 65535,
 * with nothing running on it. The computer's listening web ports are offered under the field as shortcuts that fill
 * it; they never decide whether the alias can be made.
 */
export function AliasDrawer({ c, port: preset, onClose, onDone }: DrawerProps & { port: number | null }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const ask = preset === null;
  const [typed, setTyped] = useState('');
  const port = preset ?? typedPort(typed);
  // The held create this drawer shows: its own port's; with no port given, any port alias of this computer that may
  // have gone through (a script alias's identity has no port), so reopening the drawer cannot hide it behind an empty form.
  // The computer's aliases at the press: a create's `before` (data.ts aliasesBefore: none until the list was read), so
  // only a new alias proves it.
  const aliasRead = useAliases(c?.id);
  const create = useRunner(useCreateAlias(), { lock: 'proxy.alias', change: 'aliasCreate', pick: (i) => i.computer === c?.id && (ask ? typeof i.port === 'number' : i.port === preset), vars: (i) => ({ id: String(i.computer ?? ''), port: Number(i.port), name: String(i.name ?? ''), before: keptBefore(i.before) }) });
  // A suggested name fills the field; only a name the person typed counts as a change to discard.
  const [suggested, setSuggested] = useState('');
  const [name, setName] = useState('');
  useEffect(() => {
    const first = suggestAliasName();
    setSuggested(first);
    setName(first);
    setTyped('');
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, preset]);
  // A port Hoody uses gets no alias, from any way in (Ports, a tunnel's menu, a link, a typed port): a Hoody kit program's, or one of
  // Hoody's own (the terminal, a desktop, a hoody-* program: the listeners' system ports), refused when the computer's listeners say
  // so. Nothing is sent while a read is out, a refresh of a held answer included (a Hoody port must not slip through before it
  // answers); a read that failed refuses nothing (the hub is not where aliases are enforced).
  // The listeners are read only while the computer runs (as the Ports tab does): a computer that is not running has none, so
  // there is nothing to wait for and nothing to refuse. A port nothing listens on is never Hoody's by this rule.
  const running = c !== null && bucket(c.status) === 'running';
  const runtime = useRuntime(c?.id, running);
  const listenersRead = !running || ((runtime.data !== undefined || runtime.isError) && !runtime.isFetching);
  // A typed port is also checked against the fixed list of the ports the Hoody kits are reached on (Firewall.logic KIT_PORTS, the
  // API's defaults), whatever the computer's state: a stopped computer has no listeners to say so.
  const kitPort = ask && port !== null && KIT_PORTS.includes(port);
  const hoodyPort = kitPort || (running && port !== null && (!!runtime.data?.yours.some((l) => l.port === port && l.kit) || !!runtime.data?.system.includes(port)));
  const problem = aliasProblem(name);
  const valid = problem === null && port !== null && !hoodyPort && listenersRead;
  const typedSomething = (name.trim() !== '' && name !== suggested) || (ask && typed !== '');
  // Make alias is off while a box is empty or the computer's listeners are still read: the footer says which (a bad value
  // shows at its own field; a held or sent create says its own outcome).
  const need = create.held || create.busy ? undefined : ask && typed === '' ? t('aliasd.needPort') : name === '' ? t('aliasd.needName') : port !== null && !hoodyPort && problem === null && !listenersRead ? t('aliasd.reading', { name: c?.name ?? '' }) : undefined;
  // Shortcuts only: the person's own web ports that listen now. Never a Hoody kit port (it would be refused).
  const listening = ask && running ? (runtime.data?.yours ?? []).filter((l) => l.kind === 'web' && !l.kit).slice(0, PORT_SUGGESTIONS) : [];
  function another() {
    let next = suggestAliasName();
    for (let i = 0; i < 3 && next === name; i++) next = suggestAliasName();
    setSuggested(next);
    setName(next);
  }
  return (
    <Drawer overlayId="computers-alias" resizeKey="computers-alias" height="fit"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={ask ? t('alias.make') : t('aliasd.title', { port: preset ?? 0 })}
      /* With no port given, the lede says the port can be any, with nothing running on it yet; the Port field has no help
         line of its own (its rule shows as its error). */
      subtitle={ask ? t('aliasd.ledeAny') : t('aliasd.lede')}
      size="sm"
      dirty={typedSomething && !create.held}
      footer={
        <FormFooter
          dirty={typedSomething && !create.held}
          requireDirty={false}
          submitDisabled={create.held !== null || !valid}
          busy={create.busy}
          outcome={create.held ? undefined : create.outcome}
          error={refusal(create.outcome)}
          reason={need}
          onCheck={async () => { const ok = await create.check(); onDone(); if (ok) onClose(); }}
          submitLabel={t('aliasd.go')}
          onSubmit={() => {
            if (!c || port === null || !valid || hoodyPort) return;
            void create.run({ id: c.id, port, name, before: aliasesBefore(aliasRead) }).then((r) => {
              if (r.outcome === 'done') {
                onDone();
                onClose();
              }
            });
          }}
        />
      }
    >
      {create.held ? (
        <Held kind="aliasCreate" name={String(create.held.name ?? '')} elsewhere={create.elsewhere} onCheck={async () => { const ok = await create.check(); onDone(); if (ok) onClose(); }} onDismiss={create.dismiss} />
      ) : hoodyPort && !ask ? (
        <Notice>{t('aliasd.kit', { port: port ?? 0 })}</Notice>
      ) : (
      <div className={s.stack}>
        {ask ? (
          <>
            {/* Any port: a typed Hoody port is refused here, in the field, so the person can type another. */}
            <TextField
              label={t('aliasd.port')}
              value={typed}
              onChange={(v) => setTyped(v.trim())}
              inputMode="numeric"
              errorMessage={hoodyPort ? t('aliasd.kit', { port: port ?? 0 }) : typed !== '' && port === null ? t('aliasd.portRule') : undefined}
            />
            <SuggestionActions label={t('aliasd.listening')} actions={listening.map((l) => ({ id: `port-${l.port}`, label: String(l.port), literal: true, onPress: () => setTyped(String(l.port)) }))} />
          </>
        ) : null}
        {port !== null ? (
          <Stack gap={2}>
            {c ? (
              <Facts
                layout="spec"
                label={t('aliasd.verdict')}
                items={[
                  {
                    label: t('aliasd.verdict'),
                    value: <CodeLine value={maskUrl(portUrl(c, port).replace(/^https:\/\//, ''))} copy={portUrl(c, port)} copyLabel={t('aliasd.copy')} />,
                  },
                ]}
              />
            ) : null}
            <QuietNote>{t('aliasd.current')} {t('aliasd.reminder')}</QuietNote>
          </Stack>
        ) : null}
        <TextField
          label={t('aliasd.name')}
          value={name}
          onChange={(v) => setName(v.toLowerCase())}
          description={t('aliasd.rule')}
          errorMessage={name && problem ? t(problem === 'reserved' ? 'aliasd.reserved' : 'aliasd.rule') : undefined}
          suffix={<IconButton icon="reload" size="sm" variant="ghost" label={t('aliasd.suggest')} onPress={another} />}
        />
        <Why question={t('aliasd.guessWhy')} faq={{ item: byId.ownDomain, label: t('aliasd.domainMore') }}>
          {t('aliasd.guess')}
        </Why>
        <PropagatingNote variant="created" />
      </div>
      )}
    </Drawer>
  );
}

/** Ask before removing an alias from the computer. */
export function RemoveAlias({ c, alias, onClose, onDone }: DrawerProps & { alias: string | null }) {
  const t = useStrings(strings);
  const remove = useRunner(useRemoveAlias(), { lock: 'proxy.alias', change: 'aliasRemove', guess: aliasSender, pick: (i) => i.alias === alias, vars: (i) => ({ id: String(i.computer ?? ''), alias: String(i.alias ?? '') }) });
  // The drawer stays mounted between openings: each opening starts clean, never with an earlier removal's outcome.
  useEffect(() => {
    if (alias !== null) remove.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alias]);
  // The alias's name, never its id (the row action passes the id). Once the list no longer holds it (a removal checked
  // back, a read reloading) the name it showed stays; with no name ever read the title is a plain "Remove".
  const listedName = useAliases(c?.id).data?.find((a) => a.id === alias)?.name;
  const known = useRef<{ id: string; name: string } | null>(null);
  if (alias !== null && listedName !== undefined) known.current = { id: alias, name: listedName };
  const aliasName = listedName ?? (known.current && known.current.id === alias ? known.current.name : undefined);
  return (
    <Drawer overlayId="computers-alias-remove" resizeKey="computers-alias-remove"
      isOpen={c !== null && alias !== null}
      onOpenChange={(o) => !o && onClose()}
      title={aliasName !== undefined ? t('aliasr.title', { name: aliasName }) : t('alias.remove')}
      size="sm"
      footer={
        <FormFooter
          dirty={!remove.held}
          submitDisabled={remove.held !== null}
          busy={remove.busy}
          outcome={remove.held ? undefined : remove.outcome}
          error={refusal(remove.outcome)}
          onCheck={async () => { const ok = await remove.check(); onDone(); if (ok) onClose(); }}
          tone="danger"
          submitLabel={t('alias.remove')}
          onSubmit={() => {
            if (!c || alias === null) return;
            void remove.run({ id: c.id, alias }).then((r) => {
              if (r.outcome === 'done') {
                onDone();
                onClose();
              }
            });
          }}
        />
      }
    >
      {remove.held ? (
        <Held
          kind="aliasRemove"
          name={aliasName ?? ''}
          elsewhere={remove.elsewhere}
          onCheck={async () => { const ok = await remove.check(); onDone(); if (ok) onClose(); }}
          onDismiss={remove.dismiss}
        />
      ) : (
        // The one warning: what stops, and the DNS record to delete first when a domain points at this alias.
        <Band tone="danger" /* noDetails: says what removing does; nothing was sent */>
          {t('aliasr.body')} {t('aliasr.cname')}
        </Band>
      )}
    </Drawer>
  );
}
