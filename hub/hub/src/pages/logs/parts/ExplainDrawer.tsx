// Explain: the drawer that shows exactly what the AI helper will read, the model and its cost, and
// the answer. One Ask sends one request; an outcome of "no answer came back" stays until the
// person asks again (never resent for them).
//
// The model choice is the kit ModelChooser over this drawer's own useModelCatalogue read
// of the computer: purpose explain (an output cap, no ensembles, no Claude Code), the flow's rules (its rows as
// fallback specs), the price line as facts, no endpoint and no trip to the AI page; setup happens inline. The
// evidence goes to the flow on every change; Ask carries the snapshot this render shows and is judged on exactly that,
// so the final action never judges an older snapshot than the one the chooser shows (Use it anyway syncs it first too).
import { Button, Disclosure, Drawer, ModelChooser, OutcomeBanner, Prose, RestartLine, SettingGroup, SettingRow, Spinner, TextButton, PanelSummary, PanelNote, Stack, ThinkLevelRow, levelRefused, useClaudePlan, useFocusInto, useModelCatalogue, useStrings, type CatalogueReads, type ModelChooserProps, type PlanRead } from '@kit';
import type { ComputerRow, Ctx, Target } from '@core';
import { modelOptions } from '../pickers';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { ExplainFlow, ExplainOut } from '../explain-flow';
import s from './Logs.module.css';
import strings from '../strings.en.json';
import type { T } from './words';

const OUT_KEY: Record<string, string> = {
  busy: 'explain.out.busy', declined: 'explain.out.declined', empty: 'explain.out.empty', lost: 'explain.out.lost', notSent: 'explain.out.notSent',
  old: 'explain.out.old', refused: 'explain.out.refused',
};

const READY_KEY: Record<string, string> = { unknown: 'explain.model.unknown', needs_key: 'explain.model.needsKey', gone: 'explain.model.gone' };
const OFFER = { endpoint: false, claude: false } as const;
/** The refusals at Ask that open the chooser: focus moves into it, to the way out. */
const OPENS_PICKER = new Set(['ineligible', 'gone', 'needs_setup', 'scope']);

export interface ExplainDrawerProps {
  /** Kept for callers; the drawer reads the Logs strings itself (its own chunk, mounted only while a flow is open). */
  t?: T;
  flow: ExplainFlow | null;
  onClose: () => void;
  /** The computer Explain reads from (the chooser's reads and setup go there); null = none. */
  target?: Target | null;
  computer?: { id: string; name: string; row: ComputerRow } | null;
  /** The realm Explain reads that computer in (explain.ts realmOf); null = it cannot be told, so no Claude Code read is made. */
  realm?: string | null;
  /** Test and fixture seams: the catalogue reads, the Claude Code read, the setup step's provider calls, navigation. */
  seams?: { reads?: (target: Target, ctx: Ctx) => CatalogueReads; plan?: PlanRead; api?: ModelChooserProps['api']; go?: ModelChooserProps['go'] };
}

