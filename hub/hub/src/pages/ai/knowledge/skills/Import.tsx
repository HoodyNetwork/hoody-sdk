// AI → Knowledge → Skills → Bring over: copy skills that Claude or Codex keep on this computer into this realm's skills.
// Two tiles say where from and how many; below them one list, every skill the same row: a tick, its name and what it does, and at
// most one short mark. A press on a row opens what is inside at its place: a skill of that name you already have (keep yours or
// replace it: Hoody keeps one skill under a name), the commands it runs once trusted, and its files, those that look like secrets
// marked. The agent copies a skill whole (only hidden files stay behind), so a file is left out by moving it away first, and the
// row says so. The foot brings the ticked ones over, one request per skill, each sent once; then the same window lists what came
// over, each with its own "Turn on and trust" (TurnOn.tsx). A lost answer is held until the list shows that folder with this
// import's record and a new install time, or Stop tracking. No path is sent: the agent finds the folder again itself.
import { useActionLink } from '../../auto/actionLink';
import { OnComputer } from '../../parts/OnComputer';
import { Nothing } from '../../place/Nothing';
import { Button, Checkbox, CodeBlock, ConfirmDialog, Drawer, ErrorState, Icon, Outcome, SegmentedControl, Skeleton, Stack, StatusPill, TextButton, useStrings, type Tone } from '@kit';
import { refusal } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type SkillsAt, useImport, useImportScan, usePress, useSkills } from './data';
import { useListBeforeSend } from './beforeSend';
import { fromImport, importable, installTimes, newSince, recordedRow, rootOf, takenIn, WRITE_ROOT, type ImportEntry, type ImportResult, type ImportSource } from './logic';
import { TurnOn } from './TurnOn';
import { useComputerName } from '../../useComputerName';
import own from './bring.strings.en.json';
import strings from './strings.en.json';
import s from './Import.module.css';

const TOOLS: readonly ImportSource[] = ['claude', 'codex'];
const FOLDER: Record<ImportSource, string> = { claude: '~/.claude/skills', codex: '~/.codex/skills' };
const TOOL_MARK = { claude: 'claude', codex: 'openai' } as const;
const keyOf = (e: ImportEntry) => `${e.source}/${e.relDir}`;
const nameOf = (e: ImportEntry) => e.name || e.relDir;
const checks = (e: ImportEntry) => e.commands.length > 0 || e.sensitive.length > 0;

/** How the window stands: choosing, sending one after the other, or what came of it. */
type Step = 'choose' | 'send' | 'after';
/** What became of one skill that was sent. */
type Fate = 'ok' | 'not' | 'unsure';
type Sender = (overwrite: boolean) => Promise<void>;

