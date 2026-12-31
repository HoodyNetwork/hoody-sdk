// Network > Exit address: where requests through the computer's proxy leave from. Shows the
// egress program's upstream (GET /api/v1/egress/upstream), sets another one (PUT, the proxy URL as plain text) or
// goes back to the computer's own address (DELETE). An upstream that cannot be used is refused, never bypassed:
// the program answers 502 rather than send from the computer's own address, and the page says so before a set.
// The login rides only the one PUT: typed into the form (never prefilled), taken out of it when sent, kept by the
// mutation only until its send settles (reset), never in a lock key, identity, log or URL; a read reports only
// that a login is set. Each change is sent once: a lost answer is held until a fresh read proves it or its
// sender dismisses that hold after a warning, and it is shown as unknown, never as failed.
// The setting reads as a diagram (your app, the computer's proxy,
// the exit, the internet); the current exit is one button that opens the choice.
// The choice offers what the egress program accepts: the computer's own address (DELETE), another computer of yours
// on another server (PUT of that computer's proxy as an https upstream, so traffic leaves from its server), or your
// own proxy (the form). The other computer's proxy address works like a password: it rides only the one PUT; the
// change's identity names that computer by its ids (`via`), never by address, and the page shows its name, never the
// address (a read of the exit keeps the host in the query cache only, as for any exit).
import { hostEnv } from '@core';
import { useWindowRequest } from './DetailView.windows';
import { EXIT_LOCK, DOCS_EXIT, DOCS_VPN, SCHEMES, isScheme, proxyLabel, viaOf, viaKey, serverKey, looksLocal, formProblem, formReady, formMissing, upstreamLine, placed, useUpstream, useSet, useClear, ownHold, EMPTY } from './ExitIp.pure';
export { EXIT_LOCK, SCHEMES, exitStateOf, proxyLabel, viaOf, looksLocal, validHost, validPort, formProblem, formReady, upstreamLine, setProved, clearProved, exitTable, useExitGlance } from './ExitIp.pure';
export type { Scheme, ExitState, ExitForm, FormProblem, SetVars, ClearVars, ExitGlance } from './ExitIp.pure';
import type { Scheme, ExitState, ExitForm, SetVars, ClearVars } from './ExitIp.pure';
import { AnatomySection, Band, Beside, Button, ChoiceCards, SR_ONLY, ConfirmDialog, Drawer, ComputerReads, FormFooter, HeldBand, Icon, InfoTip, PixelSign, type PixelSignName, SignText, Link, Outcome, Notice, SecretInput, Select, NumberTextField, Skeleton, Stack, TextField, Why, useComputerChoice, useStrings, useWipeOn, type OutcomeLike } from '@kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { subjectOf, useComputers } from '../data';
import { bucket, withoutKit } from '../logic';
import type { Computer } from '../types';
import { useNewComputer } from '../beside';
import { proxyUrl } from './ConnectProxy';
import type { NoInternetHandle } from './NoInternet.logic';
import { useHeldChangeOf, useRunner } from './runner';
import { pageFaq } from '../faq';
import pageStrings from '../strings.en.json';
import strings from './ExitIp.strings.en.json';
import s from './parts.module.css';
import n from './Network.module.css';
import { ComputerPick, PickField } from '../../../kit/pick';
import { QuietNote } from './TabA';
import { ActRow } from './inside/access/ActRow';
/** A host name as an example: the same in every language. */
const HOST_EXAMPLE = 'proxy.example.com';
type Choice = 'own' | 'computer' | 'proxy';

/** `noInternet`: Internet access on the same tab (Firewall renders this section), for "Block internet access" under the
 *  choices; absent, it is not offered there. `rows`: the short form of the place Access, the way as a small drawing and what can be done as
 *  rows, these first; its two docs links then stand in the fold under it (ExitDocs). */
