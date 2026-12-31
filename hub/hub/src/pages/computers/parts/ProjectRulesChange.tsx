// Change a project's access rules:
// No project rules, Only my IP, Only these IPs or Private, offered over a document that is one of them (projectMode) to the owner
// and to a Full control member. Save… reads the rules again and, for the owner, the project's computers with whether
// each keeps rules of its own; any read failing: no confirm. Rules that read differently from what was shown are
// shown again and need a second press (as the computer drawer's "Use only the project's rules"). The confirm always
// opens with the chosen mode's line, then the owner's counts "of the computers shown" or, for a member, that they
// are not counted here, then the lines every confirm carries; never a promise for a computer with rules of its own.
//
// The write goes with If-Match, the version read at the press: 412 means changed elsewhere, nothing changed here. A
// lost answer is held by core (lock project.rules, base host, every realm view) and only a fresh read of the rules
// frees it (projectWriteVerdict, in core); Check again never sends again. For a held write the tab shows only core's
// state, by hold token: the band while a token is held, and one neutral line once the token it showed is gone (core
// does not say how it ended, so neither does the tab). An answer this tab got (saved, 412, a refusal) belongs to the
// attempt that got it and goes as soon as a hold is shown or the token changes. The tracking stays while the rules
// can't be read or read as set elsewhere; only the choices and Save need a document of the three.
// Only my IP is the address read at the press: a failed, paused or non-IPv4 read asks nothing.
// Only these IPs is a typed list (the kit's IPv4 list field, with Add my IP): it opens on the ranges the document
// holds, so none is lost unless the person deletes it; an entry the Hub can't take is named and Save stays off. Its
// confirm names every address, the ones no longer allowed, and the caller's own address when the list leaves it out
// (read at the press; a read that fails says it can't tell and still asks: the list may be for another place).
//
// "Also open to everyone" (AccessSites.tsx) stands under every choice that closes: ports only, since a project has no
// computer of its own whose websites could be named. A document in any other form is replaced only as a whole: "Replace
// these rules" shows the choices over it, asks with before and after, and keeps the old document until the person says that
// the new rules work (AccessReplace.tsx, access.kept.ts).
//
// Once a save is answered, the earlier rules are not shown again: the tab says "Saving" (`onDoing`) over the picked choice
// until the rules are read at a later version.
import { heldChanges } from '@core';
import { Band, Button, ChoiceCards, ConfirmDialog, ErrorState, Row, RowNote, Stack, Tag, useStrings } from '@kit';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readProjectComputers, readStoredRules, rulesVarsOf, useClearProjectRules, useMyIp, useProjectRules, useSetProjectRules } from '../data';
import strings from '../strings.en.json';
import type { Project } from '../types';
import { forgetRules, keepRules, keptKey, keptOver, useKeptRules } from './access.kept';
import { type AccessRules, asRead, coversIp, ipsText, modeOf, parseIps, rangesIn, restoreBody, rulesPrint, sameRanges, sitesIn, V4 } from './access.logic';
import { coversSite, sameSites, type Site } from './access.sites';
import accStrings from './AccessDrawer.strings.en.json';
import { IpsList, MyIp } from './AccessDrawer';
import { KeptBand, ReplaceConfirm } from './AccessReplace';
import { NO_SITES_KNOWN, SitesPart, sitesText } from './AccessSites';
import { type ConfirmLine, counts, type IpsConfirm, projectBodyFor, projectMode, projectReplaceBody, type ProjectWant, rulesConfirmLines } from './projectPerms.logic';
import { refusal, type RefusalFacts, type RunnerResult, useRunner, useShownRealm } from './runner';
import { SaveRow } from './TabA';

type Asked = Exclude<ProjectWant, { kind: 'restore' }>;
type Kind = Asked['kind'];
/** One change as asked about: `before`: the document it replaces as a whole ("Replace these rules"). */
interface Asking { want: Asked; from: number; body: Record<string, unknown> | null; lines: ConfirmLine[]; before?: AccessRules }
const PRECONDITION = 412;
/** How often a save whose rules still read as before is read again. */
const BEHIND_MS = 2_000;
/** The ranges a document lets in when it is one of the two address choices; none otherwise. */
const rangesOf = (doc: AccessRules | undefined): string[] => rangesIn(doc ? modeOf(doc, 'no') : null);
/** The same document: version and content (what the person was shown is what they confirm), in force or not yet. */
const sameDoc = (a: AccessRules, b: AccessRules) => JSON.stringify({ ...a, onWay: undefined }) === JSON.stringify({ ...b, onWay: undefined });
/** What a project's document reads as without its hooks: they never run, and the API takes none on a project, so a document
 *  put back has none. */
