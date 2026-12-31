// Desktop tab: the computer's desktop inside the Hub (desktop.ts says what a desktop is), drawn as one window
// (DesktopFrame.tsx DesktopWindow): a head that names the desktop, says how it is and what the tab is for, a strip of
// tools, then the screen. The frame's address is only
// the one the Hub builds itself (urls.ts desktopUrl, the same core portAddress as Connect's rows), never a server
// field, with no token. Beside it: the desktop switcher (what is open on each, and New desktop last), the
// environment picker, Reload desktop, Stop desktop, Open in a new tab (the same address) and Put on Board (the display
// the desktop opens). What it shows is only what the Hub can know: a stopped computer shows no frame; until the frame's
// load event a skeleton covers it (a cross-origin frame cannot be read, so "loaded" means only that something loaded);
// with no load event in 20 s it says so and offers the new tab. A frame holding focus keeps the keys (Hub shortcuts and
// Esc included), so a Leave desktop button sits right after it. The frame may read this device's clipboard only on a
// computer of the signed-in account's own project (core display-frame.ts): on a computer another account shares, or
// when the project's owner is not known, copying from the desktop to this device still works, pasting into it does not.
//
// Stop desktop (and switching the environment of a running desktop, which is a stop and a new start): asked first, the
// frame is taken away, then display 1600 + N is stopped and desktop N's session ended (only the shell the session list
// shows now). Both steps are needed: the desktop's address starts a desktop only with its session, so a session left
// behind would make the next open wait for a display nobody starts. A display already gone counts as stopped; busy
// and refused stop nothing; a lost answer stays unknown, and nothing is sent again until the person presses Stop
// again, which the banner says is safe (a stopped display answers that it is not running).
//
// The environment (Xfce, MATE) always stands beside the desktop's name. It is never guessed: it is the one this tab opened the desktop
// with, else the one the computer's process list shows on its display (data.ts useRunningEnvs); as long as neither says it, the field
// invites with the names. A desktop that was never opened is not started by looking at it: the first choice stands in its place.
import { COMPUTER_LOGIN, computerColor, reachOf, useChangesVersion, type Outcome } from '@core';
import { ActionMenu, Band, Button, ConfirmDialog, IconButton, LinkButton, OutcomeBanner, Row, Spinner, StateBody, UnreachableState, hubLocale, useGo, usePageLink, usePageVisible, useStrings, type MenuList, type Tone } from '@kit';
import { useWakeWord } from '@kit/pick/useWakeWord';
import { useWindowRequest } from './DetailView.windows';
import { useEffect, useRef, useState } from 'react';
import { links as appsLinks } from '../../apps/links';
import { BoardAddButton, useBoardAddEntry } from '../../board/links';
import { heldDesktopSend, readDesktopShell, sendingDesktopSend, subjectOf, useDesktopEnd, useDesktopEnvs, useDesktops, useDisplayStop, useMissingEnvs, useRunningEnvs } from '../data';
import { DESKTOP_ENVS_FALLBACK, desktopDisplay, desktopFrameAllow, isDesktopNumber, stopUndecided, type DesktopEnv } from '../desktop';
import { bucket, withoutKit } from '../logic';
import { useAsCurrent } from './elsewhere';
import { noStartReason } from './menu';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { desktopUrl, desktopViewerUrl } from '../urls';
import { DesktopFrame, DesktopPick, DesktopStage, DesktopWindow } from './inside/desktop/DesktopScreen';
import { EnvPick, FirstDesktop } from './inside/desktop/EnvPick';
import desk from './inside/desktop/strings.en.json';
import { takePicture, useLastPicture, useSavePicture } from './inside/overview/picture';
import { useDesktopsSeen } from './inside/overview/reads';
import s from './parts.module.css';
import { computerKey, forgetComputer, nextFrame, patchSlot, readSelected, readSlot, rememberedDesktops, setSelected, slotEpoch, tick, useSlotsVersion } from './desktopSlots';
import { asUnknown } from './runner';

/** What the tab shows for one desktop. `live` frames it (`gen` remounts the frame; `env` is the environment the Hub
 *  opened it with, undefined when not by a choice made here); every other phase shows no frame. */
