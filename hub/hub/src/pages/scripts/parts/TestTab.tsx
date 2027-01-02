// The Test tab: two panes at wide widths, the request on the start side and the answer on the other. Saved tests stay
// with the script on its computer; a request can be saved as one, and a saved one run again or removed.
import { computerSel, hostEnv } from '@core';
import { Button, CodeBlock, ConfirmDialog, Disclosure, EmptyState, Facts, FieldRow, ItemList, NotifyHint, Row, RowNote, Spinner, Stack, StatusPill, SubSection, TextField, codeLangOfText, formatBytes, notifyAlert, showToast, useStrings, type ColouredLang } from '@kit';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useRunTest, useTests, useTestsDelete, useTestsPut, type RunHeld } from '../data';
import { links } from '../links';
import { folderOf, itemKey, looksJson, methodSuggest, newOpId, probeRoute, savedBody, savedBodyKind, typedBodyKind, type BodyKind } from '../logic';
import { scrubDisplay } from '../secrets';
import { windowMember, type WindowRoute } from './windowRoute';
import { ChooseOne } from './Choose';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem, TestCase } from '../types';
import { ChangeBanner, InlineOutcome } from './Bits';
import { Into } from './Into';
import { forScript, ofPath, readBackOf, useChange } from './ops';
import { sentOf, useOpCheck } from './opcheck';
import s from './parts.module.css';

/** Data to send as an example: the same in every language. */
const BODY_EXAMPLE = '{"name": "Ada"}';
const rand = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/**
 * `focusSend`: the detail's pending Try it ask (0 = none); each new value moves focus to Send once the tab shows, then
 * `onSendFocused` consumes it (Send disabled included), so a remount of the tab does not ask again.
 */
type RunAnswer = { status: number; ms: number; body: string; headers?: ReadonlyArray<readonly [string, string]>; size?: number };
/** The answer as it may be shown and kept: its body and every header name and value scrubbed of the request's typed
 *  secrets (a name is a label in the Headers facts, so a secret echoed into it is hidden too). Core hands names over
 *  lower-cased (kit-io), so a name is also scrubbed of each secret's lower-case copy. */
function scrubAnswer(d: RunAnswer, known: readonly string[]): RunAnswer {
  const names = [...known, ...known.map((x) => x.toLowerCase())];
  return { ...d, body: scrubDisplay(d.body, known, 4000), ...(d.headers ? { headers: d.headers.map(([k, v]) => [scrubDisplay(k, names, 4000), scrubDisplay(v, known, 4000)] as const) } : {}) };
}

/** Whether a request sent a value the person typed: a POST with a body, or an address with a query string.
 *  Its answer may repeat that value anywhere, so the answer's content type, headers and body stay out of the page until
 *  the person shows them. A fragment (#…) is never sent, so it does not count. */
const sentTypedValue = (m: 'GET' | 'POST', r: string, b: string): boolean => (m === 'POST' && b !== '') || r.includes('?');
/** A body as a saved test keeps it: the kind it is sent as, so a run of the saved test sends what this request sent. */
const savedOf = (text: string, as: BodyKind): NonNullable<TestCase['body']> => (as === 'json' ? { type: 'json', value: JSON.parse(text) as unknown } : { type: 'text', value: text });
/** The request the banner shows, and the core hold it shows (by token). */
type Shown = { m: 'GET' | 'POST'; r: string; b: string | null; as?: BodyKind; hold?: string };

/** The request typed in the form of script `of` (itemKey). The detail keeps it in memory while another of its tabs is shown.
 *  `typed`: the person changed it since it was last sent, so nothing else is put in its place. */