const printOf = (r: AccessRules) => rulesPrint({ ...r, hooks: 0 });

export type RulesDoing = 'saving' | 'replacing' | null;

export function ProjectRulesChange({ project, doc, editable: known, replaceable, owner, onDoing }: {
  project: Project;
  /** The project's document as the tab shows it now; undefined while it can't be read. */
  doc: AccessRules | undefined;
  /** The choices and Save are offered: a document that is one of them (projectMode) and a caller who may change it. The
   *  tracking of a send shows either way. */
  editable: boolean;
  /** A document in another form, and a caller who may change it: "Replace these rules". */
  replaceable: boolean;
  /** The caller owns the project: only the owner's confirm reads and counts its computers. */
  owner: boolean;
  /** Told while a save is out, or answered and not read back yet (the tab's own sentence says "Saving" then), and while
   *  other rules are being replaced (the tab's description says how that goes). */
  onDoing: (doing: RulesDoing) => void;
}) {
  // A save that was answered and is not read back yet: the version it was sent over.
  const [behindFrom, setBehindFrom] = useState<number | null>(null);
  const behind = behindFrom !== null && !!doc && doc.version <= behindFrom;
  // "Replace these rules" was pressed.
  const [replacing, setReplacing] = useState(false);
  const replaceOn = replacing && replaceable;
  const editable = known || replaceOn;
  const t = useStrings(strings);
  const tt = useStrings(accStrings);
  const rules = useProjectRules(project, true);
  const mode = doc ? projectMode(doc) : null;
  const shownMode = doc ? modeOf(doc, 'no') : null;
  const theirs = shownMode?.kind === 'myIp' && shownMode.group !== undefined;
  const [choice, setChoice] = useState<Kind | null>(null);
  const me = useMyIp(editable && (choice === 'myIp' || theirs || replaceOn));
  // The address in use now: only a read that answered and is not failing or waiting (a failed refresh keeps the
  // earlier answer cached; that address may be one the person no longer uses).
  const ipFailed = me.isError || me.fetchStatus === 'paused';
  const ip = !ipFailed && me.data?.version === 4 ? me.data.ip : null;
  // One address another author let in is "my IP" only while it is the person's own: any other is a list of one.
  const current: Kind | null = !known || mode === null || mode === 'advanced' ? null
    : theirs && shownMode?.kind === 'myIp' && ip !== null && ip !== shownMode.ip ? 'ips' : mode;
  // The person's own pick stays through re-reads (a press that found the rules changed asks for a second press of the
  // same pick); until they pick, or once their send is through, the choice follows the document.
  const [picked, setPicked] = useState(false);
  // pick: stable per project (core's runner re-reads its holds when it changes).
  const [pickSet] = useState(() => (i: Record<string, unknown>) => i.project === project.id && i.want !== 'none');
  const [pickClear] = useState(() => (i: Record<string, unknown>) => i.project === project.id && i.want === 'none');
  const set = useRunner(useSetProjectRules(), { lock: 'project.rules', change: 'projectRulesSet', pick: pickSet, vars: rulesVarsOf });
  const clear = useRunner(useClearProjectRules(), { lock: 'project.rules', change: 'projectRulesClear', pick: pickClear, vars: rulesVarsOf });
  const realm = useShownRealm();
  const held = set.held ?? clear.held;
  const heldRunner = set.held ? set : clear.held ? clear : null;
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<'error' | 'listFailed' | 'changed' | 'ipChanged' | 'unread' | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  // Stop tracking asks about the hold shown at its press (its runner and send token): a different hold meanwhile
  // closes the ask, and the ask frees only that one.
  const [dismissing, setDismissing] = useState<{ kind: 'set' | 'clear'; hold: string } | null>(null);
  // This tab's own answer, for the attempt (send) that got it: shown only while it is still the latest attempt and no
  // hold has been shown since.
  const attempt = useRef(0);
  const [local, setLocal] = useState<{ id: number; kind: 'saved' | 'stale' | 'notSaved'; error?: ReturnType<typeof refusal> } | null>(null);
  // The hold token this tab last showed, and whether it went (core freed it: proved, or dismissed in another tab).
  const [ended, setEnded] = useState(false);
  // A press's reads and a send belong to the moment they started: a newer press, send or Dismiss makes them write nothing.
  const step = useRef(0);
  useEffect(() => () => { step.current++; }, []);
  useLayoutEffect(() => {
    if (!picked && !held && !reading) setChoice(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the document's own choice only
  }, [current, picked]);
  // "Also open to everyone": the list as edited, or (null) the ports the document leaves open now.
  const [sitesEdit, setSitesEdit] = useState<Site[] | null>(null);
  const sitesNow = shownMode ? sitesIn(shownMode) : [];
  const sites = sitesEdit ?? sitesNow;
  const sitesChanged = choice !== null && choice !== 'none' && sitesEdit !== null && !sameSites(sitesEdit, sitesNow);
  const withSites = sites.length ? { sites } : {};
  // Until a save is read back, the pick and the edits stay drawn (off) and the rules are read again; then the tab follows
  // the document again, before the next picture.
  useEffect(() => {
    if (!behind || rules.fetchStatus !== 'idle') return;
    const again = setTimeout(() => void rules.refetch(), BEHIND_MS);
    return () => clearTimeout(again);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one more read each time the last one ended
  }, [behind, rules.fetchStatus, rules.dataUpdatedAt]);
  useLayoutEffect(() => {
    if (behindFrom === null || behind) return;
    setBehindFrom(null);
    setPicked(false);
    setTyped(null);
    setSitesEdit(null);
    setReplacing(false);
  }, [behindFrom, behind]);
  const saving = set.busy || clear.busy || behind;
  const doing = saving ? 'saving' : replaceOn ? 'replacing' : null;
  useEffect(() => { onDoing(doing); }, [onDoing, doing]);
  useEffect(() => () => onDoing(null), [onDoing]);
  // The document from before a replacement, until the person says that the new rules work.
  const keptAs = keptKey({ project: project.id });
  const old = useKeptRules(keptAs);
  const putBack = saving ? null : keptOver(old, doc);
  useEffect(() => {
    if (old && doc && doc.version > old.from && printOf(doc) === old.print) forgetRules(keptAs, old);
  }, [old, doc, keptAs]);
  // Only these IPs: the list as typed, or (null) the ranges the document holds now, so opening the choice never
  // drops an address already let in.
  const [typed, setTyped] = useState<string | null>(null);
  const held0 = rangesOf(doc);
  const listText = typed ?? ipsText(held0);
  const typedList = parseIps(listText);
  const listOk = typedList.errors.length === 0 && !typedList.tooMany && typedList.ranges.length > 0;
  // Only my IP over a stored address that is not the one in use now is a change (the person moved).
  // Only these IPs is a change when the list is not exactly the ranges the document lets in now.
  const same = !sitesChanged && (choice === 'ips' ? sameRanges(typedList.ranges, held0) : choice === current && (choice !== 'myIp' || (shownMode?.kind === 'myIp' && (shownMode.ip === ip || ip === null))));
  const want: Asked | null = !choice || same ? null
    : choice === 'ips' ? (listOk ? { kind: 'ips', ranges: typedList.ranges, ...withSites } : null)
    : choice === 'myIp' ? (ip ? { kind: 'myIp', ip, ...withSites } : null)
    : choice === 'private' ? { kind: 'private', ...withSites } : { kind: 'none' };
  const bodyOf = (d: AccessRules, w: Asked) => (replaceOn ? projectReplaceBody(d, w, project.id) : projectBodyFor(d, w, project.id));
  const writable = editable && !!doc && !!want && (want.kind === 'none' || bodyOf(doc, want) !== null);
  const busy = saving || reading;
  // Core's hold, by token. A token shown, or a new one, retires this tab's own answer, closes an open confirm and voids
  // a press still reading (nothing this tab prepared before the hold may send under it). The token going retires the
  // answer too, and, unless this tab's own Stop tracking freed it, leaves the neutral line.
  const token = held ? (heldRunner?.hold ?? 'untokened') : null;
  const shownToken = useRef<string | null>(null);
  const dropped = useRef<string | null>(null);
  useEffect(() => {
    const was = shownToken.current;
    shownToken.current = token;
    if (token !== null) {
      if (token !== was) { attempt.current++; step.current++; setLocal(null); setEnded(false); setAsking(null); setReading(false); }
    } else if (was !== null) {
      attempt.current++;
      setLocal(null);
      setEnded(dropped.current !== was);
    }
  }, [token]);
  const mine = held ? null : local && local.id === attempt.current ? local : null;
  const stale = mine?.kind === 'stale';
  const notSaved = mine?.kind === 'notSaved';
  const shown = !held && ended ? 'settled' : mine?.kind === 'saved' ? 'saved' : null;
  // The Stop tracking ask is about the hold it was pressed for: once that is not the hold shown, it is closed.
  const askHold = heldRunner && !heldRunner.elsewhere ? heldRunner.hold : undefined;
  const dismissFor = dismissing && askHold === dismissing.hold && (dismissing.kind === 'set' ? set.held : clear.held) ? dismissing : null;
  useEffect(() => {
    if (dismissing && !dismissFor) setDismissing(null);
  }, [dismissing, dismissFor]);

  async function press() {
    if (!want || !doc) return;
    const at = ++step.current;
    const shownDoc = doc;
    setNote(null);
    attempt.current++;
    setLocal(null);
    setEnded(false);
    setReading(true);
    try {
      // Only my IP: the address is read again now, and the body and the confirm are that read's.
      const [r, list, addr] = await Promise.all([
        rules.refetch(),
        owner ? readProjectComputers(project.id) : Promise.resolve(null),
        want.kind === 'myIp' || want.kind === 'ips' ? me.refetch() : Promise.resolve(null),
      ]);
      if (at !== step.current) return;
      let asked: Asked = want;
      if (want.kind === 'myIp') {
        // A failed or non-IPv4 read shows as such (MyIp, or the read error) and asks nothing.
        if (!addr || addr.isError || addr.data?.version !== 4) return;
        if (addr.data.ip !== want.ip) return setNote('ipChanged');
        asked = { ...want, ip: addr.data.ip };
      }
      const fresh = r.isError ? undefined : r.data?.[project.id];
      if (!fresh) return setNote('error');
      if (owner && list === null) return setNote('listFailed');
      if (!sameDoc(fresh, shownDoc)) return setNote('changed');
      const body = asked.kind === 'none' ? null : bodyOf(fresh, asked);
      if (asked.kind !== 'none' && !body) return;
      // Only these IPs: what the fresh document lets in that the list leaves out, and the caller's own address as this
      // press read it (a failed or paused read is no address, also over an earlier answer).
      let ips: IpsConfirm | undefined;
      // Only my IP over other addresses: the confirm names the ones that go.
      if (asked.kind === 'myIp') {
        const only = `${asked.ip}/32`;
        ips = { removed: rangesOf(fresh).filter((x) => x !== only), me: { ip: asked.ip, inside: true } };
      }
      if (asked.kind === 'ips') {
        const ranges = asked.ranges;
        const d = addr && !addr.isError && addr.fetchStatus !== 'paused' ? addr.data : null;
        ips = {
          removed: rangesOf(fresh).filter((x) => !ranges.includes(x)),
          me: d?.version === 4 && V4.test(d.ip) ? { ip: d.ip, inside: coversIp(ranges, d.ip) } : d?.version === 6 ? 'v6' : 'unknown',
        };
      }
      setAsking({ want: asked, from: fresh.version, body, lines: rulesConfirmLines(asked, list ? counts(list) : null, ips), ...(replaceOn ? { before: fresh } : {}) });
    } finally {
      if (at === step.current) setReading(false);
    }
  }

  async function send(a: { want: ProjectWant; from: number; body: Record<string, unknown> | null; before?: AccessRules }) {
    setAsking(null);
    // No attempt starts while a hold is shown (the confirm closes when one is adopted; this guards a press racing it).
    if (shownToken.current !== null) return;
    const at = ++step.current;
    const id = ++attempt.current;
    setLocal(null);
    setEnded(false);
    let keeping: Parameters<typeof forgetRules>[1];
    if (a.before && a.want.kind !== 'restore') {
      // The document that goes, passwords and keys included, read now and kept before the send: an answer that is lost
      // never loses it.
      setReading(true);
      const x = await readStoredRules({ project: project.id });
      if (at !== step.current) return;
      setReading(false);
      if (!x) return setNote('unread');
      if (x.rules.version !== a.from || rulesPrint(x.rules) !== rulesPrint(a.before)) {
        setNote('changed');
        void rules.refetch();
        return;
      }
      keeping = { stored: x.stored, print: printOf(x.rules), from: a.from, want: asRead(a.want) };
      keepRules(keptAs, keeping);
    }
    const v = { pid: project.id, want: a.want, from: a.from, ...(a.body ? { body: a.body } : {}) };
    const res = (a.want.kind === 'none' ? await clear.run(v) : await set.run(v)) as RunnerResult & RefusalFacts;
    if (keeping && res.outcome !== 'done' && res.outcome !== 'pending') forgetRules(keptAs, keeping);
    // A newer attempt, a hold shown meanwhile, or the drawer gone: this answer is no longer the tab's to show.
    if (at !== step.current || id !== attempt.current) return;
    if (res.outcome === 'done') {
      setLocal({ id, kind: 'saved' });
      // What was saved stays drawn until the rules are read at a later version (behind).
      setBehindFrom(a.from);
      void rules.refetch();
      return;
    }
    // Unknown: core holds it (the band, from the next render) or already freed it on a read that proved it.
    if (res.outcome === 'pending') {
      if (!heldChanges('project.rules', { realm }).some((h) => pickSet(h.identity as Record<string, unknown>) || pickClear(h.identity as Record<string, unknown>))) setEnded(true);
      return;
    }
    if (res.outcome !== 'failed' && res.outcome !== 'not_sent') return;
    const facts: RefusalFacts = {
      ...(typeof res.status === 'number' ? { status: res.status } : {}),
      ...(typeof res.retryAfter === 'number' ? { retryAfter: res.retryAfter } : {}),
      ...(typeof res.traceId === 'string' ? { traceId: res.traceId } : {}),
      ...(typeof res.route === 'string' ? { route: res.route } : {}),
    };
    const error = refusal({ kind: res.outcome, ...(res.code ? { code: res.code } : {}), facts });
    const isStale = res.outcome === 'failed' && (res.status === PRECONDITION || res.code === 'PRECONDITION_FAILED');
    setLocal({ id, kind: isStale ? 'stale' : 'notSaved', error });
  }

  // "Put the old rules back": the kept document, whole but for hooks (printOf), over the rules as read now.
  function restore() {
    const body = old ? restoreBody(old.stored) : null;
    if (!old || !doc || !body) return;
    delete body.hooks;
    delete body.computer;
    void send({ want: { kind: 'restore', print: old.print }, from: doc.version, body: { ...body, project: project.id } });
  }

  // Nothing to offer and nothing to track: no empty block in the tab.
  if (!editable && !replaceable && !held && !stale && !notSaved && !shown && !putBack && !note) return null;
  const line = (l: ConfirmLine) => t(l.key as never, { ...l.vars, ...(l.effect ? { effect: t(l.effect.key as never, l.effect.vars) } : {}) } as never);
  const listEdited = !sameRanges(typedList.ranges, held0) || typedList.errors.length > 0 || typedList.tooMany;
  const edited = editable && choice !== null && (sitesChanged || choice !== current || (choice === 'ips' && listEdited));
  const ipElsewhere = editable && want?.kind === 'myIp' && shownMode?.kind === 'myIp' && current === 'myIp' && shownMode.ip !== want.ip;
  // (While rules are being replaced the row stays: Discard is the way back to them.)
  const showSave = editable && !behind && held === null && (edited || ipElsewhere || replaceOn || busy || notSaved);
  const fix = !edited || writable || busy ? undefined
    : choice === 'ips' ? (listOk ? undefined : tt('acc.fix.ips'))
    : choice === 'myIp' && (ipFailed || (me.data != null && me.data.version !== 4)) ? tt('acc.fix.myIp') : undefined;
  // Why Save… is not offered yet, or what pressing it would also change, said beside it.
  const saveWhy = ipElsewhere ? tt('acc.ipNew') : fix;
  const discard = () => {
    step.current++;
    attempt.current++;
    setReading(false);
    setAsking(null);
    setTyped(null);
    setSitesEdit(null);
    setReplacing(false);
    setNote(null);
    setLocal(null);
    setEnded(false);
    setPicked(false);
    setChoice(current);
  };
  const asked = asking ? asking.lines.map(line) : [];
  // The websites the change opens or closes to everyone, said in its question (before and after say it for a replacement).
  const askSites = asking && 'sites' in asking.want ? (asking.want.sites ?? []) : [];
  const gone = !asking || asking.want.kind === 'none' ? [] : sitesNow.filter((x) => !coversSite(askSites, x));
  const siteLines = [
    ...(askSites.length ? [tt('acc.confirm.sites', { sites: sitesText(askSites, NO_SITES_KNOWN.sources, tt) })] : []),
    ...(gone.length ? [tt('acc.confirm.sitesGone', { sites: sitesText(gone, NO_SITES_KNOWN.sources, tt) })] : []),
  ];
  const flag = (k: Kind) => (current === k && choice !== null && choice !== k ? <Tag>{tt('acc.current')}</Tag> : undefined);
  // What the picked row does to the computers with rules of their own, in one line under the list, before Save…: the rows
  // say only who gets in. An address row adds its groups to their rules; the two others take the project's away, which is
  // a change only while another row is in force.
  const adds = choice === 'myIp' || choice === 'ips';
  const takes = (choice === 'none' || choice === 'private') && choice !== current;
  return (
    <Stack gap={3}>
      {replaceable && !replaceOn && !behind ? (
        <Row>
          <Button isDisabled={held !== null || busy} onPress={() => { setReplacing(true); setNote(null); attempt.current++; setLocal(null); setEnded(false); }}>{tt('acc.rep.go')}</Button>
        </Row>
      ) : null}
      {editable ? (<>
      <ChoiceCards<Kind>
        joined
        label={t('pp.rules.choice')}
        value={choice ?? undefined}
        onChange={(v) => { setChoice(v); setPicked(true); attempt.current++; setLocal(null); setEnded(false); setNote(null); }}
        isDisabled={held !== null || busy}
        options={[
          { value: 'none', icon: 'globe', picture: 'web', name:t('pp.rules.c.none'), line: t('pp.rules.c.noneHelp'), flag: flag('none') },
          {
            value: 'myIp',
            icon: 'ip',
            picture: 'home',
            name: t('pp.rules.c.myIp'),
            line: t('pp.rules.c.myIpHelp'),
            flag: flag('myIp'),
            detail: ipFailed && me.data ? <ErrorState size="compact" error={me.error} title={tt('acc.ipError')} onRetry={() => void me.refetch()} /> : <MyIp q={me} />,
          },
          {
            value: 'ips',
            icon: 'filter',
            picture: 'list',
            name: t('pp.rules.c.ips'),
            line: t('pp.rules.c.ipsHelp'),
            flag: flag('ips'),
            detail: (
              <IpsList
                value={listText}
                isDisabled={held !== null || busy}
                onChange={(up) => { setTyped((cur) => up(cur ?? ipsText(held0))); setPicked(true); attempt.current++; setLocal(null); setEnded(false); setNote(null); }}
              />
            ),
          },
          { value: 'private', icon: 'lock', picture: 'lock', name:t('pp.rules.c.private'), line: t('pp.rules.c.privateHelp'), flag: flag('private') },
        ]}
      />
      {choice !== null && choice !== 'none' ? (
        <SitesPart
          sites={sites}
          now={sitesNow}
          known={NO_SITES_KNOWN}
          onComputer={false}
          isDisabled={held !== null || busy}
          onChange={(next) => { setSitesEdit(next); setPicked(true); attempt.current++; setLocal(null); setEnded(false); setNote(null); }}
        />
      ) : null}
      {adds || takes ? <RowNote sign={{ icon: takes ? 'warn' : 'info' }}>{t(takes ? 'pp.rules.c.lose' : 'pp.rules.ledeAdded')}</RowNote> : null}
      {showSave ? (
        <SaveRow>
          {/* The rule edits' own row inside the project drawer: Discard drops the edits, Save… asks first. No Cancel here
              (a footer's Cancel would close the whole drawer). */}
          <Row gap={2} align="center" justify="end" wrap>
            {saveWhy ? <RowNote>{saveWhy}</RowNote> : null}
            {edited || notSaved || replaceOn ? (
              <Button size="sm" variant="ghost" isDisabled={set.busy || clear.busy} onPress={discard}>
                {t('pp.rules.discard')}
              </Button>
            ) : null}
            <Button size="sm" variant="primary" busy={set.busy || clear.busy} isDisabled={!writable || held !== null || busy} onPress={() => void press()}>
              {t('pp.rules.save')}
            </Button>
          </Row>
        </SaveRow>
      ) : null}
      </>) : null}
      {note ? <Band tone="warn" size="table" /* noDetails: why nothing was asked or sent, not a rejection */>{note === 'unread' ? tt('acc.rep.unread') : t(`pp.rules.${note}`)}</Band> : null}
      {held && heldRunner ? (
        <Band
          tone="warn"
          size="table"
          /* noDetails: an unknown outcome has no rejection to show; Check again reads the rules back */
          actions={heldRunner.elsewhere ? undefined : (
            <>
              <Button size="sm" onPress={() => void heldRunner.check()}>{tt('acc.held.check')}</Button>
              <Button size="sm" variant="ghost" onPress={() => { if (heldRunner.hold) setDismissing({ kind: heldRunner === set ? 'set' : 'clear', hold: heldRunner.hold }); }}>{tt('acc.held.dismiss')}</Button>
            </>
          )}
        >
          {t('pp.rules.held')}
        </Band>
      ) : null}
      {stale ? (
        <Band tone="warn" size="table" error={mine?.error} actions={<Button size="sm" onPress={() => { attempt.current++; setLocal(null); void rules.refetch(); }}>{tt('acc.stale.reload')}</Button>}>
          {t('pp.rules.stale')}
        </Band>
      ) : null}
      {notSaved ? <Band tone="danger" size="table" error={mine?.error}>{t('pp.rules.notSaved')}</Band> : null}
      {putBack && old ? <KeptBand of={old} name={project.name} project changed={putBack === 'changed'} isDisabled={held !== null || busy} onBack={restore} onForget={() => forgetRules(keptAs, old)} /> : null}
      {shown && !behind ? <Band tone="neutral" size="table" /* noDetails: the API's answer to this tab's send, or core no longer holding a write; not a rejection */>{t(`pp.rules.${shown}`)}</Band> : null}
      <ConfirmDialog sign="projects" overlayId="computers-project-rules-confirm"
        isOpen={asking !== null && !asking.before && editable && !held}
        onOpenChange={(o) => !o && setAsking(null)}
        title={t('pp.rules.confirm.title', { name: project.name })}
        body={asking ? (
          <Stack gap={3}>
            {[...asked.slice(0, 1), ...siteLines, ...asked.slice(1)].map((l) => <p key={l}>{l}</p>)}
          </Stack>
        ) : ''}
        confirmIcon="lock"
        confirmLabel={t('pp.rules.go')}
        onConfirm={() => { if (asking) void send(asking); }}
      />
      <ReplaceConfirm
        ask={asking?.before && replaceOn && !held ? { before: asking.before, body: asking.body, lines: asked } : null}
        name={project.name}
        project
        me={ip}
        onClose={() => setAsking(null)}
        onConfirm={() => { if (asking) void send(asking); }}
      />
      <ConfirmDialog sign="projects" overlayId="computers-project-rules-change-confirm-dialog"
        isOpen={dismissFor !== null}
        onOpenChange={(o) => !o && setDismissing(null)}
        title={tt('acc.held.dismissTitle')}
        body={tt('acc.held.dismissBody')}
        confirmIcon="x"
        confirmLabel={tt('acc.held.dismissGo')}
        onConfirm={() => {
          const d = dismissFor;
          setDismissing(null);
          // This render's runner frees the hold it shows (core's dismiss names it); it is the one asked about.
          const r = d ? (d.kind === 'set' ? set : clear) : null;
          if (!d || !r || r.hold !== d.hold) return;
          // The person's own decision: its going leaves no line.
          dropped.current = d.hold;
          step.current++;
          void r.dismiss();
        }}
      />
    </Stack>
  );
}