type Phase =
  | { k: 'live'; gen: number; env?: string }
  | { k: 'stopping' }
  | { k: 'off' }
  | { k: 'busy' }
  | { k: 'failed'; error: unknown }
  | { k: 'unknown' }
  // `over`: the session end core held when this reset was recorded (absent when none was held); a later hold, here or in
  // another tab, is another end and is claimed over it. `held`: claimed from such a hold, not recorded by a Stop here:
  // which session it ended is not known, so no session is kept for it and no read decides "opened again" over it, held
  // or not any more (its outcome stays unknown until a Stop here).
  | { k: 'reset'; known: boolean; error?: unknown; held?: true; over?: string }
  | { k: 'replaced' }
  // `over`: the session end core held when the read that found the other session was sent (that read is newer than
  // it); absent when none was held.
  | { k: 'reopened'; over?: string }
  | { k: 'listed' };
/** Nothing remembered yet. `asks`: the computer is being asked whether this desktop is open. `first`: it is not. */
type Shown = Phase | { k: 'asks' } | { k: 'first' };
/** A desktop that opens has its environment after some seconds: asked again this often, for this long. */
const LOOK_MS = 3000;
const LOOK_FOR_MS = 60_000;
/** While a desktop is shown, how often it is asked whether somebody changed the environment elsewhere. */
const SEE_MS = 15_000;
// The head's state for a desktop that shows no frame (a framed one says its own: opening, open, slow).
const STATE: Record<Exclude<Shown['k'], 'live'>, { word: 'desktop.state.opening' | 'desktop.state.notRunning' | 'desktop.state.stopping' | 'desktop.state.off' | 'desktop.state.kept' | 'desktop.state.unknown' | 'desktop.state.unfinished' | 'desktop.state.maybe'; tone: Tone }> = {
  asks: { word: 'desktop.state.opening', tone: 'neutral' },
  first: { word: 'desktop.state.notRunning', tone: 'neutral' },
  stopping: { word: 'desktop.state.stopping', tone: 'neutral' },
  off: { word: 'desktop.state.off', tone: 'neutral' },
  busy: { word: 'desktop.state.kept', tone: 'warn' },
  failed: { word: 'desktop.state.kept', tone: 'warn' },
  unknown: { word: 'desktop.state.unknown', tone: 'warn' },
  reset: { word: 'desktop.state.unfinished', tone: 'warn' },
  replaced: { word: 'desktop.state.maybe', tone: 'warn' },
  reopened: { word: 'desktop.state.maybe', tone: 'warn' },
  listed: { word: 'desktop.state.maybe', tone: 'warn' },
};
type Asking = { kind: 'stop' } | { kind: 'switch'; env: DesktopEnv } | null;
// `hold`: core's hold for this very send when its answer was lost (MutationResult.hold), its token and outcome nonce.
type Sent = { outcome: Outcome; code?: string; status?: number; hold?: string };

// A send that threw (no result) may have left: read as unknown, like a lost answer.
const lost = (): Sent => ({ outcome: 'pending' });
// A refusal proves a fact only with the program's own code: a 404 or 409 from anything in between proves nothing.
const refused = (r: Sent, status: number, code: string): boolean => r.outcome === 'failed' && r.status === status && r.code === code;

/** `own`: the computer's project is known to be the signed-in account's own (DetailView). Only then may the desktop
 *  read this device's clipboard: a computer in a project another account shares runs a page that account controls.
 *  Not known counts as not own. */