export interface TestForm { of: string; method: 'GET' | 'POST'; route: string; body: string; bodyAs: BodyKind | undefined; name: string; typed?: boolean }
/** The forms of every script opened while Scripts is open, by script (itemKey). In memory only: a body may hold a secret. */
export type TestForms = Map<string, { current: TestForm | null }>;
/** The place of one script's form, made at its first opening. */
export function formIn(forms: TestForms, key: string): { current: TestForm | null } {
  const at = forms.get(key) ?? { current: null };
  forms.set(key, at);
  return at;
}
/** The script `from` stands at `to` (from the scripts root): the request typed for it goes along. Its own address becomes the
 *  new one, with the query typed after it; another address the person typed stays as it is. Never over a request typed there. */
export function moveForm(forms: TestForms, from: ScriptItem, to: string): void {
  const was = forms.get(itemKey(from))?.current;
  const of = itemKey({ compId: from.compId, path: to });
  const there = forms.get(of)?.current;
  if (!was || there?.typed || there?.name) return;
  forms.delete(itemKey(from));
  const own = probeRoute(from.path) ?? from.route;
  const now = probeRoute(to);
  const route = now !== null && (was.route === own || was.route.startsWith(`${own}?`)) ? `${now}${was.route.slice(own.length)}` : was.route;
  forms.set(of, { current: { ...was, of, route } });
}

/** A titled part of the request and its answer; `bare`: the bench's own head already names it. */
function Part({ title, description, bare, children }: { title: string; description?: string; bare: boolean; children: ReactNode }) {
  return bare ? <>{children}</> : <SubSection title={title} {...(description ? { description } : {})}>{children}</SubSection>;
}

