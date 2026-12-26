// The agent sign-in's hook and its state types (split out of AgentSignIn.tsx so the terminal build shares them; the
// rules are at the top of AgentSignIn.tsx). AgentSignIn.tsx re-exports every name here and keeps the box.
import { agentReplaceOffer, capture, checkAgentLogin, replaceAgentLogin, signInAgent, signInOffered, signInUnsure, subscribeSignInUnsure, watchComputer, type SignInResult, type Target } from '@core';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** What the box needs of a computer. `agent.writer`: the place's work can go (the assistant is ready); `writerWhy` says why not
 *  ('login': signed out; 'account': another account; 'identity': it has not said which). `agentRealm` null: no realm chosen, and
 *  the place needs one (undefined: the place needs none). `agent.unsure`, beside 'login': nobody knows whether it is signed out
 *  (kit agentLogin 'unsure', an older agent), so the box says that and offers Check again too. */
export interface SignInComp {
  id: string;
  name: string;
  agentRealm?: string | null;
  agent: { writer: boolean; writerWhy?: string; signIn?: 'offer' | 'renew'; unsure?: boolean };
}

/** The page's own read, read again now: true when the place can go on for this account. That read may be another one than the
 *  agent's status (a list of Bots answers without a sign-in), so it alone proves no sign-in: `proven` is true when the status
 *  that led here said "signed in" (a press's proof, or Check again), false when it said anything else. */
export type Reread = (comp: SignInComp, proven: boolean) => Promise<boolean>;

/** What the last press or Check again found, as the box shows it. 'continue': signed in, but the page does not show it ready yet. */
export type SignInShown = Exclude<SignInResult, { kind: 'stale' } | { kind: 'signedIn' }> | { kind: 'signedIn'; continue: boolean };

export interface AgentSignInState {
  /** The box shows: the agent is signed out and this session may sign it in ('renew': its login was rejected). */
  box: 'offer' | 'renew' | null;
  /** The box shows without knowing that the agent is signed out (SignInComp `agent.unsure`): it has Check again itself. */
  unsure?: boolean;
  /** This session may sign agents in (a live account session, never shared access), whatever the box shows now: the notes read
   *  this, never the box (a hold hides the box, it does not make the owner a shared-access viewer). */
  offered: boolean;
  checked: boolean;
  setChecked: (v: boolean) => void;
  /** The press may go: the place's work is ready; or a sign-in is proven (the press reads the status again); or the box is shown,
   *  ticked, a realm chosen where one is needed, and no result holds it (may have been signed in, or not allowed). */
  canPress: boolean;
  busy: boolean;
  /** A sign-in is under way (the press), not a status read. */
  pressing: boolean;
  shown: SignInShown | null;
  /** The press: the place's work now when it is ready, else sign in first (when ticked). */
  press: () => Promise<void>;
  /** Check again: one status read, then the page's own status read. Never sends. */
  check: () => Promise<void>;
  /** The agent holds another account's sign-in and can replace one that no longer works: 'offer' (the action shows), 'again'
   *  (a press found the agent could not check that sign-in just now; the action shows as Try again), null (no action). */
  replace: 'offer' | 'again' | null;
  /** The replace press: one sign-in that replaces the other account's when the agent finds it no longer works. */
  replacePress: () => Promise<void>;
  /** A replace press ended in this view: what it found shows even beside the page's other-account note. */
  replaced: boolean;
}

/** What signs an agent out in a terminal on its computer: the words that send a person there hold it exactly so, in every language. */
export const AGENT_SIGN_OUT = '/hoody/plugins/agent/hoody-agent logout';

/** Another account's sign-in that no press of a place changes: found there, or found still working by a replace. It ends on the
 *  computer (AGENT_SIGN_OUT), and only a status read that says signed out takes these words back. */
export const heldByOther = (r: SignInShown | null): boolean => (r?.kind === 'notAllowed' && r.reason === 'otherAccount') || (r?.kind === 'refused' && r.reason === 'liveLogin');

/** Whether the box itself shows Check again now: a place with a read of its own then offers no second one beside it. */
export const checksItself = ({ shown: r, replace, unsure }: AgentSignInState): boolean => unsure === true || r?.kind === 'unknown' || r?.kind === 'signedIn' || (heldByOther(r) && !replace)
  || (r?.kind === 'refused' && (r.reason === 'disabled' || r.reason === 'notThisBox' || r.reason === 'computerLogin'));