export function ExplainDrawer({ flow, onClose, target = null, computer = null, realm = null, seams }: ExplainDrawerProps) {
  const t = useStrings(strings);
  const v = useSyncExternalStore((fn) => (flow ? flow.subscribe(fn) : () => {}), () => (flow ? flow.get() : null), () => null);
  const open = !!flow && !!v && !v.closed;
  const wanted = useMemo(() => [v?.pick, v?.defaultSpec].filter((x): x is string => !!x), [v?.pick, v?.defaultSpec]);
  // One read per open drawer: no computer read while it is closed.
  const cat = useModelCatalogue(open ? target : null, { wanted, ...(seams?.reads ? { reads: seams.reads } : {}) });
  // Anthropic's setup in the chooser names the Claude plan where this computer's agent lists Claude Code (words only: Explain
  // never leaves its drawer, and its own models are paid with a key).
  const claudePlan = useClaudePlan(open ? target : null, realm, seams?.plan ? { read: seams.plan } : {});
  useEffect(() => {
    if (flow) flow.setEvidence(cat.evidence, cat.scope);
  }, [flow, cat.evidence, cat.scope]);
  const pickerRef = useRef<HTMLDivElement>(null);
  const refusal = v?.out?.kind === 'judge' && v.picker && OPENS_PICKER.has(v.out.why) ? v.out : null;
  // Change opens the chooser under the model line: the focus goes into it (ChooserFocus), so it is brought into view
  // and the next key lands there (on a short screen it opens below the fold, and nothing showed that it had opened).
  const changed = useRef(false);
  if (!flow || !v) return null;
  const modelName = v.label || modelOptions(v.rows, (n) => t('explain.model.unnamed', { n })).find((o) => o.value === v.pick)?.label || t('explain.model.noName');
  const where = computer?.name || v.name || t('explain.judge.thisComputer');
  const facts = (spec: string): string | null => {
    const c = flow.costOf(spec);
    return t(('explain.' + c[0]) as never, c[1]);
  };
  const out = v.out;
  const footer = (
    <>
      <Button variant="secondary" chip={false} onPress={onClose}>{t('explain.close')}</Button>
      <Button icon="sparkle" variant="primary" busy={v.busy} isDisabled={!v.pick || v.loading || v.busy} disabledReason={v.loading ? t('explain.model.loading') : t('explain.model.none')} onPress={() => flow.ask({ ev: cat.evidence, scope: cat.scope })}>{v.asked ? t('explain.again') : t('explain.ask')}</Button>
    </>
  );
  const cost = v.cost ? t(('explain.' + v.cost[0]) as never, v.cost[1]) : '';
  const answer = out?.kind === 'answer' ? out : null;
  const consent = (): void => { flow.setEvidence(cat.evidence, cat.scope); flow.consent(); };
  // What the AI helper reads, exactly, and the instructions sent with it.
  const payload = (
    <>
      <Stack gap={2}>
        <label className={s.sectionTitle} htmlFor="logs-explain-text">{t('explain.exactly')}</label>
        <textarea id="logs-explain-text" className={s.exact} readOnly spellCheck={false} rows={10} value={v.text} />
        <PanelNote icon="lock">{t('explain.scrubbed')}{v.fewer ? ' ' + t(v.fewer.output ? 'explain.fewer.output' : 'explain.fewer.entries', { n: String(v.fewer.shown), total: String(v.fewer.total) }) : ''}</PanelNote>
      </Stack>
      <Disclosure title={t('explain.instructions')}>
        <textarea className={s.exact} readOnly spellCheck={false} rows={4} value={v.system} aria-label={t('explain.instructions')} />
      </Disclosure>
    </>
  );
  return (
    <Drawer height="full" resizeKey="logs-explain-drawer" isOpen={!v.closed} onOpenChange={(o) => { if (!o) onClose(); }} title={t('explain.title')} subtitle={v.name ? t('explain.on', { name: v.name }) : undefined} size="md" footer={footer} /* an outcome of a sent request stands first: the body goes back up to it */ topNote={out && out.kind !== 'judge' ? out.kind : null}>
      <div className={s.drawer}>
        {/* Once an answer is in, it is the verdict at the top, and what was read folds away
            under it; before that, what will be read stays open: it is the consent view. */}
        {/* One polite region, mounted from the start, so the answer and its cut note are announced when they arrive. */}
        {/* The same place holds every other outcome of a request that was sent (still asking, no answer came back, the
            model was busy): where the answer would be, first in the drawer, never under what was read and the model. */}
        <div aria-live="polite" data-explain-answer="">
          {answer && <AnswerVerdict t={t} out={answer} />}
          {out && out.kind !== 'judge' && <Result t={t} out={out} model={modelName} where={where} onConsent={consent} />}
        </div>
        <SettingGroup>
          <SettingRow
            label={t('explain.model')}
            actions={<TextButton onPress={() => { changed.current = true; flow.togglePicker(); }} aria-expanded={v.picker}>{t('explain.model.change')}</TextButton>}
          >
            <span data-explain-model="">
              {v.loading ? t('explain.model.loading') : v.pick ? <b>{modelName}</b> : t('explain.model.none')}
              {v.pick && cost ? <><span className={s.muted} aria-hidden="true">{' · '}</span><span className={s.muted}>{cost}</span></> : null}
              {v.pick && v.ready && v.ready !== 'ready' ? <><span className={s.muted} aria-hidden="true">{' · '}</span><span className={s.muted}>{t((READY_KEY[v.ready] || 'explain.model.unknown') as never)}</span></> : null}
            </span>
          </SettingRow>
          <ThinkLevelRow levels={v.levels} value={v.level} onPick={(to) => { const level = v.levels.find((l) => l === to); if (level || to === '') flow.setLevel(level ?? ''); }} isDisabled={v.busy} />
        </SettingGroup>
        <div>
          <ChooserFocus box={pickerRef} refusal={refusal} open={v.picker} changed={changed} />
          {v.picker && (
            <div ref={pickerRef}>
            <ModelChooser
              id="logs-explain-mc"
              label={t('explain.pick.label')}
              catalogue={target ? cat : null}
              computer={computer}
              value={v.pick ?? ''}
              choice={v.choice}
              onChoose={(c) => flow.choose(c)}
              rules={v.rules}
              purpose="explain"
              {...(v.defaultSpec ? { defaultSpec: v.defaultSpec } : {})}
              fallback={v.rows}
              facts={facts}
              offer={OFFER}
              leave={null}
              hasClaudePlan={claudePlan}
              isDisabled={v.busy}
              {...(seams?.api ? { api: seams.api } : {})}
              {...(seams?.go ? { go: seams.go } : {})}
            />
            </div>
          )}
          {v.note && <OutcomeBanner kind="stale" title={t(v.note === 'unlisted' ? 'explain.unlisted' : 'explain.model.failed')} body={null} />}
        </div>
        {/* What the Hub decided at Ask without sending (pick a model, set one up) stays by the model it is about. */}
        {out?.kind === 'judge' && <Result t={t} out={out} model={modelName} where={where} onConsent={consent} />}
        {answer ? (
          <Disclosure title={t('explain.read')}>
            {payload}
          </Disclosure>
        ) : (
          payload
        )}
        {v.asked && <PanelNote icon="info">{t('explain.againNote')}</PanelNote>}
      </div>
    </Drawer>
  );
}

