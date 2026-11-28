// The questions' data: one read of the questions and what the account has stored, and the send of each answer or skip.
// The questions are optional and never in the way: a read that fails, a session that is not the account's own, a page
// shown inside another page: each shows no question and says nothing. A sent answer moves to the next question at once;
// what the account has stored is what the write answered with (its stored row) or what a later read says, never what was
// picked. A write whose answer is lost is the shell's one "may have gone through" notice; nothing is sent again.
// Every visit starts from a read sent for it, after its own account's sends of this page load settled: a list
// cached before it (an answer sent on a visit left before it came in, or one made in another tab) never shows, so no
// question is asked again over a stored answer and no skip is sent over it.
import { api, capture, defineQuery, isFramed, useCan, useCore } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { asSent, receiptOf, samePicks, surveyOf, type Question, type QuestionKey, type Saved } from './questions';
import { routes, type AnswerBody } from './routes';

const answersRead = defineQuery(routes.answers, { select: (r) => surveyOf(r?.data) });

// Writes of this page load not yet settled, per account: a visit waits only for its own account's writes.
const unsettled = new Map<string, Set<Promise<unknown>>>();
const sendsOf = (account: string): Promise<unknown>[] => [...(unsettled.get(account) ?? [])];
function track(account: string, p: Promise<unknown>): void {
  const set = unsettled.get(account) ?? new Set<Promise<unknown>>();
  set.add(p);
  unsettled.set(account, set);
  void p.finally(() => {
    set.delete(p);
    if (set.size === 0 && unsettled.get(account) === set) unsettled.delete(account);
  });
}

/** A visit: whose it is, and the time a read must have answered after to start it (after this account's own writes). */
interface Visit {
  account: string;
  after: number;
  ready: boolean;
}
const visitOf = (account: string): Visit => ({ account, after: Date.now(), ready: sendsOf(account).length === 0 });

/** What the block shows: a question (setup, or Edit), the folded answers, or nothing. */
export type AskMode = 'ask' | 'edit' | 'summary' | 'none';

export interface Asking {
  mode: AskMode;
  /** The question to show now (ask and edit). */
  question: Question | undefined;
  /** Its place among the questions this page asks, from 1, and how many those are. */
  at: number;
  total: number;
  /** The stored picks the question opens with (Edit). */
  prefill: readonly string[];
  /** Whether Next and Skip are off: a write of this question is out. */
  busy: boolean;
  /** Sends the picks (when they differ from what is stored) and shows the next question. */
  answer: (picked: readonly string[]) => void;
  /** Skips the question: a skip is sent unless an answer is stored (Edit keeps it then) and shows the next one. */
  skip: () => void;
  /** Opens the questions again from the first, in place. */
  edit: () => void;
  /** Folds them back to the answers. */
  close: () => void;
  /** The person picked something in the question shown: it does not fold away under them. */
  touch: () => void;
  /** What the account has stored, per question (the read, then each write's own answer). */
  saved: ReadonlyMap<QuestionKey, Saved>;
  /** The questions the page can ask. */
  questions: readonly Question[];
}

/**
 * The question block's state. `ready`: the computer runs: the questions fold into the answers (unless the person is
 * in the middle of one), and Edit opens them again.
 */