/** What a place shows for core's hold (below): the unknown outcome, as if its own press had found it. */
const UNSURE_SHOWN: SignInShown = { kind: 'unknown' };

/** The computer the Hub shows, when it is `comp`'s; else null (the press does nothing). */
const shownAs = (comp: SignInComp | undefined): Target | null => {
  const t = capture().target;
  return comp && t && t.container?.id === comp.id ? t : null;
};

/** The sign-in of one place. `send`: the place's own work after the sign-in (the ask), read at each render and called with the page
 *  as it is then; null when the sign-in is all the place does. `reread`: the page's own status read. `view`: the place's own
 *  lifetime (the drawer passes open or closed); a new one, like another computer, starts over and drops what an older press or
 *  Check again would still show or send. `late`: told of a press whose sign-in worked after its view was over, as the place passed it
 *  when it was pressed (the place itself says nothing then). */
export function useAgentSignIn(comp: SignInComp | undefined, send: (() => void) | null, reread: Reread, view = '', late?: Reread): AgentSignInState {
  const agent = comp?.agent;
  const offered = signInOffered(capture());
  // On by default and never remembered: a new view, or another computer, starts ticked again.
  const [checked, setChecked] = useState(true);
  // What runs, by the computer it is for: the place may show another one before it ends, which is not busy with it and can be
  // pressed. Back on the first one while it still runs, it shows again.
  const [doing, setDoing] = useState<ReadonlyMap<string, 'press' | 'read'>>(new Map());
  const [shown, setShown] = useState<SignInShown | null>(null);
  // What this view already did, kept apart from what it shows: 'proven' (a status read said signed in) or 'unknown' (a sign-in may
  // have gone through). Either way no second sign-in in this view, whatever the words show later; a new view starts over.
  const [hold, setHold] = useState<'proven' | 'unknown' | null>(null);
  // Core's hold (agent-signin.ts): a sign-in of this computer that ended unknown anywhere (an earlier view, a list since
  // unmounted, another place, the Ask dock) holds this view too, until a status read ends it there: no box, its words and
  // Check again. A new view never starts over past it.
  const unsureNow = useCallback(() => { const t = shownAs(comp); return !!t && signInUnsure(capture(), t); }, [comp]);
  const unsure = useSyncExternalStore(subscribeSignInUnsure, unsureNow, unsureNow);
  const held = hold ?? (unsure ? 'unknown' : null);
  // These refusals answer every press of this sign-in the same way: no box and no press until Check again reads the status.
  const inVain = shown?.kind === 'refused' && (shown.reason === 'disabled' || shown.reason === 'notThisBox' || shown.reason === 'computerLogin');
  const box = agent && !agent.writer && agent.writerWhy === 'login' && offered && !held && !inVain ? (agent.signIn ?? 'offer') : null;
  // The page says another account holds the agent, or it has not said which: its note wins over any earlier result's words.
  const blocker = agent?.writerWhy === 'account' || agent?.writerWhy === 'identity';
  const viewKey = `${comp?.id ?? ''}\u0000${view}`;
  const compId = comp?.id ?? '';
  // This view's number: bumped on another computer or a new view. A press or Check again publishes only into the view it began in.
  const gen = useRef(0);
  // The ask held for after the proof: the view it is for. Sent once, when the page shows the place ready there.
  const owed = useRef<number | null>(null);
  // Bumped when an ask is held: recording it runs the reconciliation below again, against the page as it is now.
  const [owedRev, setOwedRev] = useState(0);
  useEffect(() => { gen.current++; owed.current = null; setChecked(true); setShown(null); setHold(null); }, [viewKey]);
  // Core moves the Hub's computer before React renders the move: leaving it at all, even away and back between two renders, ends
  // what this view started.
  useEffect(() => (compId ? watchComputer(compId, () => { gen.current++; owed.current = null; }) : undefined), [compId]);
  const sendNow = useRef(send);
  const rereadNow = useRef(reread);
  const lateNow = useRef(late);
  // The same as `doing`, for two presses between two renders.
  const flights = useRef(new Set<string>());
  const begin = useCallback((id: string, what: 'press' | 'read') => {
    flights.current.add(id);
    setDoing((was) => new Map(was).set(id, what));
  }, []);
  const end = useCallback((id: string) => {
    flights.current.delete(id);
    setDoing((was) => new Map([...was].filter(([k]) => k !== id)));
  }, []);
  useEffect(() => { sendNow.current = send; rereadNow.current = reread; lateNow.current = late; });
  const sendOwed = useCallback(() => { owed.current = null; setShown(null); sendNow.current?.(); }, []);
  useEffect(() => {
    if (owed.current === null) return;
    if (owed.current !== gen.current) { owed.current = null; return; }
    if (agent?.writer) { sendOwed(); return; }
    // The page now says something else stops the place (another account, no realm, an old agent): nothing is sent; its note shows
    // (the renderer), and the hold keeps any new sign-in out.
    if (agent?.writerWhy && agent.writerWhy !== 'login' && agent.writerWhy !== 'loading') { owed.current = null; setShown(null); }
  }, [viewKey, agent?.writer, agent?.writerWhy, owedRev, sendOwed]);

  // The page's status read again, after a proof. With an ask: it goes once the page shows the place ready (the effect above, which
  // recording the held ask runs again, so a page already ready sends it); not ready per this read: the proven words, the person
  // presses again. Without one: the proven words, and Check again while the page does not show it ready yet.
  const followProof = useCallback(async (c: SignInComp, g: number) => {
    if (gen.current !== g) return;
    if (!sendNow.current) {
      const ready = await rereadNow.current(c, true);
      if (gen.current === g) setShown({ kind: 'signedIn', continue: !ready });
      return;
    }
    owed.current = g;
    setOwedRev((n) => n + 1);
    const ready = await rereadNow.current(c, true);
    if (gen.current !== g || owed.current !== g) return; // another view since, or the effect already sent it
    if (ready) return; // the owed effect sends it, now or once the page shows the place ready
    owed.current = null;
    setShown({ kind: 'signedIn', continue: true });
  }, []);

  // Another account holds the agent (the page's note, or what a press found): ask once per view whether this agent can replace
  // a sign-in that no longer works. What a replace press found is kept apart: after any answer but "could not check", no second one.
  const [otherFound, setOtherFound] = useState(false);
  const otherNow = shown?.kind === 'notAllowed' && shown.reason === 'otherAccount';
  useEffect(() => { if (otherNow) setOtherFound(true); }, [otherNow]);
  const otherSeen = agent?.writerWhy === 'account' || otherNow || otherFound;
  const [canReplace, setCanReplace] = useState(false);
  const [replaced, setReplaced] = useState<'none' | 'again' | 'done'>('none');
  useEffect(() => { setCanReplace(false); setReplaced('none'); setOtherFound(false); }, [viewKey]);
  useEffect(() => {
    if (!otherSeen || !offered) return undefined;
    const g = gen.current;
    let on = true;
    const t = shownAs(comp);
    if (!t) return undefined;
    void agentReplaceOffer(capture(), t).then((ok) => { if (on && gen.current === g) setCanReplace(ok); });
    return () => { on = false; };
  }, [otherSeen, offered, comp]);
  const replace = otherSeen && offered && canReplace && !held && replaced !== 'done' ? (replaced === 'again' ? 'again' as const : 'offer' as const) : null;

  const replacePress = useCallback(async () => {
    if (!comp || flights.current.has(comp.id) || !replace) return;
    const g = gen.current;
    const t = shownAs(comp);
    if (!t) return;
    begin(comp.id, 'press');
    try {
      const tell = lateNow.current;
      const r = await replaceAgentLogin(capture(), t);
      if (r.kind === 'signedIn' && gen.current !== g) void tell?.(comp, true);
      if (r.kind === 'stale' || gen.current !== g) return;
      if (r.kind === 'unknown') setHold('unknown');
      // The agent could not check that sign-in just now, or the platform did not say whose computer this is: nothing was changed
      // or sent, so it may be tried again. After any other answer, no second replace in this view.
      setReplaced(r.kind === 'refused' && (r.reason === 'notChecked' || r.reason === 'ownerUnread') ? 'again' : 'done');
      if (r.kind !== 'signedIn') { setShown(r); return; }
      setHold('proven');
      await followProof(comp, g);
    } finally {
      end(comp.id);
    }
  }, [comp, replace, followProof, begin, end]);

  const press = useCallback(async () => {
    if (!comp || flights.current.has(comp.id)) return;
    if (comp.agent.writer) {
      if (!send) return;
      owed.current = null; setShown(null); send(); return;
    }
    // After "may have been signed in" only Check again reads; after "not allowed" nothing is sent. Never a second sign-in.
    if (held === 'unknown' || shown?.kind === 'notAllowed') return;
    if (held === 'proven' && blocker) return;
    if (!held && (!box || !checked || comp.agentRealm === null)) return;
    const g = gen.current;
    begin(comp.id, 'read');
    try {
      // Already proven signed in: read the page's status again, never sign in again.
      if (hold === 'proven') { await followProof(comp, g); return; }
      setShown(null);
      const t = shownAs(comp);
      if (!t) return;
      begin(comp.id, 'press');
      const tell = lateNow.current;
      const r = await signInAgent(capture(), t);
      if (r.kind === 'signedIn' && gen.current !== g) void tell?.(comp, true);
      if (r.kind === 'stale' || gen.current !== g) return;
      if (r.kind === 'unknown') setHold('unknown');
      if (r.kind !== 'signedIn') { setShown(r); return; }
      // Proven by the agent's status. The page's own status read follows; the ask goes once it shows the place ready.
      setHold('proven');
      await followProof(comp, g);
    } finally {
      end(comp.id);
    }
  }, [comp, box, checked, send, shown, hold, held, blocker, followProof, begin, end]);

  const check = useCallback(async () => {
    const t = shownAs(comp);
    if (!comp || flights.current.has(comp.id)) return;
    // The agent's status is read only on the computer the Hub shows. On another one the page's own read can still answer where nobody
    // knows whether the agent is signed out; anywhere else there is nothing to ask.
    if (!t && comp.agent.unsure !== true) return;
    const g = gen.current;
    begin(comp.id, 'read');
    try {
      if (!t) { await rereadNow.current(comp, false); return; }
      const r = await checkAgentLogin(capture(), t);
      if (r === 'stale' || gen.current !== g) return;
      // Nothing new: what was shown stays. Where nobody knows whether it is signed out, the page's own read is asked all the same:
      // it is the one that was refused, and its answer ends the question.
      if (r === 'unread' && comp.agent.unsure !== true) return;
      const ready = await rereadNow.current(comp, r === 'ready');
      if (gen.current !== g) return; // another computer or view since: nothing from this read shows there
      // The status says "signed in", the page's own read is refused again as before, and no sign-in was made here: nothing is proven
      // for this page, so the box stays as it is, with the sign-in and Check again.
      if (r === 'ready' && !ready && comp.agent.unsure === true && hold === null) return;
      // Signed out does not end "may have been signed in" while core still holds it: that sign-in may still finish, so no second
      // one. Once core has let it go (it had its time to land), this view does too, and the press is back. A ready read turns it
      // into proven; a new view starts over. Without a send (the box's own button), "signed in" needs the page's own read too;
      // until then the unconfirmed words and Check again stay (the hold hides the box, so they are all the place shows).
      const own = !sendNow.current;
      const over = r === 'login' && !signInUnsure(capture(), t);
      if (r === 'ready') setHold('proven');
      else if (over) setHold((was) => (was === 'unknown' ? null : was));
      setShown((was) => (r === 'ready' ? { kind: 'signedIn', continue: own ? !ready : true }
        : was?.kind === 'unknown' ? (over ? null : was)
          // Not signed out yet, or not said: the other account still holds the agent, and what to do about it stays.
          : r !== 'login' && heldByOther(was) ? was
          : own && was?.kind === 'signedIn' ? { kind: 'signedIn', continue: true } : null));
    } finally {
      end(comp.id);
    }
  }, [comp, hold, begin, end]);

  // The page's own read went from another account to signed out: the same news as Check again, without a press.
  const whyWas = useRef(agent?.writerWhy);
  useEffect(() => {
    const was = whyWas.current;
    whyWas.current = agent?.writerWhy;
    if (was === 'account' && agent?.writerWhy === 'login') setShown((r) => (heldByOther(r) ? null : r));
  }, [agent?.writerWhy]);

  const canPress = !!agent && ((agent.writer && !!send) || (held === 'proven' && !blocker) || (!held && shown?.kind !== 'notAllowed' && !!box && checked && comp?.agentRealm !== null));
  return { box, unsure: box !== null && agent?.unsure === true, offered, checked, setChecked, canPress, busy: doing.has(compId), pressing: doing.get(compId) === 'press', shown: shown ?? (!hold && unsure && !!agent && !agent.writer && agent.writerWhy === 'login' ? UNSURE_SHOWN : null), press, check, replace, replacePress, replaced: replaced !== 'none' };
}