/** Moves the focus into the model chooser: when a refusal at Ask opened it (to the way out), and when Change did.
 *  It draws nothing; it sits inside the drawer, whose focus the move belongs to. */
function ChooserFocus({ box, refusal, open, changed }: { box: RefObject<HTMLDivElement | null>; refusal: unknown; open: boolean; changed: { current: boolean } }) {
  const focusInto = useFocusInto();
  useEffect(() => {
    if (refusal) focusInto(box.current);
  }, [refusal, focusInto, box]);
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    if (open) focusInto(box.current);
  }, [open, focusInto, box, changed]);
  return null;
}

/** Why Ask sent nothing (the judgement at Ask), in the drawer's words. */
function judged(t: T, why: Extract<ExplainOut, { kind: 'judge' }>['why'], model: string, where: string): string {
  if (why === 'ineligible') return t('explain.choose');
  if (why === 'needs_consent') return t('explain.judge.consent', { model, computer: where });
  if (why === 'needs_setup') return t('explain.judge.setup', { model });
  if (why === 'gone') return t('explain.judge.gone', { model, computer: where });
  return t(why === 'scope' ? 'explain.judge.scope' : 'explain.judge.unread');
}

function Result({ t, out, model, where, onConsent }: { t: T; out: ExplainOut | null; model: string; where: string; onConsent: () => void }) {
  if (!out) return null;
  if (out.kind === 'judge') {
    return (
      <div>
        <OutcomeBanner kind="not_sent" body={judged(t, out.why, model, where)} /* noDetails: the Hub judged the pick and sent nothing, so no request failed */ />
        {out.why === 'needs_consent' && <Button variant="secondary" onPress={onConsent}>{t('explain.judge.useAnyway')}</Button>}
      </div>
    );
  }
  if (out.kind === 'asking') return <Spinner label={t('explain.asking')} />;
  // The answer is the drawer's verdict, drawn at the top (AnswerVerdict).
  if (out.kind === 'answer') return null;
  if (out.kind === 'choose') return <OutcomeBanner kind="failed" body={out.level ? levelRefused(out.level) : t('explain.choose')} />;
  const text = t((OUT_KEY[out.kind] || 'explain.out.lost') as never);
  return <OutcomeBanner kind={out.kind === 'lost' ? 'pending' : out.kind === 'notSent' ? 'not_sent' : 'failed'} title={out.kind === 'lost' ? text : undefined} body={out.kind === 'lost' ? null : out.kind === 'old' ? <OldHelper>{text}</OldHelper> : text} />;
}

/** The AI helper of this computer is too old: its restart stands behind the words. Nothing is asked by itself after it (an answer may
 *  cost money): Ask again is the person's. */
function OldHelper({ children }: { children: string }) {
  const [saidAt] = useState(() => Date.now());
  return <RestartLine saidAt={saidAt}>{children}</RestartLine>;
}

/** The answer at the top of the drawer: the verdict plate, then the answer and a cut note. It names no model: the
 *  pick can change after the answer is in (a deferred list refresh), and the answer is not re-labelled by it. */
function AnswerVerdict({ t, out }: { t: T; out: Extract<ExplainOut, { kind: 'answer' }> }) {
  return (
    <div className={s.answer}>
      <PanelSummary icon="sparkle" label={t('explain.answer.label')} value={t('explain.answer.done')} />
      {/* The model's text is Markdown, drawn by the kit renderer the Agent's replies use (bold, lists, code, web links only;
          never markup). It arrives whole, so nothing is drawn half-written. */}
      <Prose text={out.text} />
      {out.cut && <p className={s.one}>{t('explain.cut')}</p>}
    </div>
  );
}