/** Send a test request, inspect the answer or save the request for reuse. */
export function TestTab({ windowRoute, item, comp, focusSend = 0, onSendFocused, form, bench = false, quiet = false, answerAt }: { /** The bench's place for the answer and the saved tests; the request stands where this is drawn. */ answerAt?: HTMLElement | null;  /** On the bench: one narrow column beside the code. */ bench?: boolean; /** Another button leads now (Save, while the code is changed). */ quiet?: boolean; windowRoute?: WindowRoute; item: ScriptItem; comp: CompScripts; focusSend?: number; onSendFocused?: () => void; form?: { current: TestForm | null } }) {
  const t = useStrings(strings);
  const grid = useRef<HTMLDivElement>(null);
  const consumed = useRef(onSendFocused);
  consumed.current = onSendFocused;
  useEffect(() => {
    if (!focusSend) return;
    const toSend = () => {
      grid.current?.querySelector<HTMLElement>('[data-send]')?.focus();
      consumed.current?.();
    };
    // Frames are a web page's. A terminal has none (asking for one took the page down): its layout is done when this
    // effect runs.
    if (hostEnv().browserPage !== true) {
      toSend();
      return undefined;
    }
    const id = requestAnimationFrame(toSend);
    return () => cancelAnimationFrame(id);
  }, [focusSend]);
  const tests = useTests(item.id, !!comp.caps?.tests);
  const exec = folderOf(item.path);
  const of = itemKey(item);
  const [was] = useState(() => (form?.current?.of === of ? form.current : null));
  const [method, setMethod] = useState<'GET' | 'POST'>(() => was?.method ?? methodSuggest(''));
  const [route, setRoute] = useState(() => was?.route ?? probeRoute(item.path) ?? item.route);
  // Only this script's held request shows here (another script's, on the same computer and folder, never does); one an
  // older build recorded with no script shows for the request the form is about to send, which it refuses.
  const run = useRunTest(comp.id, exec, { path: item.path, route: probeRoute(item.path) ?? item.route }, { method, route });
  const put = useTestsPut();
  const del = useTestsDelete();
  const opSaved = useOpCheck();
  const place = `${comp.id}\u0000${item.path}`;
  const send = useChange(place);
  // The saved-tests banner shows this script's tests-put holds on this computer, an earlier visit's included; its Dismiss names the shown ones.
  const putH = forScript(put, ofPath(item.path, comp.id));
  // Removing the last saved case removes the saved set (tests/delete); every other save is a put. Both are this script's saved tests.
  const delH = forScript(del, ofPath(item.path, comp.id));
  const saving = useChange(place, putH, delH);
  const [body, setBody] = useState(was?.body ?? '');
  // How the body field's text is sent: a saved test's kind while its body is shown unedited; undefined once typed (typedBodyKind).
  const [bodyAs, setBodyAs] = useState<BodyKind | undefined>(was?.bodyAs);
  const [name, setName] = useState(was?.name ?? '');
  const [naming, setNaming] = useState(!!was?.name);
  const [typed, setTyped] = useState(was?.typed ?? false);
  // The request the form shows now, also for a send that waited since an earlier render, and for a saved test put into it just now.
  const formNow = useRef({ method, route, body, bodyAs });
  formNow.current = { method, route, body, bodyAs };
  useEffect(() => { if (form) form.current = { of, method, route, body, bodyAs, name, typed }; }, [form, of, method, route, body, bodyAs, name, typed]);
  // `sent`: the request that produced it (as the banner keeps it, `last`), so the verdict by Send shows only while the form
  // still holds that request.
  const [answer, setAnswer] = useState<{ status: number; ms: number; body: string; headers?: ReadonlyArray<readonly [string, string]>; size?: number; at: string; unknown?: boolean; withheld: boolean; sent: Shown } | null>(null);
  // The body shows only on the person's Show body; each new answer starts hidden, but for the script's own failure: its body is
  // the error a person has to read to repair it (never opened for a withheld answer or an unknown outcome). For a withheld answer
  // (sentTypedValue) the same toggle, named Show answer, also holds back its content type and headers.
  const [bodyShown, setBodyShown] = useState(false);
  // The warned Send again / Stop tracking, bound to the hold it was opened for (null: this mount's own send, held nowhere else)
  // and to the request the banner showed for that hold, which is what Send again sends.
  const [askAgain, setAskAgain] = useState<{ hold: RunHeld | null; q: Shown } | null>(null);
  // Remove asks first, bound to the one saved test it names: closes if that test leaves the saved set before the press.
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [requested, consume] = windowRoute ?? [];
  useEffect(() => {
    if (!requested?.startsWith('remove-test-') || !consume || tests.isPending) return;
    const target = windowMember(tests.data?.cases ?? [], (c) => c.id, requested.slice('remove-test-'.length));
    consume(undefined, { replace: true, keepScroll: true });
    if (target && comp.caps?.tests && comp.instances !== null && !item.managed && !tests.isError && !saving.locked) setRemoveId(target.id);
  }, [requested, consume, tests.data, tests.isPending, tests.isError, saving.locked, comp.caps?.tests, comp.instances, item.managed]);
  const removeAsk = removeId === null ? undefined : tests.data?.cases.find((x) => x.id === removeId);
  useEffect(() => { if (removeId !== null && !removeAsk) setRemoveId(null); }, [removeId, removeAsk]);
  // The request the banner shows. b is null for a held request found after a remount: core keeps neither its body nor its
  // address's query (either may hold a secret), so it cannot be replayed: what is left may be another request, a GET's too.
  // `hold`: the token of the core hold it shows (undefined: this mount's send, not yet held).
  const last = useRef<Shown | null>(null);
  // The hold this mount's own send left, as its answer named it (RunResult.hold), with the request it sent. Only that
  // token binds the request (and its body) to a hold: a refused press (READ_BACK_FIRST) left none, so a hold with the same
  // method and address is another send's and shows as found, without a body to send again.
  const sentHold = useRef<{ q: Shown; hold: string } | null>(null);
  // A request that may have gone through is held in core (whatever method it was): the form and banner show that one hold,
  // bound by its token. Another token (an earlier visit's, another tab's, or one that replaced the shown hold with the same
  // method and address) shows its own request, in the form too unless the person typed another one there; the shown hold gone
  // (freed elsewhere) takes its banner with it.
  const held = run.held;
  const heldToken = held?.hold ?? null;
  useEffect(() => {
    // A send of this mount is out: its own answer decides the banner.
    if (send.busy) return;
    const q = last.current;
    if (!held) {
      if (q?.hold !== undefined) { last.current = null; send.settle(); }
      return;
    }
    if (q?.hold === held.hold) return;
    // This mount's own send, held as it came back (the same request): from here it is bound to that hold.
    if (q && q.hold === undefined && sentHold.current?.q === q && sentHold.current.hold === held.hold) {
      last.current = { ...q, hold: held.hold };
      return;
    }
    const m = held.method === 'POST' ? 'POST' : 'GET';
    if (!typed) {
      setMethod(m);
      setRoute(held.route);
    }
    last.current = { m, r: held.route, b: null, hold: held.hold };
    // The answer shown was another request's (this mount's earlier send): the held one has none to show.
    setAnswer(null);
    setBodyShown(false);
    send.hold();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldToken, send.busy]);
  const canSave = !!comp.caps?.tests && comp.instances !== null && !item.managed;

  // `kind`: how the body is sent; the form's own kind when left out, none when null (a saved case without a body, or a
  // typed one: typedBodyKind).
  const go = async (m = method, r = route, b = body, kind: BodyKind | null | undefined = bodyAs) => {
    const as = kind ?? undefined;
    setAnswer(null);
    setBodyShown(false);
    const q: Shown = { m, r, b, ...(as ? { as } : {}) };
    last.current = q;
    sentHold.current = null;
    // Send again sends the request the banner shows: another one typed in the form meanwhile is not sent, and stays the person's.
    // A POST's body, and how it is sent, belong to the request: with another body typed it is another request.
    const f = formNow.current;
    const inForm = f.method === m && f.route === r && (m === 'GET' || (f.body === b && f.bodyAs === as));
    const own = inForm && typed;
    if (inForm) setTyped(false);
    const res = await send.run(async () => {
      const x = await run.mutateAsync({ compId: comp.id, exec, path: item.path, method: m, route: r, ...(m === 'POST' ? { body: b, ...(as ? { bodyAs: as } : {}) } : {}) });
      // Refused behind another send: the request in the form was not sent, and is still the person's.
      if (own && x.outcome === 'not_sent') setTyped(true);
      // Recorded before the banner shows the answer, so the hold effect binds this send by its own token.
      if (x.outcome === 'pending' && x.hold) sentHold.current = { q, hold: x.hold };
      return x;
    });
    // The script answered: a browser alert for a person who has looked away (notifyAlert does nothing otherwise). Once per
    // send, and its words are fixed: never the script's name, request or answer. A click opens this tab of this script in
    // its own exec folder (links.script adds ?exec= past folder 1), so the answer shown here stays mounted. The tag is that
    // address (it carries the folder; the item id does not), so two folders' scripts of one name never replace each other's alert.
    if (res?.outcome === 'done') {
      const at = links.script(computerSel({ id: item.compId, name: item.compName }), item.path);
      void notifyAlert('script', { title: t('test.alertTitle'), body: t('test.alertBody'), tag: at ?? item.id, to: (at ? `${at}&tab=test` : links.list) as `/${string}` });
    }
    // Scrubbed once, here, against the request that produced it (not the form, which may change while it shows): only
    // the scrubbed text is kept.
    // Withheld is decided from that same request, never from the form.
    if ((res?.outcome === 'done' || res?.outcome === 'pending') && res.data) {
      const withheld = sentTypedValue(m, r, b);
      setAnswer({ ...scrubAnswer(res.data, m === 'POST' && b ? [b] : []), at: new Date().toISOString(), withheld, sent: q, ...(res.outcome === 'pending' ? { unknown: true } : {}) });
      // Only for the script's own address: another one was typed, and the error may repeat it.
      if (res.outcome === 'done' && res.data.status >= 500 && !withheld && r === (probeRoute(item.path) ?? item.route)) setBodyShown(true);
    }
  };

  // The unlock after "may have gone through": a test send has no read that proves whether it ran, so the way out is this choice.
  // Send again asks first, for any method (the earlier request may already have been applied), then closes the hold and sends the
  // request again; a held request found after a remount is no longer complete, so it only closes the hold.
  const sendAgain = async () => {
    const asked = askAgain;
    setAskAgain(null);
    if (!asked) return;
    const q = asked.q;
    // Dismiss: core keeps no read that proves a request ran, so the person closes the hold knowingly. Only the hold the
    // warning was opened for is freed, in core (a reload does not bring it back); one that changed since frees nothing,
    // and only the request shown for it is sent again.
    if (asked.hold) {
      if (run.held?.hold !== asked.hold.hold || last.current?.hold !== asked.hold.hold) return;
      if (!(await run.dismiss(asked.hold))) return;
    } else if (run.held || last.current !== q) return;
    send.settle();
    last.current = null;
    if (q.b !== null) void go(q.m, q.r, q.b, q.as ?? null);
  };
  // Opened only for the hold the banner shows now: a request bound to another token (or to none while one is held) waits
  // for the banner to show the hold first.
  const onSendAgain = useCallback(() => {
    const q = last.current;
    if (!q || (q.hold ?? null) !== (held?.hold ?? null)) return;
    setAskAgain({ hold: held, q });
  }, [held]);
  // A link can open only the warning for this request. A remount has no body to resend.
  useEffect(() => {
    if (!consume || (requested !== 'repeat-test' && requested !== 'stop-test')) return;
    consume(undefined, { replace: true, keepScroll: true });
    const q = last.current;
    if (!q || send.busy || (!held && send.out?.kind !== 'pending')) return;
    if ((q.b === null) === (requested === 'stop-test')) onSendAgain();
  }, [requested, consume, send.busy, send.out?.kind, held, onSendAgain]);
  // The warning is bound to the hold it was opened for: once that hold is gone or replaced, it closes.
  const askedHold = askAgain?.hold?.hold ?? null;
  useEffect(() => { if (askedHold !== null && run.held?.hold !== askedHold) setAskAgain(null); }, [askedHold, run.held?.hold]);
  // A held request found after a remount (b null) only stops tracking: its labels say so, never Send again. A GET has no body
  // to speak of.
  const shownNow = askAgain?.q ?? last.current;
  const again =
    shownNow?.b === null
      ? ({ button: 'test.stopTrack', title: 'test.stopTrackTitle', body: shownNow.m === 'GET' ? 'force.body' : 'test.stopTrackBody', confirm: 'test.stopTrackConfirm' } as const)
      : ({ button: 'test.sendAgain', title: 'test.sendAgainTitle', body: 'test.sendAgainBody', confirm: 'test.sendAgainConfirm' } as const);

  const writeCases = async (cases: TestCase[], doneText: string) => {
    const opId = newOpId(rand);
    const rev = tests.data?.revision ?? null;
    const last = cases.length === 0 && rev !== null;
    const vars = { compId: comp.id, path: item.path, ifRevision: rev as string, opId };
    // The cases may hold a secret: the lock variables kept for the Check never do.
    const r = await saving.run(() => (last ? del.mutateAsync(vars) : put.mutateAsync({ ...vars, ifRevision: rev, cases })));
    opSaved.remember(sentOf(last ? del : put, { compId: comp.id, path: item.path, opId, vars: { compId: comp.id, path: item.path } }, r), place);
    if (r?.outcome === 'done') {
      void tests.refetch();
      showToast({ title: doneText, tone: 'ok' });
    }
    return r;
  };

  const saveAsTest = async () => {
    if (!name.trim() || !tests.data) return;
    // The send's body rule (useLiveRunTest): a body with text, or an empty one whose kind is set (empty text stays empty text).
    const c: TestCase = { id: `t${Date.now().toString(36)}`, name: name.trim(), method, route, ...(method === 'POST' && (body !== '' || bodyAs !== undefined) ? { body: savedOf(body, bodyAs ?? typedBodyKind(body)) } : {}) };
    const r = await writeCases([...tests.data.cases, c], t('test.savedToast'));
    if (r?.outcome !== 'done') return;
    // The field stays open while it saves: a name typed meanwhile is the next test's and stays.
    setName((n) => (n === name ? '' : n));
    // Saved while another tab or script shows: the kept form lets the name go too.
    if (form?.current?.of === of && form.current.name === name) form.current = { ...form.current, name: '' };
  };

  // The answer as shown (already scrubbed when stored), in the colours of its language when that is certain, plain otherwise (the text never changes).
  const shownBody = answer && bodyShown ? answer.body : '';
  const shownLang: ColouredLang | 'plain' = looksJson(shownBody) ? 'json' : (codeLangOfText(shownBody) ?? 'plain');
  // A withheld answer's content type and headers draw only with its body; any other answer shows them at once.
  const factsShown = !!answer && (!answer.withheld || bodyShown);
  const saveNoteId = useId();
  const saveReason = saving.locked ? t('test.saveWait') : !tests.data ? t('test.saveNeedsList') : !name.trim() ? t('test.saveNeedName') : undefined;

  const sendButton = (
              <Button variant={quiet ? 'secondary' : 'primary'} icon="play" busy={send.busy} isDisabled={send.locked} onPress={() => void go()} data-send="">
                {t('test.send')}
              </Button>
  );
  const answerPart = (
        <div className={s.testCell}>
        <Part title={t('test.answer')} bare={bench && !send.busy && !answer}>
          {send.busy ? (
            <>
              <Spinner label={t('outcome.busy')} />
              <NotifyHint kind="script" />
            </>
          ) : answer ? (
            <div className={s.answer} role="status">{/* the live answer of the send */}
              <StatusPill tone={answer.unknown ? 'warn' : answer.status < 400 ? 'ok' : 'danger'} dot>
                {answer.unknown ? t('test.unknown') : answer.status < 400 ? t('test.ok') : t('test.failed')} · {answer.status}
              </StatusPill>
              <RowNote>{t('test.took', { ms: answer.ms })}</RowNote>
              {answer.headers && answer.size !== undefined ? (
                <>
                  <div className={s.answerWide}>
                    <Facts layout="spec"
                      items={[
                        ...(factsShown ? [{ label: t('test.contentType'), value: answer.headers.find(([k]) => k === 'content-type')?.[1] ?? t('test.noType'), mono: true }] : []),
                        { label: t('test.size'), value: formatBytes(answer.size) },
                      ]}
                    />
                  </div>
                  {factsShown ? (
                    <div className={s.answerWide}>
                      {answer.headers.length > 0 ? (
                        <Disclosure title={t('test.headersCount', { count: answer.headers.length })}>
                          <Facts layout="spec" label={t('test.headers')} columns={1} items={answer.headers.map(([k, v]) => ({ label: k, value: v, mono: true }))} />
                        </Disclosure>
                      ) : (
                        <RowNote>{t('test.noHeaders')}</RowNote>
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}
              {answer.withheld && !bodyShown ? <div className={s.answerWide}><RowNote>{t('test.withheldNote')}</RowNote></div> : null}
              <span className={s.answerWide}>
                <Button variant="ghost" size="sm" icon={bodyShown ? 'chevron-down' : 'chevron-right'} aria-expanded={bodyShown} onPress={() => setBodyShown((v) => !v)}>
                  {answer.withheld ? (bodyShown ? t('test.hideAnswer') : t('test.showAnswer')) : bodyShown ? t('test.hideBody') : t('test.showBody')}
                </Button>
              </span>
              {bodyShown ? <div className={s.answerCode}><CodeBlock label={t('test.answer')} code={shownBody} lang={shownLang} wrap // reason: a response body of no certain language shows as the server sent it
              /></div> : null}
            </div>
          ) : bench ? (
            <div className={s.noAnswer}>{item.lastRun ? <b data-bad={item.lastRun === 'failed' ? '' : undefined}>{t(`lastRun.${item.lastRun}`)}</b> : null}<span>{t('test.noAnswerBody')}</span></div>
          ) : (
            <EmptyState size="sm" icon="play" title={t('test.noAnswer')} body={t('test.noAnswerBody')} />
          )}
        </Part>
        </div>
  );
  /* On the bench a script without saved tests says nothing about them: Save as test stands by Send. */
  const savedPart = bench && comp.caps?.tests && !saving.out && !tests.data?.cases?.length ? null : <SubSection title={t('test.saved')} state={{ kind: 'ready' }}>
        <ChangeBanner out={saving.out} what="tests" onDismiss={saving.settle} onCheck={() => opSaved.checkWith(place, saving.settle, () => readBackOf(saving.settle, putH, delH), () => { void tests.refetch(); })} onForce={saving.force} />
        {!comp.caps?.tests ? (
          <EmptyState size="sm" icon="info" title={t('test.oldKit')} body={t('test.oldKitBody')} />
        ) : tests.data && tests.data.cases.length > 0 ? (
          <ItemList
            label={t('test.saved')}
            items={tests.data.cases.map((c) => {
              const runIt = {
                id: 'run',
                label: t(bench ? 'bench.run' : 'test.run'),
                icon: 'play' as const,
                ...(send.locked ? { disabledReason: t('test.runWait') } : savedBody(c.body) === null ? { disabledReason: t('test.runBodyUnreadable') } : {}),
                onPress: () => {
                  // A held send stays bound to its own request (Send again resends it): nothing replaces it until it settles.
                  if (send.locked) return;
                  const m = c.method === 'POST' ? 'POST' : 'GET';
                  // The body as saved (a JSON value written as JSON); the form shows what is sent.
                  const b = savedBody(c.body);
                  if (b === null) return;
                  setMethod(m);
                  setRoute(c.route);
                  const as = c.body ? savedBodyKind(c.body) : undefined;
                  formNow.current = { method: m, route: c.route, body: b, bodyAs: as };
                  if (m === 'POST') { setBody(b); setBodyAs(as); }
                  // A case without a body sends none: null, never the kind the form had before.
                  void go(m, c.route, m === 'POST' ? b : '', m === 'POST' ? (as ?? null) : null);
                },
              };
              // Remove lives in the frameless ⋯ menu and waits, with its reason, while another change to the saved tests is open.
              const removeItem = {
                id: 'remove',
                label: t('test.remove'),
                icon: 'trash' as const,
                tone: 'danger' as const,
                ...(saving.locked ? { isDisabled: true, disabledReason: t('test.removeWait') } : {}),
                onAction: () => setRemoveId(c.id),
              };
              return {
                id: c.id,
                title: c.name,
                meta: [`${c.method} ${c.route}`] as const,
                actions: { inline: [runIt] as const, ...(canSave ? { menu: [removeItem] } : {}) },
              };
            })}
          />
        ) : (
          <EmptyState size="sm" title={t('test.noSaved')} body={t('test.noSavedBody')} />
        )}
      </SubSection>;

  return (
    <Stack gap={4}>
      <div className={bench ? s.testBench : s.testGrid} ref={grid}>
        {/* Each pane in its own cell: two sections side by side are not a run of sections (no rule between them). */}
        <div className={s.testCell}>
        <Part title={t('test.request')} description={t('test.body')} bare={bench}>
          <Stack gap={3}>
            <FieldRow>
              <ChooseOne
                drawn
                label={t('test.method')}
                options={[
                  { value: 'GET', label: 'GET' },
                  { value: 'POST', label: 'POST' },
                ]}
                value={method}
                onChange={(v) => { setMethod(v as 'GET' | 'POST'); setTyped(true); }}
              />
              <div className={s.grow}>
                <TextField label={t('test.address')} value={route} onChange={(v) => { setRoute(v); setTyped(true); }} mono />
              </div>
              {bench ? sendButton : null}
              {canSave && bench && !naming ? <Button size="sm" variant="ghost" icon="plus" onPress={() => setNaming(true)}>{t('test.saveAs')}</Button> : null}
            </FieldRow>
            {method === 'POST' ? <TextField label={t('test.requestBody')} placeholder={BODY_EXAMPLE} value={body} onChange={(v) => { setBody(v); setBodyAs(undefined); setTyped(true); }} multiline rows={6} mono /> : null}
            <Row wrap>
              {bench ? null : sendButton}
              <InlineOutcome out={send.out} what="tests" onDismiss={send.settle} />
              {/* The terminal stacks the Answer under the request and the save form, out of view on a short screen: the
                  answer's verdict also shows by Send, so a pass and a failure never look alike there. The web shows the
                  Answer beside the request (or right under it), so it is not repeated. An unknown outcome says itself above.
                  Only for the request the form still holds, and never while a send is held: a changed address, method,
                  body or body encoding, or a held request the form now shows, is not what that verdict answered. */}
              {answer && !answer.unknown && !send.busy && !run.held && send.out?.kind !== 'pending' && answer.sent.m === method && answer.sent.r === route && (method === 'GET' || (answer.sent.b === body && answer.sent.as === bodyAs)) && hostEnv().browserPage !== true ? (
                <>
                  <StatusPill tone={answer.status < 400 ? 'ok' : 'danger'} dot>
                    {answer.status < 400 ? t('test.ok') : t('test.failed')} · {answer.status}
                  </StatusPill>
                  <RowNote>{t('test.took', { ms: answer.ms })}</RowNote>
                </>
              ) : null}
              {send.out?.kind === 'pending' ? <Button size="sm" icon="reload" onPress={onSendAgain}>{t(again.button)}</Button> : null}
            </Row>
            <ConfirmDialog sign="scripts"
              overlayId="script-test-remove" confirmIcon="trash"
              isOpen={!!removeAsk}
              onOpenChange={(o) => { if (!o) setRemoveId(null); }}
              title={t('test.removeTitle', { name: removeAsk?.name ?? '' })}
              body={t('test.removeBody')}
              tone="danger"
              confirmLabel={t('test.remove')}
              // A change to the saved tests that began while the confirm is open leaves it open with Remove off, saying why.
              {...(saving.locked ? { confirmDisabled: true, confirmDisabledReason: t('test.removeWait') } : {})}
              onConfirm={() => {
                const c = removeAsk;
                if (c && saving.locked) return;
                setRemoveId(null);
                if (!c) return;
                void writeCases(tests.data?.cases.filter((x) => x.id !== c.id) ?? [], t('test.removedToast'));
              }}
            />
            <ConfirmDialog sign="scripts"
              overlayId="scripts-test-send-again"
              confirmIcon="reload"
              isOpen={askAgain !== null}
              onOpenChange={(open) => { if (!open) setAskAgain(null); }}
              title={t(again.title)}
              body={t(again.body)}
              confirmLabel={t(again.confirm)}
              onConfirm={() => void sendAgain()}
            />
            {/* A request can be saved as a test before it is run, or when the script does not answer. */}
            {canSave && (!bench || naming) ? (
              <Stack gap={1}>
                <FieldRow>
                  <div className={s.grow}>
                    <TextField label={t('test.saveName')} value={name} onChange={setName} />
                  </div>
                  <Button isDisabled={saveReason !== undefined} aria-describedby={saveReason ? saveNoteId : undefined} busy={saving.busy} onPress={() => void saveAsTest()}>
                    {t('test.saveAs')}
                  </Button>
                </FieldRow>
                {saveReason ? <RowNote><span id={saveNoteId}>{saveReason}</span></RowNote> : null}
              </Stack>
            ) : null}
          </Stack>
        </Part>
        </div>
        {bench ? null : answerPart}
      </div>
      {bench ? (answerAt ? <Into place={answerAt}>{answerPart}{savedPart}</Into> : null) : savedPart}
    </Stack>
  );
}