export function Desktop({ c, own, canStart, onStart }: { c: Computer; own: boolean; canStart: boolean; onStart: () => void }) {
  const t = useStrings(strings);
  const wake = useWakeWord();
  const running = bucket(c.status) === 'running';
  // Open an app lives on the Programs page, which acts on the current computer: this one is made current first.
  const go = useGo();
  const asCurrent = useAsCurrent(c);
  const programsServed = usePageVisible('programs');
  const programsLink = usePageLink('programs');
  const openApp = () => {
    if (programsLink) asCurrent.first(() => { if (programsLink.kind === 'hub') go(appsLinks.launch); });
  };
  // Without the Hoody Kit there is no desktop and no program to ask about one.
  const noDesktop = withoutKit(c);
  const desktopsQ = useDesktops(c, running && !noDesktop);
  const listed = desktopsQ.data;
  const envsQ = useDesktopEnvs(c, running && !noDesktop);
  const td = useStrings(desk);
  const seenOn = useDesktopsSeen(c.id, running && !noDesktop);
  /** The desktop made here just now: until it stands, its screen says so. */
  const [made, setMade] = useState<number | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  useSlotsVersion();
  useChangesVersion();
  const displayStop = useDisplayStop();
  const desktopEnd = useDesktopEnd();
  const ck = computerKey(c);
  const n = readSelected(ck) ?? 1;
  const setN = (d: number) => setSelected(ck, d);
  const display = desktopDisplay(n);
  const last = useLastPicture(c, display, running);
  const onPicture = useSavePicture(c, display);
  const [board] = useBoardAddEntry()(subjectOf(c), { program: 'display', session: display });
  // The desktop shown, and every desktop this tab remembers a state for, stay in the switcher even when the list no
  // longer has them (a stopped desktop's session ended): Start is reached through it.
  const desktops = [...new Set([...(listed ?? [1]), n, ...rememberedDesktops(ck)])].sort((a, b) => a - b);
  const slot = readSlot<Phase>(ck, n);
  // What the tab shows. A Stop of this desktop still out (any tab), or held with its answer lost, reads "may not have
  // stopped yet" over anything remembered (this tab's own Stop shows its spinner), and a session end held reads
  // not-reset unless the remembered reset is that same hold's or the read that found another session was sent while it
  // was held ("opened again" over it; a hold recorded later, here or in another tab, is another end and reads not-reset
  // over either, claimed with its own token); what core showed is kept
  // (the first effect below), so once it answers elsewhere the desktop is never framed here again without a press:
  // Check again reads its session then. Otherwise as remembered; with nothing remembered (a first visit, a reload, a
  // computer seen restarting) a desktop that is open is framed, and one that is not waits for the first choice.
  const stopOut = sendingDesktopSend('computer.desktopStop', c.id, n) || sendingDesktopSend('computer.desktopEnd', c.id, n);
  const heldStop = !!heldDesktopSend('computer.desktopStop', c.id, n);
  const heldEnd = heldDesktopSend('computer.desktopEnd', c.id, n);
  const endSeen = (slot.phase?.k === 'reset' || slot.phase?.k === 'reopened') && slot.phase.over === heldEnd;
  const claim: Phase | null =
    slot.phase?.k === 'stopping' ? null : stopOut || heldStop ? { k: 'unknown' } : heldEnd && !endSeen ? { k: 'reset', known: false, held: true, over: heldEnd } : null;
  const isOpenThere = !desktopsQ.sessions || desktopsQ.sessions.includes(n) || !!seenOn?.has(n);
  // Never framed while the question is out: a frame starts a desktop nobody opened.
  const phase: Shown = claim ?? slot.phase ?? (desktopsQ.isLoading ? { k: 'asks' } : isOpenThere ? { k: 'live', gen: 0 } : { k: 'first' });
  // Framed once, a desktop stays framed: a later answer without it never takes it away.
  const isFound = !claim && !slot.phase && phase.k === 'live' && running && !noDesktop;
  useEffect(() => {
    if (isFound) patchSlot<Phase>(ck, n, { phase: { k: 'live', gen: 0 } });
  }, [ck, n, isFound]);
  const setPhase = (d: number, p: Phase, inc?: string | null, epoch?: string) => patchSlot<Phase>(ck, d, { phase: p, gen: tick(), ...(inc !== undefined ? { inc } : {}) }, epoch);
  // A not-reset claim always differs from what is remembered (its hold is not the remembered one's).
  const keep = claim && (claim.k === 'reset' || slot.phase?.k !== claim.k) ? claim : null;
  const listedInc = desktopsQ.incs[n];
  useEffect(() => {
    if (keep) patchSlot<Phase>(ck, n, { phase: keep, gen: tick(), inc: keep.k === 'reset' ? null : (listedInc ?? null) });
    // Runs only while something is still to be kept: its own write makes `keep` null on the next render.
  }, [ck, n, keep, listedInc]);
  // A computer seen not running (stopped, restarting): every claim about its desktops ends (useComputers does the same
  // for the Computers list while this tab is closed).
  useEffect(() => {
    if (!running) forgetComputer(ck);
  }, [running, ck]);
  // A stopped (or not reset, or unknown) desktop that the list shows: a read sent now, after the claim was made,
  // decides; only a session it shows (another one than the claim's, or for a stopped desktop any) reads "opened
  // again". The list alone never decides (an answer can land after a Stop although it left before), and a read still out
  // when the tab goes (or the claim changes) is dropped: what it answers is decided again by the next read.
  const cRef = useRef(c);
  cRef.current = c;
  const claimK = slot.phase?.k;
  const listedNow = !!desktopsQ.sessions?.includes(n);
  const heldReset = slot.phase?.k === 'reset' && !!slot.phase.held;
  const hint = !claim && listedNow && !heldReset && (claimK === 'off' || claimK === 'reset' || claimK === 'unknown');
  useEffect(() => {
    if (!hint) return;
    const seen = readSlot<Phase>(ck, n);
    const ep = slotEpoch(ck);
    const start = tick();
    const over = heldDesktopSend('computer.desktopEnd', cRef.current.id, n);
    let live = true;
    void readDesktopShell(subjectOf(cRef.current), n).then((sh) => {
      if (!live || readSlot<Phase>(ck, n).gen !== seen.gen || (seen.gen ?? 0) > start || sh === 'unread' || !sh.listed) return;
      const other = seen.phase?.k === 'off' ? sh.incarnation === null || sh.incarnation !== seen.inc : sh.incarnation !== null && sh.incarnation !== seen.inc;
      if (other) patchSlot<Phase>(ck, n, { phase: { k: 'reopened', ...(over ? { over } : {}) }, gen: tick(), inc: sh.incarnation }, ep);
    });
    return () => {
      live = false;
    };
  }, [hint, ck, n, slot.gen, listedInc]);
  const missing = useMissingEnvs(c, running && !noDesktop && envsQ.isError);
  const envs = envsQ.data ?? DESKTOP_ENVS_FALLBACK.map((e) => (missing.has(e.id) ? { ...e, installed: false } : e));
  // A program without the listing answers 404 (today's): the fallback list, silently. Any other failure says so.
  // The desktops list failed with nothing read: said, never only desktop 1 with nothing said. No answer at
  // all is the shared not-reachable line (and the environments' band, the same cause, steps aside).
  const desktopsFailed = desktopsQ.isError && !listed;
  const desktopsUnreachable = desktopsFailed && reachOf(desktopsQ.error) === 'unreachable';
  // The same for a computer that asks for a login: the first line says it, with Sign in.
  const asksLogin = [desktopsQ.error, envsQ.error].every((e) => (e as { code?: unknown } | null)?.code === COMPUTER_LOGIN);
  const listDown = !desktopsUnreachable && !(desktopsFailed && asksLogin) && envsQ.isError && (envsQ.error as { status?: number } | null)?.status !== 404;
  const [gaveUp, setGaveUp] = useState('');
  const look = phase.k === 'live' && phase.env === undefined ? `${ck}#${n}#${phase.gen}` : '';
  const [every, setEvery] = useState<number | false>(false);
  const ranOn = useRunningEnvs(c, running && !noDesktop, every).get(n);
  const isLooking = look !== '' && ranOn === undefined && gaveUp !== look;
  const isLive = phase.k === 'live';
  useEffect(() => { setEvery(isLooking ? LOOK_MS : isLive ? SEE_MS : false); }, [isLooking, isLive]);
  // What this tab opened stands until the computer was seen running it. From then on the computer's word counts: somebody may
  // change it from another browser.
  const opened = phase.k === 'live' && phase.env !== undefined ? `${ck}#${n}#${phase.gen}#${phase.env}` : '';
  const [stood, setStood] = useState('');
  const isThere = opened !== '' && phase.k === 'live' && ranOn === phase.env;
  useEffect(() => { if (isThere) setStood(opened); }, [isThere, opened]);
  useEffect(() => {
    if (!look) return undefined;
    const id = setTimeout(() => setGaveUp(look), LOOK_FOR_MS);
    return () => clearTimeout(id);
  }, [look]);
  const env = phase.k === 'live' ? (stood === opened ? ranOn ?? phase.env : phase.env ?? ranOn) : slot.chosen;
  const url = desktopUrl(c, n, phase.k === 'live' ? phase.env : undefined);
  // Loaded again, or opened in a tab of its own: with the one it runs now, not the one this tab once opened. The frame that stands keeps its address.
  const envNow = phase.k !== 'live' ? undefined : opened !== '' && stood === opened ? env : phase.env;

  // Stop desktop N, then open it with `reopen` (a switch) or leave it stopped (undefined). `again`: the person pressed
  // Stop again on a banner that said the last answer was lost, so the sends core still holds for this desktop are
  // released first (exactly those holds), and only then.
  const stopDesktop = async (d: number, reopen?: string, again = false) => {
    const v = { ...subjectOf(c), n: d };
    // Written only while this computer's memory has not ended since the press (an account change, a restart seen).
    const ep = slotEpoch(ck);
    const was = desktopsQ.incs[d] ?? null;
    const set = (p: Phase, inc: string | null = was) => setPhase(d, p, inc, ep);
    // Started again, it comes back as it was; the new choice counts once the display is gone.
    if (env !== undefined) patchSlot<Phase>(ck, d, { chosen: env }, ep);
    set({ k: 'stopping' });
    if (again) {
      const hs = heldDesktopSend('computer.desktopStop', c.id, d);
      const he = heldDesktopSend('computer.desktopEnd', c.id, d);
      if (hs) await displayStop.dismiss(v, hs).catch(() => false);
      if (he) await desktopEnd.dismiss({ ...v, incarnation: '' }, he).catch(() => false);
    }
    const r1 = asUnknown((await displayStop.mutateAsync(v).catch(lost)) as Sent);
    const undecided = (r: Sent) => stopUndecided(r, again);
    if (!(r1.outcome === 'done' || refused(r1, 404, 'DISPLAY_NOT_FOUND'))) {
      // After a lost answer even a busy display does not prove the first Stop missed: only gone (404) settles it.
      set(undecided(r1) ? { k: 'unknown' } : refused(r1, 409, 'DISPLAY_BUSY') ? { k: 'busy' } : { k: 'failed', error: r1 });
      return;
    }
    if (reopen !== undefined) patchSlot<Phase>(ck, d, { chosen: reopen }, ep);
    // The display is gone; its session is ended only as the list shows it now, and only that shell. A list that does
    // not answer or does not read, or a session whose shell it cannot name, leaves the reset undone (said so).
    const shell = await readDesktopShell(subjectOf(c), d);
    if (shell === 'unread' || (shell.listed && !shell.incarnation)) {
      set({ k: 'reset', known: true });
      return;
    }
    if (shell.listed && shell.incarnation) {
      const sent = (await desktopEnd.mutateAsync({ ...v, incarnation: shell.incarnation }).catch(lost)) as Sent;
      const r2 = asUnknown(sent);
      if (!(r2.outcome === 'done' || refused(r2, 404, 'SESSION_NOT_FOUND'))) {
        // The reset names only the hold this send left (core's answer for it); never whatever core holds now, which
        // can be another tab's later send of the same change. With none named, any held end claims not-reset.
        const over = undecided(r2) && sent.outcome === 'pending' && typeof sent.hold === 'string' && sent.hold !== '' ? sent.hold : undefined;
        set(refused(r2, 409, 'INCARNATION_MISMATCH') ? { k: 'replaced' } : undecided(r2) ? { k: 'reset', known: false, ...(over ? { over } : {}) } : { k: 'reset', known: true, error: r2 }, shell.incarnation);
        return;
      }
    }
    if (reopen !== undefined) {
      set({ k: 'live', gen: nextFrame(), env: reopen });
      return;
    }
    // No toast: the stopped desktop has its own place on screen (an ok toast only where a result has none).
    set({ k: 'off' }, shell.listed ? shell.incarnation : null);
  };

  // "May not have stopped yet" with no Stop out or held: a read sent now (after every Stop answered) says stopped (no
  // session listed) or still open (Show / Stop desktop, which asks); an unread list changes nothing.
  const checkAgain = async () => {
    const ep = slotEpoch(ck);
    const seen = readSlot<Phase>(ck, n).gen;
    const out = () => sendingDesktopSend('computer.desktopStop', c.id, n) || sendingDesktopSend('computer.desktopEnd', c.id, n) || !!heldDesktopSend('computer.desktopStop', c.id, n);
    if (out()) return;
    const sh = await readDesktopShell(subjectOf(c), n);
    if (sh === 'unread' || out() || readSlot<Phase>(ck, n).gen !== seen) return;
    setPhase(n, sh.listed ? { k: 'listed' } : { k: 'off' }, sh.listed ? sh.incarnation : null, ep);
  };

  const show = (d: number, e?: string) => {
    setMade(null);
    setPhase(d, { k: 'live', gen: nextFrame(), ...(e !== undefined ? { env: e } : {}) });
  };

  const openFirst = (id: string) => {
    show(n, id);
    setMade(n);
  };

  // Opening a desktop's address starts it (desktop.ts), so a new one is the lowest number nobody uses, with its first choice. Only over a
  // list that was read: else "New desktop" could open one that is there already. Nor one whose terminal is a plain shell: it would never start.
  let free = 1;
  while (desktops.includes(free) || desktopsQ.taken.includes(free) || seenOn?.has(free)) free++;
  const add = listed && isDesktopNumber(free) ? { label: td('new'), onPress: () => setN(free) } : undefined;
  // Under each desktop: what is open on it, and at the row's end who looks at it, where the computer says so.
  const optionOf = (d: number) => {
    const on = readSlot<Phase>(ck, d).phase?.k === 'off' ? 'off' : seenOn?.get(d);
    const line = on === 'off' ? t('desktop.state.off') : !on ? undefined : on.windows.length ? new Intl.ListFormat(hubLocale(), { style: 'short', type: 'unit' }).format(on.windows.slice(0, 3)) : td('nothing');
    return {
      value: String(d),
      label: t('desktop.n', { n: d }),
      ...(line ? { description: line } : {}),
      ...(on && on !== 'off' && on.viewers > 0 ? { aside: { text: td('viewers', { count: on.viewers }) } } : {}),
    };
  };

  const pickEnv = (id: string) => {
    const e = envs.find((x) => x.id === id);
    if (!e || e.installed === false) return;
    if (phase.k === 'live') {
      if (env !== id) setAsking({ kind: 'switch', env: e });
      return;
    }
    if (phase.k === 'first') {
      openFirst(id);
      return;
    }
    patchSlot<Phase>(ck, n, { chosen: id });
  };

  useWindowRequest('desktop-', running && !noDesktop && (desktopsQ.isPending || envsQ.isPending), (request) => {
    if (noDesktop || !running || !url || asking || phase.k !== 'live') return;
    if (request === `stop.${n}`) setAsking({ kind: 'stop' });
    else {
      const next = envs.find((e) => request === `switch.${n}.${e.id}`);
      if (next) pickEnv(next.id);
    }
  });

  if (noDesktop) return <StateBody state={{ kind: 'notHere', icon: 'info', title: t('desktop.noKit', { name: c.name || t('computer.this') }), body: t('desktop.noKit.body') }} />;
  if (!running) {
    return (
      <DesktopWindow name={t('desktop.n', { n })} lead={t('desktop.lead.away', { name: c.name })} state={{ word: t('desktop.state.notRunning'), tone: 'neutral' }}>
        <DesktopStage>
          <StateBody
            state={{
              kind: 'notHere',
              icon: 'display',
              title: t('desktop.stopped', { name: c.name }),
              body: canStart ? t('desktop.stopped.body') : noStartReason(c, t),
              // The quieter one: the computer's own Start, in its header, is the decisive one.
              quiet: true,
              action: canStart ? { id: 'desktop-computer-start', label: wake(bucket(c.status)), icon: 'play', onPress: onStart } : undefined,
            }}
          />
        </DesktopStage>
      </DesktopWindow>
    );
  }
  if (!desktopUrl(c, n)) return <StateBody state={{ kind: 'notHere', icon: 'info', title: t('desktop.noAddress'), body: t('desktop.noAddress.body') }} />;

  const busy = phase.k === 'stopping';
  const stopAgain = (
    <Button size="sm" variant="secondary" chip={false}icon="stop" onPress={() => void stopDesktop(n, undefined, true)}>
      {t('desktop.stopAgain')}
    </Button>
  );
  const notes =
    desktopsUnreachable || desktopsFailed || listDown ? (
      <>
        {desktopsUnreachable ? (
          <UnreachableState size="compact" computer={c.name} onRetry={() => void desktopsQ.refetch()} retrying={desktopsQ.isFetching} error={desktopsQ.error} />
        ) : desktopsFailed ? (
          <Band tone="warn" size="table" error={desktopsQ.error} actions={<Button size="sm" variant="ghost" busy={desktopsQ.isFetching} onPress={() => void desktopsQ.refetch()}>{t('desktop.tryAgain')}</Button>}>{t('desktop.listDown')}</Band>
        ) : null}
        {listDown ? <Band tone="neutral" size="table">{t('desktop.env.listDown')}</Band> : null}
      </>
    ) : undefined;

  const menu: MenuList = [
    ...(programsServed && programsLink ? [{ id: 'open-app', label: t('prog.launchApp'), icon: 'apps' as const, ...asCurrent.off, onAction: openApp }] : []),
    { id: 'stop', label: t('desktop.stop'), icon: 'stop', tone: 'danger', opens: true, onAction: () => setAsking({ kind: 'stop' }) },
  ];

  return (
    <DesktopWindow
      name={t('desktop.n', { n })}
      lead={t(phase.k === 'live' ? 'desktop.lead' : 'desktop.lead.away', { name: c.name })}
      state={phase.k === 'live' ? 'frame' : { word: t(STATE[phase.k].word), tone: STATE[phase.k].tone }}
      fill={phase.k === 'live'}
      switcher={
        desktops.length > 1 || add ? (
          <DesktopPick
            bare
            label={t('desktop.pick')}
            value={String(n)}
            isDisabled={busy}
            onChange={(v) => setN(Number(v))}
            options={desktops.map(optionOf)}
            add={add}
          />
        ) : undefined
      }
      env={<EnvPick envs={envs} value={env} isDisabled={busy || phase.k === 'asks'} onChange={pickEnv} />}
      reload={
        phase.k === 'live' ? (
          <IconButton size="toolbar" variant="ghost" icon="reload" label={t('desktop.reload')} onPress={() => show(n, envNow)} />
        ) : undefined
      }
      open={
        phase.k === 'live' ? (
          <LinkButton href={desktopUrl(c, n, envNow)} iconEnd="external">
            {t('desktop.open')}
          </LinkButton>
        ) : undefined
      }
      board={<BoardAddButton size="toolbar" computer={subjectOf(c)} program="display" session={desktopDisplay(n)} what={t('desktop.n', { n })} {...asCurrent.off} />}
      // Stop ends the desktop's apps: in the ⋯ menu, last in the tools, never beside Reload. It still asks first; the
      // banners' own Stop (a desktop that may still be open) stay where they are.
      more={phase.k === 'live' ? <ActionMenu size="toolbar" label={t('desktop.more', { n })} items={menu} /> : undefined}
      notes={notes}
      frameSays={desktopsFailed && asksLogin}
    >
      {phase.k === 'live' ? (
        // Keyed on the address, the reload count and the clipboard grant: another desktop, environment or a reload is a
        // new frame with its own loading and slow states, and a frame's allow list counts only when it loads, so a grant
        // that changes (the project's owner read late, or changed) is a new frame too.
        <DesktopFrame key={`${url}#${phase.gen}#${own ? 'own' : 'other'}`} url={url} allow={desktopFrameAllow([url, desktopViewerUrl(c, n)], { clipboardRead: own })} title={t('desktop.frame', { name: c.name, n })} says={made === n ? td('making', { n, name: c.name }) : undefined}
          // The bar at the desktop's foot. A terminal draws the same tools in the row above (DesktopWindow).
          view={{
            address: desktopUrl(c, n, envNow), color: computerColor(c), last, onPicture, onPause: () => void takePicture(c, display).catch(() => undefined),
            onBoard: board?.onAction, boardOff: asCurrent.why, moreLabel: t('desktop.more', { n }),
            more: [{ id: 'reload', label: t('desktop.reload'), icon: 'reload', onAction: () => show(n, envNow) }, ...menu],
          }} />
      ) : phase.k === 'asks' ? (
        <DesktopStage><Spinner /></DesktopStage>
      ) : phase.k === 'first' ? (
        <DesktopStage><FirstDesktop n={n} envs={envs} onOpen={openFirst} /></DesktopStage>
      ) : phase.k === 'stopping' ? (
        <DesktopStage>
          <Row wrap align="end">
            <Spinner />
            <span role="status" /* reason: the words are the status of the desktop being stopped; the spinner is only its mark */>{t('desktop.stopping', { n })}</span>
          </Row>
        </DesktopStage>
      ) : phase.k === 'off' ? (
        <DesktopStage>
          <StateBody
            state={{
              kind: 'notHere',
              icon: 'stop',
              title: t('desktop.off', { n }),
              body: t('desktop.off.body'),
              action: { id: 'desktop-start', label: t('desktop.start'), icon: 'play', onPress: () => show(n, slot.chosen) },
            }}
          />
        </DesktopStage>
      ) : phase.k === 'busy' ? (
        <OutcomeBanner
          // noDetails: the program said why (a screenshot in progress); nothing was stopped
          kind="failed"
          title={t('desktop.busy', { n })}
          body={
            <span className={s.row}>
              {t('desktop.busy.body')}
              <Button size="sm" variant="secondary" chip={false}onPress={() => void stopDesktop(n)}>
                {t('desktop.tryAgain')}
              </Button>
              <Button size="sm" variant="ghost" onPress={() => show(n)}>
                {t('desktop.show')}
              </Button>
            </span>
          }
        />
      ) : phase.k === 'failed' ? (
        <OutcomeBanner
          kind="failed"
          title={t('desktop.failed', { n })}
          error={phase.error}
          body={
            <span className={s.row}>
              {t('desktop.failed.body')}
              <Button size="sm" variant="secondary" chip={false}onPress={() => void stopDesktop(n)}>
                {t('desktop.tryAgain')}
              </Button>
              <Button size="sm" variant="ghost" onPress={() => show(n)}>
                {t('desktop.show')}
              </Button>
            </span>
          }
        />
      ) : phase.k === 'unknown' ? (
        <OutcomeBanner
          // noDetails: the answer was lost or is still out, so nothing came back to show
          kind="pending"
          title={t('desktop.unknown', { n })}
          body={
            <span className={s.row}>
              {t(stopOut ? 'desktop.unknown.onWay' : heldStop ? 'desktop.unknown.body' : 'desktop.unknown.check')}
              {stopOut || heldStop ? null : (
                <Button size="sm" variant="secondary" chip={false}icon="reload" onPress={() => void checkAgain()}>
                  {t('desktop.checkAgain')}
                </Button>
              )}
              {stopAgain}
            </span>
          }
        />
      ) : phase.k === 'reset' ? (
        <OutcomeBanner
          kind={phase.known ? 'failed' : 'pending'}
          title={t(phase.known ? 'desktop.reset' : 'desktop.reset.unknown', { n })}
          error={phase.error}
          body={
            <span className={s.row}>
              {t('desktop.reset.body')}
              {stopAgain}
            </span>
          }
        />
      ) : (
        <OutcomeBanner
          // noDetails: no request failed; the program said its shell changed (INCARNATION_MISMATCH), or a later session
          // list shows the desktop again: it may be running with apps open, so stopping it asks first, as Stop desktop does
          kind="stale"
          title={t(phase.k === 'reopened' ? 'desktop.reopened' : phase.k === 'listed' ? 'desktop.listed' : 'desktop.replaced', { n })}
          body={
            <span className={s.row}>
              {t(phase.k === 'reopened' ? 'desktop.reopened.body' : phase.k === 'listed' ? 'desktop.listed.body' : 'desktop.replaced.body')}
              <Button size="sm" variant="secondary" chip={false}onPress={() => show(n)}>
                {t('desktop.show')}
              </Button>
              <Button size="sm" variant="ghost" icon="stop" onPress={() => setAsking({ kind: 'stop' })}>
                {t('desktop.stop')}
              </Button>
            </span>
          }
        />
      )}
      <ConfirmDialog sign="screen" overlayId="computers-desktop-confirm-dialog"
        isOpen={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        tone="danger"
        title={asking?.kind === 'switch' ? t('desktop.switch.title', { n, env: asking.env.label }) : t('desktop.stop.title', { n })}
        body={asking?.kind === 'switch' ? t('desktop.switch.body', { env: asking.env.label }) : t('desktop.stop.body')}
        confirmIcon={asking?.kind === 'switch' ? 'reload' : 'stop'}
        confirmLabel={asking?.kind === 'switch' ? t('desktop.switch.go') : t('desktop.stop')}
        onConfirm={() => {
          const a = asking;
          setAsking(null);
          if (a) void stopDesktop(n, a.kind === 'switch' ? a.env.id : undefined);
        }}
      />
    </DesktopWindow>
  );
}