export function SkillImport({ at, isOpen, onOpenChange, onOpen }: { at: SkillsAt; isOpen: boolean; onOpenChange: (open: boolean) => void; onOpen: (id: string) => void }) {
  const t = useStrings(own);
  const name = useComputerName(at.target.container.id);
  const tl = useStrings(strings);
  const list = useSkills(at);
  const claude = useImportScan(at, isOpen ? 'claude' : null);
  const codex = useImportScan(at, isOpen ? 'codex' : null);
  const scans = { claude, codex };
  const [picked, setPicked] = useState<ImportSource | null>(null);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [replaces, setReplaces] = useState<readonly string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('choose');
  const [sent, setSent] = useState<readonly string[]>([]);
  const [now, setNow] = useState<string | null>(null);
  const [fates, setFates] = useState<Readonly<Record<string, Fate>>>({});
  const [asking, setAsking] = useState(false);
  const [senders] = useState(() => new Map<string, Sender>());
  const again = useCallback(() => { setTicked([]); setReplaces([]); setOpen(null); setStep('choose'); setSent([]); setNow(null); setAsking(false); }, []);
  // Closed: the next opening chooses anew. What is not settled stays with its folder (data.ts usePress, core's holds).
  useEffect(() => { if (!isOpen) { again(); setPicked(null); } }, [isOpen, again]);

  // The first tool that has something, until the person picks one.
  const tool: ImportSource = picked ?? (claude.data?.length === 0 && (codex.data?.length ?? 0) > 0 ? 'codex' : 'claude');
  const entries = useMemo(() => [...(claude.data ?? []), ...(codex.data ?? [])], [claude.data, codex.data]);
  const chosen = entries.filter((e) => ticked.includes(keyOf(e)));
  const replaced = chosen.filter((e) => replaces.includes(keyOf(e)));

  const tick = (e: ImportEntry, on: boolean) => {
    const k = keyOf(e);
    // Two that would land in one folder: the last one ticked counts.
    const rival = (x: string) => entries.some((o) => keyOf(o) === x && o.destRelDir === e.destRelDir);
    setTicked((was) => (on ? [...was.filter((x) => !rival(x)), k] : was.filter((x) => x !== k)));
    // What there is to check is shown with the tick.
    if (on && checks(e)) setOpen(k);
  };
  const replace = (e: ImportEntry, on: boolean) => {
    const k = keyOf(e);
    setReplaces((was) => (on ? [...was.filter((x) => x !== k), k] : was.filter((x) => x !== k)));
    tick(e, on);
  };
  const bring = async () => {
    const todo = chosen.map(keyOf);
    const swap = new Set(replaces);
    setAsking(false);
    setOpen(null);
    setSent(todo);
    setStep('send');
    for (const k of todo) {
      setNow(k);
      // The row holds its own request: gone with the window, and then nothing more is sent.
      await senders.get(k)?.(swap.has(k));
    }
    setNow(null);
    setTicked([]);
    setReplaces([]);
    setStep('after');
  };
  const say = useCallback((k: string, f: Fate | undefined) => setFates((was) => {
    if (was[k] === f) return was;
    const next = { ...was };
    if (f) next[k] = f; else delete next[k];
    return next;
  }), []);

  const choosing = step === 'choose';
  const scan = scans[tool];
  const ready = (scan.data ?? []).filter((e) => importable(e) && !e.collision && !takenIn(list.data, e.destRelDir) && !checks(e));
  const allReady = ready.every((e) => ticked.includes(keyOf(e)));
  const done = sent.filter((k) => fates[k] === 'ok').length;
  const n = chosen.length;
  const going = t('going', { n: Math.max(1, sent.indexOf(now ?? '') + 1), count: sent.length });
  const names = replaced.map((e) => e.destRelDir).join(', ');
  const wait = n === 0 ? t('go.why') : list.data === undefined ? tl('imp.listReading') : undefined;
  const foot = step === 'after'
    ? { primary: <Button variant="primary" onPress={() => onOpenChange(false)}>{t('after.done')}</Button>, secondary: <Button variant="secondary" onPress={again}>{t('after.back')}</Button>, cancel: false }
    : {
      primary: (
        <Button variant="primary" busy={step === 'send'} isDisabled={wait !== undefined} disabledReason={wait} onPress={() => { if (replaced.length > 0) setAsking(true); else void bring(); }}>
          {step === 'send' ? going : n > 0 ? t('go', { count: n }) : t('go.none')}
        </Button>
      ),
      reason: t('lands'),
    };

  return (
    <Drawer sign="book" overlayId="ai-skill-import" resizeKey="ai-skill-import" isOpen={isOpen} onOpenChange={onOpenChange} title={tl('imp.title')} why={t('why', { name })} size="md" busy={step === 'send'} {...foot}>
      <Stack gap={5}>
        {choosing ? <OnComputer target={at.target} /> : null}
        {choosing ? (
          <div role="group" aria-label={t('from')} className={s.from}>
            {TOOLS.map((x) => {
              const q = scans[x];
              const on = ticked.filter((k) => k.startsWith(`${x}/`)).length;
              const found = q.isPending ? t('looking') : q.data ? t('found', { count: q.data.length }) : t('unread');
              return (
                <button key={x} type="button" className={s.tile} aria-pressed={x === tool} onClick={() => { setPicked(x); setOpen(null); }}>
                  <span className={s.mark}><Icon name={TOOL_MARK[x]} /></span>
                  <span className={s.tileWords}>
                    <span className={s.tileName}>{tl(`imp.tool.${x}`)}</span>
                    <span className={s.quiet}>{found}{on > 0 ? `, ${t('ticked', { count: on })}` : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={s.top} role="status">
            <p className={s.big}>{step === 'send' ? going : done === sent.length ? t('after.all', { count: done }) : t('after.some', { done, count: sent.length })}</p>
            <p className={s.quiet}>{t('after.line')}</p>
          </div>
        )}
        {choosing && (scan.isPending ? <Skeleton rows={4} /> : !scan.data && (
          <ErrorState
            // noDetails: without an error the read answered, but without a list; there is no rejection to pass.
            {...(scan.error ? { error: scan.error } : { title: tl('imp.badScan') })}
            onRetry={() => void scan.refetch()}
            size="compact"
          />
        ))}
        {choosing && scan.data?.length === 0 && <Nothing scene="ai" title={t('none.title', { folder: FOLDER[tool] })} body={t(`none.body.${tool}`)} />}
        {choosing && ready.length > 3 && !allReady && (
          <div><TextButton onPress={() => setTicked((was) => [...was, ...ready.map(keyOf).filter((k) => !was.includes(k))])}>{t('tickReady', { count: ready.length })}</TextButton></div>
        )}
        {entries.length > 0 && (
          // Every found skill stays a row of this list, seen or not: its request and what became of it live in it.
          <ul className={s.rows} aria-label={choosing ? t(`list.${tool}`) : t('after.list')} hidden={choosing && !scan.data?.length}>
            {entries.map((e) => {
              const k = keyOf(e);
              return (
                <Entry key={k} at={at} e={e} step={step} isShown={choosing ? e.source === tool : sent.includes(k)} isNow={now === k}
                  isTicked={ticked.includes(k)} isReplacing={replaces.includes(k)} isOpen={open === k}
                  onToggle={() => setOpen(open === k ? null : k)} onTick={(on) => tick(e, on)} onReplace={(on) => replace(e, on)}
                  onAskReplace={() => { replace(e, true); setAsking(true); }}
                  onGone={() => void scans[e.source].refetch()} senders={senders} say={say} onOpen={onOpen} />
              );
            })}
          </ul>
        )}
      </Stack>
      <ConfirmDialog sign="book"
        overlayId="ai-skill-import-replace"
        isOpen={asking && replaced.length > 0}
        onOpenChange={(o) => { if (!o) setAsking(false); }}
        tone="danger"
        title={t('replace.title', { count: replaced.length, names })}
        body={t('replace.body', { names })}
        confirmLabel={t('replace.go')}
        onConfirm={() => void bring()}
      />
    </Drawer>
  );
}

interface EntryProps {
  at: SkillsAt; e: ImportEntry; step: Step; isShown: boolean; isNow: boolean; isTicked: boolean; isReplacing: boolean; isOpen: boolean;
  onToggle: () => void; onTick: (on: boolean) => void; onReplace: (on: boolean) => void; onAskReplace: () => void;
  /** The folder here no longer holds what the scan said: read the tool's folder again. */
  onGone: () => void;
  senders: Map<string, Sender>;
  say: (k: string, f: Fate | undefined) => void;
  onOpen: (id: string) => void;
}

function Entry({ at, e, step, isShown, isNow, isTicked, isReplacing, isOpen, onToggle, onTick, onReplace, onAskReplace, onGone, senders, say, onOpen }: EntryProps) {
  const t = useStrings(own);
  const tl = useStrings(strings);
  const k = keyOf(e);
  const list = useSkills(at);
  const run = useImport(at, e.destRelDir);
  const [stop, setStop] = useState(false);
  const held = run.outcome?.kind === 'pending';
  // A skill already in the folder it lands in: importing replaces it (overwrite), only after a warning.
  const taken = takenIn(list.data, e.destRelDir);
  // As an install: the folder's install times are read fresh at the press, from a whole list; anything less sends nothing.
  const [unsent, setUnsent] = useState<'read' | 'gone' | null>(null);
  const { readList } = useListBeforeSend(list);
  // This folder's last press from this page, kept across leaving (data.ts usePress).
  const [press, setPress] = usePress(at, 'import', e.destRelDir);
  // The answer core settled: this skill's own result, or null when the agent answered without it (it may have been imported).
  const result = run.outcome?.kind === 'done' ? ((run.outcome.data ?? null) as ImportResult | null) : undefined;
  // A lost or result-less answer proved by the list (this import's untampered record with an install time not there at the press).
  const row = recordedRow(list.data, e.destRelDir, fromImport(e.source, e.relDir));
  const proved = !!press && !held && !run.busy && (run.outcome === undefined || result === null) && newSince(row, press.before);
  // Unknown until proved or the person stops waiting: nothing more is sent for this folder meanwhile.
  const unknown = !proved && (result === null || press?.unknown === true);
  const unsettled = held || unknown;
  const answered: ImportResult | undefined = result ? result : proved ? { ok: true, name: '', kind: '' } : undefined;
  const mine = list.data?.items.find((r) => r.root === WRITE_ROOT && r.relDir === e.destRelDir && !r.origin?.tampered && r.origin?.provider === e.source && r.origin.refSource === e.relDir);
  const ok = importable(e);
  // The name is held by a skill this one cannot replace: only the one in the folder it lands in can be replaced.
  const blocked = ok && !taken && e.collision !== '';

  const send: Sender = async (overwrite) => {
    if (run.busy || unsettled) return;
    setUnsent(null);
    const fresh = await readList();
    if (!fresh?.complete) { setUnsent('read'); return; }
    // A Replace confirmed on an older list: the folder must still hold a skill, else nothing is sent (it may now be other files).
    if (overwrite && !takenIn(fresh, e.destRelDir)) { setUnsent('gone'); onGone(); return; }
    const before = installTimes(fresh, e.destRelDir);
    setPress({ before, unknown: false });
    const r = await run.run({ ...at, source: e.source, relDir: e.relDir, dest: e.destRelDir, overwrite, before });
    // Answered without this skill's result: unknown, recorded here (the press store outlives this row, so an answer that comes
    // after the window was left still holds the folder).
    if (r.outcome === 'done' && (r.data ?? null) === null) setPress({ before, unknown: true });
  };
  // The window sends the ticked rows one after the other, each through its own newest sender.
  useEffect(() => {
    senders.set(k, send);
    return () => { senders.delete(k); };
  });
  const fate: Fate | undefined = isNow || run.busy ? undefined : answered?.ok ? 'ok' : unsettled ? 'unsure' : unsent || answered || run.outcome ? 'not' : undefined;
  useEffect(() => say(k, fate), [say, k, fate]);

  useActionLink(`import-${e.source}-${e.relDir}-`, list.data !== undefined, (what) => {
    if (what === 'replace' && ok && taken && !unsettled && !run.busy) onAskReplace();
    if (what === 'stop' && ((held && !run.elsewhere) || (unknown && !held))) setStop(true);
  }, 'confirm');

  const about = ok ? e.description || t('noWords') : tl('imp.broken');
  const words = (
    <span className={s.words}>
      <bdi className={s.name}>{nameOf(e)}</bdi>
      <bdi className={s.line} title={about}>{about}</bdi>
    </span>
  );
  const stopTracking = run.elsewhere ? {} : { actions: <TextButton onPress={() => setStop(true)}>{tl('use.dismiss')}</TextButton> };
  const settle = held ? (
    <Outcome
      // noDetails: an import whose answer never came has no rejection; Check again reads the skills list.
      variant="block" outcome={run.outcome} onCheck={run.check} detail={run.elsewhere ? tl('imp.heldElsewhere') : tl('imp.held', { name: nameOf(e) })} {...stopTracking}
    />
  ) : unknown && (
    <Outcome
      // noDetails: the request was answered without this skill's result; there is no rejection. Check again reads the list.
      variant="block" outcome={{ kind: 'pending' }} onCheck={async () => { await list.refetch(); }} detail={tl('imp.noResult')} {...stopTracking}
    />
  );
  const stopDialog = (
    <ConfirmDialog sign="book"
      overlayId="ai-skill-import-stop"
      isOpen={stop}
      onOpenChange={setStop}
      title={tl('use.dismissTitle')}
      body={tl('use.dismissBody')}
      confirmLabel={tl('use.dismiss')}
      onConfirm={() => {
        setStop(false);
        // A result-less answer has no hold in core (its request was answered): stopping only forgets it here.
        if (unknown && !held) { if (press) setPress({ ...press, unknown: false }); run.reset(); return; }
        void run.dismiss();
      }}
    />
  );

  if (step !== 'choose') {
    const stands = fate === 'ok' ? t('after.over') : fate === 'not' ? t('after.not') : fate === 'unsure' ? t('mark.unsure') : t(isNow || run.busy ? 'after.sending' : 'after.waits');
    return (
      <li className={s.row} hidden={!isShown} data-skill={k}>
        <div className={s.still}>
          {words}
          {fate === 'ok' && mine && step === 'after' ? <TurnOn at={at} row={mine} onOpen={() => onOpen(mine.id)} /> : <span className={s.short}>{stands}</span>}
        </div>
        {(fate === 'not' || fate === 'unsure') && (
          <div className={s.said}>
            {settle}
            {unsent && (
              <Outcome
                // noDetails: nothing was sent; the list could not be read first, or the folder no longer holds a skill.
                variant="block" outcome={{ kind: 'not_sent' }} detail={unsent === 'read' ? tl('add.readFirst') : tl('add.notTaken', { folder: e.destRelDir })}
              />
            )}
            {answered && !answered.ok && (
              <Outcome
                // noDetails: the agent's result for this one skill, not a refusal of the request; its own text is never shown (Errors rule).
                variant="block" outcome={{ kind: 'failed' }} detail={answered.kind === 'exists' ? tl('imp.exists', { folder: e.destRelDir }) : answered.kind === 'dup_in_batch' ? tl('imp.dupInBatch') : tl('imp.failedPlain')}
              />
            )}
            {!unsent && run.outcome && run.outcome.kind !== 'pending' && run.outcome.kind !== 'done' && <Outcome variant="block" outcome={run.outcome} error={refusal(run.outcome)} />}
          </div>
        )}
        {stopDialog}
      </li>
    );
  }

  // One short mark at most, the weightiest first.
  const mark: { tone: Tone; words: string } | null = !ok ? { tone: 'danger', words: t('mark.broken') }
    : unsettled ? { tone: 'warn', words: t('mark.unsure') }
      : taken || blocked ? { tone: 'neutral', words: t('mark.here') }
        : checks(e) ? { tone: 'warn', words: t('mark.check') }
          : null;
  const canTick = ok && !unsettled && !blocked && (!taken || isReplacing);
  return (
    <li className={s.row} hidden={!isShown} data-skill={k}>
      <div className={s.head}>
        <Checkbox aria-label={t('tick', { name: nameOf(e) })} isSelected={isTicked} isDisabled={!canTick} onChange={(on) => { if (!on && isReplacing) onReplace(false); else onTick(on); }} />
        <button type="button" className={s.press} aria-expanded={isOpen} onClick={onToggle}>
          {words}
          {mark ? <StatusPill tone={mark.tone}>{mark.words}</StatusPill> : <span className={s.short}>{e.system ? t('mark.builtIn') : ''}</span>}
          <span className={s.go} data-open={isOpen || undefined}><Icon name="chevron-down" size="sm" /></span>
        </button>
      </div>
      {isOpen && isShown && (
        <div className={s.more}>
          {settle}
          {!ok && <p className={s.text}>{tl('imp.broken')}</p>}
          {ok && taken && !unsettled && (
            <div className={s.part}>
              <h3 className={s.title}>{t('same.title', { folder: e.destRelDir })}</h3>
              <p className={s.text}>{t('same.body')}</p>
              <SegmentedControl label={t('same.pick')} value={isReplacing ? 'replace' : 'keep'} onChange={(v) => onReplace(v === 'replace')}
                items={[{ id: 'keep', label: t('same.keep') }, { id: 'replace', label: t('same.replace') }]} />
            </div>
          )}
          {blocked && (
            <div className={s.part}>
              <h3 className={s.title}>{t('other.title')}</h3>
              <p className={s.text}>{t('other.body', { name: nameOf(e), where: tl(`where.${rootOf(e.collision)}`) })}</p>
            </div>
          )}
          {e.commands.length > 0 && (
            <div className={s.part}>
              <h3 className={s.title}>{t('runs.title', { count: e.commands.length })}</h3>
              <p className={s.quiet}>{t('runs.body')}</p>
              <div className={s.code}><CodeBlock label={tl('hub.commandsLabel')} code={e.commands.join('\n')} wrap lang="shell" /></div>
            </div>
          )}
          {ok && (
            <div className={s.part}>
              <h3 className={s.title}>{t('files.title', { count: e.files.length + 1 })}</h3>
              <ul className={s.files} aria-label={tl('imp.filesLabel')}>
                {/* What looks like a secret stands first: a long list never hides it. */}
                {[...e.files.filter((f) => e.sensitive.includes(f)), 'SKILL.md', ...e.files.filter((f) => !e.sensitive.includes(f))].map((f) => (
                  <li key={f} className={s.file}><bdi className={s.path}>{f}</bdi>{e.sensitive.includes(f) && <span className={s.secret}>{t('files.secret')}</span>}</li>
                ))}
              </ul>
              {e.sensitive.length > 0 && <p className={s.text}>{t('files.whole')}</p>}
              <p className={s.quiet}>{t('files.hidden')}{e.destRelDir !== nameOf(e) ? ` ${tl('imp.into', { folder: e.destRelDir })}` : ''}</p>
            </div>
          )}
        </div>
      )}
      {stopDialog}
    </li>
  );
}