export function useAsking(ready: boolean): Asking {
  const account = useCan('account');
  const who = useCore().account ?? '';
  const [visit, setVisit] = useState<Visit>(() => visitOf(who));
  // In a page shown inside another page changes are refused unsent: an answer could not be kept, so nothing is asked.
  // No read goes out while this account's writes of the visit's start are still out: a read sent then holds the list
  // from before them, and a refetch once they settled would join it rather than replace it.
  const read = answersRead.use(undefined, { enabled: account && !isFramed() && visit.ready });
  // This visit's read: the first one that answered after the visit began (and after this account's writes still out
  // then settled); from then on every read counts. Another account starts a visit of its own.
  const [began, setBegan] = useState(false);
  const current = read.isSuccess && read.dataUpdatedAt >= visit.after;
  if (visit.ready && current && !began) setBegan(true);
  const survey = account && began ? (read.data ?? null) : null;
  // The rows the writes of this visit answered with (each with its place in the order of events), and the questions
  // passed on this visit (sent, answer not in yet).
  const [stored, setStored] = useState<ReadonlyMap<QuestionKey, { row: Saved; at: number }>>(new Map());
  const [passed, setPassed] = useState<ReadonlySet<QuestionKey>>(new Set());
  const [out, setOut] = useState<ReadonlySet<QuestionKey>>(new Set());
  const [editAt, setEditAt] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const [folded, setFolded] = useState(ready);
  if (visit.account !== who) {
    setVisit(visitOf(who));
    setBegan(false);
    setStored(new Map());
    setPassed(new Set());
    setOut(new Set());
    setEditAt(null);
    setTouched(false);
  }
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // The computer comes up while the person waits: the questions fold, unless they are in the middle of one.
  const wasReady = useRef(ready);
  useEffect(() => {
    if (ready && !wasReady.current && !touched) setFolded(true);
    wasReady.current = ready;
  }, [ready, touched]);

  const saved = useMemo(() => {
    const m = new Map(survey?.saved ?? []);
    for (const [k, v] of stored) m.set(k, v.row);
    return m;
  }, [survey, stored]);
  const questions = useMemo(() => survey?.questions ?? [], [survey]);
  // A question with any stored row (named or not) is answered: it is not asked again and a skip is never sent over it.
  const answered = (key: QuestionKey) => saved.has(key) || !!survey?.stored.has(key);
  const refetch = read.refetch;
  // This account's writes still out: the visit starts once they settled, from a read started after that (one already
  // out may predate them, so it is replaced).
  useEffect(() => {
    if (visit.ready) return;
    let on = true;
    void Promise.all(sendsOf(visit.account)).then(() => {
      if (!on) return;
      setVisit((v) => (v === visit ? { ...v, after: Date.now(), ready: true } : v));
      void refetch();
    });
    return () => {
      on = false;
    };
  }, [visit, refetch]);
  // A list answered before the visit began (the cache) and no read out: asked again once, never shown.
  const askedFor = useRef<Visit | null>(null);
  useEffect(() => {
    if (!visit.ready || began || current || read.isFetching || read.data === undefined || askedFor.current === visit) return;
    askedFor.current = visit;
    void refetch();
  }, [visit, began, current, read.isFetching, read.data, refetch]);
  // A successful read that started after a write's answer came in supersedes that answer (another tab may have written
  // since); a failed read keeps it (its data predates the write), and a read started before it never drops it.
  // One counter orders answers and read starts (a clock could give both the same millisecond).
  const events = useRef(0);
  const fetchStart = useRef(0);
  useEffect(() => {
    if (read.fetchStatus === 'fetching') fetchStart.current = ++events.current;
  }, [read.fetchStatus]);
  const readOk = read.isSuccess && !read.isError;
  useEffect(() => {
    if (!readOk) return;
    const since = fetchStart.current;
    setStored((m) => {
      const kept = [...m].filter(([, v]) => v.at > since);
      return kept.length === m.size ? m : new Map(kept);
    });
  }, [read.dataUpdatedAt, readOk]);

  const send = useCallback(
    (q: Question, body: AnswerBody) => {
      const sent = { key: q.key, version: q.version, options: 'options' in body ? [...body.options] : null };
      setOut((s) => new Set(s).add(q.key));
      const ctx = capture();
      const write = api(routes.answer, { params: { question: q.key }, body, ctx });
      track(ctx.account ?? '', write.catch(() => undefined));
      write
        .then((wire) => {
          const row = receiptOf(wire, sent);
          if (!live.current) return;
          if (!row) return;
          const at = ++events.current;
          setStored((m) => new Map(m).set(q.key, { row, at }));
          // A read after the answer: what the account holds now (it supersedes the answer once it succeeds).
          void refetch();
        })
        // A refusal keeps nothing; a lost answer is the shell's notice. The next read says what the account holds.
        .catch(() => undefined)
        .finally(() => {
          if (!live.current) return;
          setOut((s) => {
            const n = new Set(s);
            n.delete(q.key);
            return n;
          });
        });
    },
    [refetch],
  );

  const open = questions.filter((q) => !answered(q.key) && !passed.has(q.key));
  const editing = editAt !== null && editAt < questions.length;
  const mode: AskMode = questions.length === 0 ? 'none' : editing ? 'edit' : open.length === 0 || (ready && folded) ? 'summary' : 'ask';
  const question = mode === 'edit' ? questions[editAt ?? 0] : mode === 'ask' ? open[0] : undefined;
  const prefill = mode === 'edit' && question ? (saved.get(question.key)?.options ?? []) : [];
  // On to the next question: in Edit the next of all of them, folding back after the last; else the next open one.
  const onward = useCallback(
    (key: QuestionKey) => {
      setTouched(false);
      setPassed((s) => new Set(s).add(key));
      // A question in progress when Ready came stays open for this one answer; after it the questions fold.
      if (editAt === null) {
        if (wasReady.current) setFolded(true);
        return;
      }
      if (editAt + 1 >= questions.length) {
        setEditAt(null);
        setFolded(true);
      } else setEditAt(editAt + 1);
    },
    [editAt, questions.length],
  );

  const answer = useCallback(
    (picked: readonly string[]) => {
      if (!question) return;
      const options = asSent(question, picked);
      if (options.length === 0) return;
      const was = saved.get(question.key);
      if (!(was?.state === 'answered' && samePicks(was.options, options))) send(question, { version: question.version, options });
      onward(question.key);
    },
    [question, saved, send, onward],
  );
  const skip = useCallback(() => {
    if (!question) return;
    // Edit keeps a stored answer (named here or not): Skip moves on without clearing it.
    const kept = saved.has(question.key) || !!survey?.stored.has(question.key);
    if (!kept) send(question, { version: question.version, skipped: true });
    onward(question.key);
  }, [question, saved, survey, send, onward]);
  const edit = useCallback(() => {
    setEditAt(0);
    setFolded(false);
  }, []);
  const close = useCallback(() => {
    setEditAt(null);
    setFolded(true);
    setTouched(false);
  }, []);
  const touch = useCallback(() => setTouched(true), []);

  return {
    mode,
    question,
    // Numbered among the questions this page asks (the API may list fewer than four): 1 of 2, then 2 of 2.
    at: question ? questions.indexOf(question) + 1 : 0,
    total: questions.length,
    prefill,
    busy: !!question && out.has(question.key),
    answer,
    skip,
    edit,
    close,
    touch,
    saved,
    questions,
  };
}