export function ExitIp({ c, canWrite, noInternet, rows }: { c: Computer; canWrite: boolean; noInternet?: NoInternetHandle; rows?: { first: ReactNode } }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(pageStrings));
  const subject = subjectOf(c);
  const running = bucket(c.status) === 'running';
  const up = useUpstream(subject, running);
  const pickSet = (i: Record<string, unknown>) => i.computer === c.id && i.act === 'set';
  const pickClear = (i: Record<string, unknown>) => i.computer === c.id && i.act === 'clear';
  // core keeps a mutation's variables (the login, in `line`) until reset: the form resets it once the send settles.
  const setM = useSet();
  const set = useRunner(setM, { lock: EXIT_LOCK, pick: pickSet, vars: (i): SetVars => ({ ...subject, scheme: isScheme(i.scheme) ? i.scheme : 'socks5h', host: String(i.host ?? ''), port: Number(i.port ?? 0), login: i.login === true, line: '', ...(typeof i.via === 'string' ? { via: i.via } : {}) }) });
  const clear = useRunner(useClear(), { lock: EXIT_LOCK, pick: pickClear, vars: (): ClearVars => subject });
  const own = { set: ownHold('set', useHeldChangeOf(EXIT_LOCK, pickSet)), clear: ownHold('clear', useHeldChangeOf(EXIT_LOCK, pickClear)) };

  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [form, setForm] = useState<ExitForm>(EMPTY);
  const [choice, setChoice] = useState<Choice>('proxy');
  // Two steps: first what the traffic leaves from, then the boxes of that choice, where it has any.
  const [filling, setFilling] = useState(false);
  const boxes = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const stepped = useRef(false);
  // The step that opens takes the keyboard: the button pressed in the step before is gone or off.
  useEffect(() => {
    if (!stepped.current) return;
    stepped.current = false;
    // A terminal's window puts the keyboard on its first control by itself.
    if (hostEnv().browserPage === true) (filling ? boxes : cards).current?.focus();
  }, [filling]);
  const step = (on: boolean) => { stepped.current = true; setFilling(on); };
  const [viaPick, setViaPick] = useState<string | undefined>(undefined);
  // The computers this one can leave through: running, on another server, with the Hoody Kit (its proxy is one of the
  // Kit's programs) and a proxy address. Names only on screen.
  const list = useComputers().data;
  const names = new Map((list ?? []).map((x) => [viaKey(x), x.name] as const));
  const choiceOf = useComputerChoice();
  const others = (list ?? []).filter((x) => x.id !== c.id && bucket(x.status) === 'running' && !!serverKey(x) && serverKey(x) !== serverKey(c) && !withoutKit(x) && !!proxyUrl(x));
  // Another computer as the exit, as a noun for sentences and the diagram: its name when listed, never its address.
  const viaName = (v: string): string => { const other = names.get(v); return other ? t('net.exit.via', { other }) : t('net.exit.viaUnknown'); };
  const exitName = (x: { scheme: string; host: string; port: number | null }): string => {
    const v = x.host ? viaOf(x.host) : null;
    return v ? viaName(v) : proxyLabel(x);
  };
  const wipe = () => setForm((f) => ({ ...f, user: '', password: '' }));
  // Another computer, a route change or the end of the session: the login typed does not survive.
  useWipeOn(wipe, c.id);
  useEffect(() => {
    setEditing(false);
    setAsking(false);
    setForm(EMPTY);
    setViaPick(undefined);
    setM.reset();
    set.reset();
    clear.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);
  // The drawer and the "own address" question can close without the person: the computer stops, loses its address, or
  // the access to change it. The typed exit and login go with them; a send already made keeps its hold (no runner is
  // reset here), and a refused one stays said on the tab.
  const eligible = canWrite && running && placed(subject);
  useEffect(() => {
    if (eligible) return;
    setEditing(false);
    setAsking(false);
    setForm(EMPTY);
  }, [eligible]);

  // A failed re-read, or one waiting for the network, keeps the old answer in the cache: it is not the exit now, so
  // nothing acts on it.
  const unread = up.isError || up.fetchStatus === 'paused';
  const st = unread ? undefined : up.data;
  const current = st && st.kind !== 'direct' && st.kind !== 'unknown' ? st : null;
  // An open "Use its own address" keeps what it warned about (a login that can't be recovered) through a failed re-read,
  // from the last good read, but sends nothing until a read succeeds.
  const lastLogin = !!(up.data && up.data.kind !== 'direct' && up.data.kind !== 'unknown' && up.data.login);
  const heldAny = set.held !== null || clear.held !== null;
  const locked = !canWrite || set.busy || clear.busy || heldAny;
  // A failed re-read, or one that answered nothing readable: an open drawer keeps its draft and the last read's login
  // warning, but sends no exit change and marks nothing as "now" until a read succeeds.
  const stale = unread || (!up.isPending && up.data?.kind === 'unknown');
  const problem = formProblem(form);
  const close = () => {
    setEditing(false);
    setForm(EMPTY);
    setViaPick(undefined);
  };
  const currentVia = current?.host ? viaOf(current.host) : null;
  const open = () => {
    set.reset();
    clear.reset();
    setFilling(false);
    setChoice(currentVia ? 'computer' : 'proxy');
    setViaPick(currentVia ? others.find((x) => viaKey(x) === currentVia)?.id : undefined);
    setEditing(true);
  };
  const canOpen = canWrite && !locked && !!st && st.kind !== 'unknown';
  useWindowRequest('network-', eligible && up.isPending, (request) => {
    if (!eligible || !canOpen || editing || asking) return;
    if (request === 'exit') open();
    else if (request === 'own' && current) setAsking(true);
  });
  const viaTarget = others.find((x) => x.id === viaPick);
  const adding = useNewComputer(setViaPick, true, (id) => others.some((x) => x.id === id));
  // Disable internet blocks outgoing connections only, with Internet access's own question; it sends nothing to the
  // exit, so the exit chosen stays set and applies again once internet access is allowed.
  const canBlock = !!noInternet && noInternet.state === 'off' && noInternet.canChange;
  const ready = choice === 'own' ? !!current : choice === 'computer' ? !!viaTarget : formReady(form);
  // "Use this exit" is off while a required box is empty: the footer names which one (a bad value shows at its own
  // field, and a change on its way or an unread exit already say why above).
  const missing = formMissing(form);
  // The choice has boxes of its own and they are not shown yet: the button goes on to them, and sends nothing.
  const hasBoxes = choice === 'proxy' || choice === 'computer';
  const goesOn = hasBoxes && !filling;
  const canGoOn = choice === 'proxy' || others.length > 0;
  const need = goesOn || locked || stale || ready ? undefined : choice === 'proxy' ? (missing && problem === null ? t(`exit.form.need.${missing}`) : undefined) : choice === 'computer' && others.length > 0 ? t('exit.computer.need') : undefined;
  const blockInstead = () => {
    if (!canBlock || !noInternet) return;
    close();
    noInternet.block();
  };
  const sendVia = () => {
    if (!viaTarget || locked || stale) return;
    const host = new URL(proxyUrl(viaTarget)).hostname;
    // The address goes into the one PUT body only; the change is named by the computer's ids.
    const vars: SetVars = { ...subject, scheme: 'https', host: '', port: 443, login: false, line: `https://${host}:443`, via: viaKey(viaTarget) };
    void set.run(vars).then((r) => {
      setM.reset();
      void up.refetch();
      if (r.outcome === 'done') close();
    });
  };
  const sendOwn = () => {
    if (!current || locked || stale) return;
    void clear.run(subject).then((r) => {
      void up.refetch();
      if (r.outcome === 'done') close();
    });
  };
  const submit = () => (choice === 'own' ? sendOwn() : choice === 'computer' ? sendVia() : send());
  const send = () => {
    if (!formReady(form) || locked || stale) return;
    const line = upstreamLine(form);
    const host = form.host.trim().toLowerCase();
    // Another computer's proxy typed by hand is still that computer's key: named by its ids, the host only in `line`.
    const via = viaOf(host);
    const vars: SetVars = { ...subject, scheme: form.scheme, host: via ? '' : host, port: Number(form.port.trim()), login: !!form.user, line, ...(via ? { via } : {}) };
    // The login leaves the form now: `line` is its only copy, handed to the one send. So does a computer's proxy host
    // (a key): the drawer may stay open on a pending or lost answer, and must not keep showing it.
    setForm((f) => ({ ...f, user: '', password: '', ...(via ? { host: '' } : {}) }));
    void set.run(vars).then((r) => {
      // Settled, whatever the outcome: the send's variables (the login) leave the mutation cache now.
      setM.reset();
      void up.refetch();
      if (r.outcome === 'done') close();
    });
  };
  const clearNow = () => {
    if (stale) return;
    setAsking(false);
    if (locked) return;
    void clear.run(subject).then(() => void up.refetch());
  };
  const setOutcome: OutcomeLike | undefined = set.outcome?.kind === 'failed' ? { ...set.outcome, message: t('exit.form.failed', { name: c.name }) } : set.outcome;
  // The change in flight or held answers in the footer, whichever choice shows (the choice is locked meanwhile).
  const showsClear = clear.busy || clear.held !== null ? true : set.busy || set.held !== null ? false : choice === 'own';
  const formOutcome = showsClear ? clear.outcome : setOutcome;

  const fields = !!(form.host || form.port || form.user || form.password);

  const waitWhy = t(!st || st.kind === 'unknown' ? 'exit.reason.unread' : 'exit.reason.wait', { name: c.name });
  return (
    <AnatomySection
      headingStyle="group"
      id="net-exit"
      title={t('exit.title')}
      headless={!!rows}
      description={rows ? undefined : t('exit.lede', { name: c.name })}
      actions={rows ? undefined : {
        // Secondary: the tab's one decisive action is the firewall's Add a rule. The docs are two quiet links under the route.
        ...(eligible ? { secondary: [{ id: 'exit-change', label: t('exit.change'), opens: 'dialog' as const, onPress: open, ...(canOpen ? {} : { disabledReason: waitWhy }) }] } : {}),
        ...(eligible && current ? { menu: [{ id: 'exit-own', label: t('exit.clear'), opens: true, isDisabled: locked, ...(locked ? { disabledReason: t('exit.reason.wait', { name: c.name }) } : {}), onAction: () => setAsking(true) }] } : {}),
      }}
      notices={
        <>
          {set.held && !editing ? (
            <HeldBand overlayId="computers-exit-ip-held-dismiss-set" text={t(set.held.login === false ? 'exit.held.set' : 'exit.held.setLogin', { proxy: typeof set.held.via === 'string' ? viaName(set.held.via) : proxyLabel({ scheme: String(set.held.scheme ?? ''), host: String(set.held.host ?? ''), port: typeof set.held.port === 'number' ? set.held.port : null }), name: c.name })} dismissTitle={t('exit.held.dismissTitle')} dismissBody={t('exit.held.dismissBody', { name: c.name })} dismissGo={t('exit.held.dismissGo')} elsewhere={t('exit.held.elsewhere')} readOnly={!own.set} attempt={set.hold} onCheck={() => set.check()} onDismiss={set.dismiss} />
          ) : null}
          {clear.held ? <HeldBand overlayId="computers-exit-ip-held-dismiss-clear" text={t('exit.held.clear', { name: c.name })} dismissTitle={t('exit.held.dismissTitle')} dismissBody={t('exit.held.dismissBody', { name: c.name })} dismissGo={t('exit.held.dismissGo')} elsewhere={t('exit.held.elsewhere')} readOnly={!own.clear} attempt={clear.hold} onCheck={() => clear.check()} onDismiss={clear.dismiss} /> : null}
          <Outcome outcome={clear.held ? undefined : clear.outcome} doneText={t('exit.clear.done', { name: c.name })} />
          {/* A set the program refused, after its drawer closed (by the person or the page): said here until Change, also
              while the computer is stopped or has no address. */}
          {!editing && set.outcome?.kind === 'failed' ? <Outcome outcome={setOutcome} doneText={t('exit.form.done')} /* noDetails: the runner keeps only the outcome; the send's mutation, with its error, is reset at settle so the login leaves the cache */ /> : null}
          {!canWrite && running && placed(subject) ? <Band size="table">{t('exit.noWrite')}</Band> : null}
        </>
      }
      state={{ kind: 'ready' }}
    >
      {rows && placed(subject) ? (
        <QuietNote tip={<InfoTip text={t('exit.lede', { name: c.name })} subject={t('exit.title')} />}>{t('exit.way', { name: c.name })}</QuietNote>
      ) : null}
      {!running ? (
        <>
          <Diagram name={c.name} st={undefined} stopped small={!!rows} />
          <QuietNote>{t('exit.stopped', { name: c.name })}</QuietNote>
        </>
      ) : !placed(subject) ? (
        <QuietNote>{t('exit.noAddress', { name: c.name })}</QuietNote>
      ) : (
        <div className={s.stack}>
          {!up.isPending && (!st || st.kind === 'unknown' || up.isError) ? (
            <ComputerReads failures={[{ id: c.id, context: t('exit.readFailed', { name: c.name }), error: up.error, retry: up.refetch, busy: up.isFetching }]} />
          ) : null}
          <Diagram name={c.name} st={up.isPending ? 'pending' : up.isError ? undefined : st} label={exitName} small={!!rows} />
          <div role="status" /* reason: the exit setting in words, announced when it changes */>
            {up.isPending || !st || st.kind === 'unknown' || up.isError ? null : st.kind === 'direct' ? (
              <p className={SR_ONLY}>{t('exit.direct', { name: c.name })}</p>
            ) : (
              <>
                <p className={SR_ONLY}>{t(!st.host ? 'exit.unnamed' : st.kind === 'active' ? 'exit.active' : st.kind === 'unavailable' ? 'exit.unavailable' : 'exit.setOld', { proxy: exitName(st), name: c.name })}</p>
                {st.login ? <p className={SR_ONLY}>{t('exit.login')}</p> : null}
                {st.kind === 'set' && st.host ? <QuietNote>{t('net.exit.notReported', { name: c.name })}</QuietNote> : null}
                {!st.host || st.kind === 'unavailable' ? (
                  <p className={s.help} aria-hidden /* reason: the sentence above says it in full */>
                    {t(!st.host ? 'net.refused.unnamed' : 'net.refused', { name: c.name })}
                  </p>
                ) : null}
                {looksLocal(st.host) ? <Notice level="warn">{t('exit.local', { name: c.name })}</Notice> : null}
              </>
            )}
          </div>

        </div>
      )}
      {rows ? (
        <div className={n.acts}>
          {rows.first}
          {eligible ? <ActRow sign="sign" name={t('exit.form.title')} value={st?.kind === 'direct' ? t('net.exit.own', { name: c.name }) : current?.host ? exitName(current) : undefined} reason={canOpen ? undefined : waitWhy} onPress={open} /> : null}
          {eligible && current ? <ActRow sign="home" name={t('exit.clear')} reason={locked ? t('exit.reason.wait', { name: c.name }) : undefined} onPress={() => setAsking(true)} /> : null}
        </div>
      ) : <ExitDocs />}
      <Drawer sign="map" overlayId="computers-exit-ip" resizeKey="computers-exit-ip"
        isOpen={eligible && editing}
        onOpenChange={(o) => !o && close()}
        title={t('exit.form.title')}
        subtitle={t('exit.form.why', { name: c.name })}
        size="md" height="fit"
        dirty={fields}
        busy={set.busy || clear.busy}
        {...(set.busy || clear.busy ? {} : { guardParams: ['sel', 'tab'] })}
        {...(filling && !heldAny ? { onBack: () => step(false), backLabel: t('exit.back') } : {})}
        footer={
          <FormFooter
            dirty={goesOn ? canGoOn : ready}
            requireDirty={false}
            submitDisabled={goesOn ? !canGoOn || locked : !ready || locked || stale}
            busy={set.busy || clear.busy}
            busyLabel={t('exit.form.busy')}
            doneText={choice === 'own' ? t('exit.clear.done', { name: c.name }) : t('exit.form.done')}
            outcome={goesOn ? undefined : formOutcome}
            reason={goesOn ? t('exit.next.why') : need}
            onCheck={() => (showsClear ? clear.check() : set.check())}
            submitLabel={goesOn ? t('exit.next') : choice === 'own' ? t('exit.clear.go') : t('exit.form.go')}
            onSubmit={goesOn ? () => step(true) : submit}
            onCancel={close}
          />
        }
      >
        {/* A group, not a <form>: the footer's button is the one way to send, so one press is one send. */}
        <div className={s.stack} role="group" aria-label={t('exit.form.title')}>
          {stale ? <Band /* noDetails: the failed read shows its Details in the section */ tone="warn" size="table">{t('exit.reason.unread')}</Band> : null}
          {filling && hasBoxes ? (
            <div ref={boxes} tabIndex={-1} className={`${s.stack} ${n.step}`} role="group" aria-label={t(choice === 'computer' ? 'exit.pick.computer' : 'exit.pick.proxy')}>
              <p className={n.stepHead}>{t(choice === 'computer' ? 'exit.pick.computer' : 'exit.pick.proxy')}</p>
              {choice === 'computer' ? (
                /* The kit's computer picker: each row shows its state, place (city · server) and flag. */
                <PickField label={t('exit.computer.label')} description={adding.waits ?? t('exit.computer.rules', { name: c.name, other: viaTarget?.name ?? t('exit.computer.that') })}>
                  {(field) => (
                    <ComputerPick
                      {...field}
                      isDisabled={set.busy || clear.busy || heldAny}
                      computers={others.map((x) => choiceOf({ ...x, city: x.server?.city, country: x.server?.country }))}
                      value={viaPick}
                      onChange={(id) => { adding.drop(); setViaPick(id); }}
                      add={adding.add}
                    />
                  )}
                </PickField>
              ) : (
                <>
                  <Select<Scheme>
                    label={t('exit.form.scheme')}
                    options={SCHEMES.map((v) => ({ value: v, label: t(`exit.form.scheme.${v}`) }))}
                    value={form.scheme}
                    onChange={(v) => setForm((f) => ({ ...f, scheme: v }))}
                  />
                  <TextField
                    label={t('exit.form.host')}
                    description={t('exit.form.host.help')}
                    placeholder={HOST_EXAMPLE}
                    value={form.host}
                    onChange={(v) => setForm((f) => ({ ...f, host: v }))}
                    errorMessage={problem === 'host' ? t('exit.form.host.bad') : undefined}
                    mono
                    isRequired
                  />
                  <NumberTextField
                    label={t('exit.form.port')}
                    minValue={1}
                    maxValue={65535}
                    value={form.port}
                    onChange={(v) => setForm((f) => ({ ...f, port: v }))}
                    errorMessage={problem === 'port' ? t('exit.form.port.bad') : undefined}
                    isRequired
                  />
                  <TextField label={t('exit.form.user')} value={form.user} onChange={(v) => setForm((f) => ({ ...f, user: v }))} autoComplete="off" />
                  <SecretInput
                    label={t('exit.form.password')}
                    description={t('exit.form.password.help', { name: c.name })}
                    value={form.password}
                    onChange={(v) => setForm((f) => ({ ...f, password: v }))}
                    errorMessage={problem === 'needsUser' ? t('exit.form.password.needsUser') : undefined}
                    resetKey={c.id}
                  />
                </>
              )}
              {lastLogin ? <QuietNote>{t('exit.form.replaceLogin')}</QuietNote> : null}
              <QuietNote tip={<InfoTip text={t('exit.form.refuse', { name: c.name })} subject={t('exit.form.title')} />}>{t('exit.form.care', { name: c.name })}</QuietNote>
            </div>
          ) : (
          <div ref={cards} tabIndex={-1} className={`${s.stack} ${n.step}`}>
          {!current && !stale && noInternet?.state !== 'on' ? <QuietNote>{t('exit.pick.own.now', { name: c.name })}</QuietNote> : null}
          <ChoiceCards<Choice>
            label={t('exit.pick.label')}
            isDisabled={set.busy || clear.busy || heldAny}
            value={choice}
            onChange={setChoice}
            options={[
              // Going back to its own address: only where it uses another one. Once picked it stays, also through a failed read.
              ...(current || choice === 'own' ? [{
                isDisabled: !current,
                value: 'own' as const,
                icon: 'ip' as const,
                name: t('exit.pick.own', { name: c.name }),
                line: t('exit.pick.own.desc', { name: c.name }),
                detail: <QuietNote>{lastLogin ? t('exit.clear.bodyLogin', { name: c.name }) : t('exit.clear.body', { name: c.name })}</QuietNote>,
              }] : []),
              // These two have boxes of their own: the next step.
              {
                value: 'computer',
                icon: 'computer',
                name: t('exit.pick.computer'),
                line: t('exit.pick.computer.short'),
                detail: <QuietNote>{others.length ? t('exit.pick.computer.desc') : t('exit.computer.none', { name: c.name })}</QuietNote>,
              },
              {
                value: 'proxy',
                icon: 'server',
                name: t('exit.pick.proxy'),
                line: t('exit.pick.proxy.desc'),
              },
            ]}
          />
          {/* No exit at all, so it is not one of the choices: an action of its own, asked by Internet access. */}
          {noInternet ? (
            <div className={s.stack} role="group" aria-label={t('exit.pick.off')}>
              <QuietNote>{t(noInternet.state === 'on' ? 'exit.pick.off.on' : 'exit.pick.off.desc', { name: c.name })}</QuietNote>
              {noInternet.state === 'on' ? null : (
                <div><Button size="sm" isDisabled={!canBlock || set.busy || clear.busy || heldAny} onPress={blockInstead}>{t('exit.pick.off')}</Button></div>
              )}
              <Why question={t('exit.pick.off.whyQ')} faq={{ item: byId.firewall, label: t('exit.pick.off.more') }}>
                {t('exit.pick.off.why')}
              </Why>
            </div>
          ) : null}
          </div>
          )}
        </div>
      </Drawer>
      <Beside panel={adding.panel} />
      <ConfirmDialog sign="map" overlayId="computers-exit-ip-clear"
        isOpen={eligible && asking}
        onOpenChange={(o) => !o && setAsking(false)}
        title={t('exit.clear.title', { name: c.name })}
        body={lastLogin ? t('exit.clear.bodyLogin', { name: c.name }) : t('exit.clear.body', { name: c.name })}
        confirmLabel={t('exit.clear.go')}
        confirmDisabled={stale}
        onConfirm={clearNow}
      >
        {stale ? <Band /* noDetails: the failed read shows its Details in the section */ tone="warn" size="table">{t('exit.reason.unread')}</Band> : null}
      </ConfirmDialog>
    </AnatomySection>
  );
}

/** The docs of the exit: two quiet links. */
export function ExitDocs() {
  const t = useStrings(strings);
  return (
    <p className={n.more}>
      <Link href={DOCS_EXIT} variant="nav" iconEnd="external">
        {t('exit.docs')}
      </Link>
      <Link href={DOCS_VPN} variant="nav" iconEnd="external">
        {t('exit.vpn.docs')}
      </Link>
    </p>
  );
}

/** Your app → the computer's proxy → the exit → the internet. `st`: the last read (`pending` while the first is on its
 *  way; undefined or unknown when it could not be read). Every box is text; the current exit says so to a reader.
 *  The exit box is text: the section head's Use another exit opens the choice. `label`: how an exit is named (another
 *  computer by its name, never its address). `small`: with our signs, on the card itself. */
function Diagram({ name, st, stopped = false, small = false, label = proxyLabel }: { name: string; st: ExitState | 'pending' | undefined; stopped?: boolean; small?: boolean; label?: (x: { scheme: string; host: string; port: number | null }) => string}) {
  const t = useStrings(strings);
  const sign = (which: PixelSignName) => (small ? <PixelSign name={which} size={24} /> : null);
  const known = st && st !== 'pending' && st.kind !== 'unknown' ? st : null;
  const set = known && known.kind !== 'direct' ? known : null;
  const refused = !!set && (set.kind === 'unavailable' || !set.host);
  const arrow = (extra?: string) => (
    <li className={`${n.arrow} ${extra ?? ''}`} aria-hidden /* reason: drawn arrows between the boxes */>
      <span className={n.arrowRight}>
        <Icon name="arrow-right" size="sm" />
      </span>
      <span className={n.arrowDown}>
        <Icon name="arrow-down" size="sm" />
      </span>
    </li>
  );
  let exit: ReactNode;
  if (st === 'pending') exit = <Skeleton rows={1} variant="text" />;
  else if (!known) exit = <span className={n.boxMain}>{t('net.exit.unknown')}</span>;
  else if (!set)
    exit = (
      <span className={n.boxMain}>
        <span className={n.dot} aria-hidden /* reason: the "now" tag says it */ />
        <span>{t('net.exit.own', { name })}</span>{' '}
        <span className={n.tags}>({t('net.exit.now')})</span>
      </span>
    );
  else if (!set.host) exit = <span className={n.boxMain}>{t('net.exit.unread', { name })}</span>;
  else {
    const via = viaOf(set.host);
    const tags = [set.kind === 'active' ? t('net.exit.now') : set.kind === 'set' ? t('net.exit.set') : null, via ? t('net.exit.another') : null, set.login ? t('net.exit.login') : null, looksLocal(set.host) ? t('net.exit.local') : null].filter(Boolean);
    const shown = label(set);
    exit = (
      <>
        <span className={n.boxMain}>
          {set.kind === 'active' ? <span className={n.dot} aria-hidden /* reason: the "now" tag says it */ /> : null}
          {via ? <span>{t('net.exit.through', { what: shown })}</span> : <span className={n.mono}>{shown}</span>}
          {set.kind === 'unavailable' ? <> <span>{t('net.exit.cant')}</span></> : null}
        </span>
        {tags.length ? <> <span className={n.tags}>{tags.join(' · ')}</span></> : null}
      </>
    );
  }
  return (
    <div className={n.wrap}>
      <ol className={`${n.flow} ${stopped ? n.faded : ''}`} data-small={small ? '' : undefined} aria-label={t('exit.title')}>
        <li className={n.box}>{sign('laptop')}{t('net.app')}</li>
        {arrow()}
        <li className={n.box}>{sign('computer')}{stopped ? t('net.proxy.stopped', { name }) : t('net.proxy', { name })}</li>
        {arrow()}
        <li className={`${n.box} ${n.exit} ${refused ? n.danger : ''}`}>
          {sign('sign')}
          <span className={n.caption}>{t('net.exit.label')}</span>
          {exit}
          {known ? <> <span className={SR_ONLY}>{t('net.exit.current')}</span></> : null}
        </li>
        {refused ? (
          <li className={n.broken} aria-hidden /* reason: the line under the diagram says requests are refused */>
            <SignText sign={{ icon: 'x' }}>{t('net.broken')}</SignText>
          </li>
        ) : known ? (
          arrow(set?.kind === 'set' ? n.dashed : undefined)
        ) : null /* stopped or unknown: no route to the website is claimed */}
        <li className={n.box}>
          {sign('web')}
          <span>{t('net.site')}</span>
          <span className={n.tags}>{t('net.site.sub')}</span>
        </li>
      </ol>
    </div>
  );
}
