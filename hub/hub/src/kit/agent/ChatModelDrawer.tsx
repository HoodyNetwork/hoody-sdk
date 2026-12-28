// ChatModelDrawer: the model list of a chat that is not started yet (New chat, the AI panel's new conversation). One list, as a
// Bot's: Hoody Free, the models of the person's own Claude and Google plans and of ChatGPT by their own names (one plain row each
// until it is connected), and "More models", which puts the one picker (ModelPickPanel) in this drawer's body with Back.
//
// Contract:
//   - A press on a row is the choice (onPick). The host closes the drawer when that model can answer; while a plan's cannot, its
//     sign-in stands right under the row (kit PlanSignIn). It starts nothing by itself and leads to no other page: what was typed
//     and the choice stay with the host.
//   - A row that a key or the ChatGPT sign-in connects first is not the choice yet: what connects it stands under it (kit
//     RowSetup), and its first ready model is the choice once it is connected. Closed before that, nothing has changed. The model
//     in use has it under its row too when its provider is not connected any more; there nothing starts without a press.
//   - It reads nothing: the rows come from the host's own catalogue and its read of the plans.
import { plan, providers, type Target } from '@core';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Stack } from '../layouts/Stack';
import { Drawer } from '../overlays/Drawer';
import { ModelPickPanel } from '../pickers/ModelPick';
import { ModelRows, planPick } from '../pickers/ModelRows';
import type { PlanNaming } from '../pickers/usePlanNaming';
import { usePlanSeen } from '../pickers/usePlanSeen';
import type { PlanStep } from '../pickers/usePlanStep';
import { formRows, type FormRow, type RowConnect } from '../pickers/planRows';
import { PlanSignIn, type PlanScreen } from '../pickers/PlanSignIn';
import { RowSetup } from '../pickers/RowSetup';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { useStrings } from '../strings';
import type { ThinkLevelLineProps } from './ThinkLevel';
import strings from './ChatModelDrawer.strings.en.json';

/** What stands between a picked plan's model and its answer, by the computer's own report. `ready`: nothing. `off`: signed in (or
 *  the sign-in could not be told) and not switched on for this realm, which the Hub sees to when the person sends. `signedOut`:
 *  the person must sign in (its program missing counts: the sign-in brings it). `tooOld`: the computer's agent cannot run it.
 *  `unknown`: not read, still loading, or it could not be told; that never stops anybody. */
export type PlanStands = 'ready' | 'off' | 'signedOut' | 'tooOld' | 'unknown';
export function planStands(cc: plan.ClaudeCode | null): PlanStands {
  const answers = cc ? plan.planAnswers(cc) : null;
  if (!cc || answers === null) return 'unknown';
  if (answers) return 'ready';
  if (cc.state === 'unavailable' || cc.state === 'agent_update') return 'tooOld';
  return cc.state === 'signed_in' || cc.state === 'sign_in_unknown' ? 'off' : 'signedOut';
}

/** The rows: a Bot's own list (formRows), with Claude, Gemini and ChatGPT whatever they still need. */
export function chatRows(o: { catalogue: ModelCatalogue; value: string; word: string; picking?: boolean }): FormRow[] {
  return formRows(o.catalogue.evidence, { chosen: o.value, word: o.word, free: providers.FREE_NAME, saved: o.picking !== true });
}

export interface ChatModelDrawerProps {
  /** Remembered width key (Drawer.resizeKey: unique in the Hub). */
  resizeKey: string;
  overlayId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  /** Accessible name of the list. */
  label: string;
  /** Where the chat runs: the computer, its address, and the chat's one realm. */
  computer: { id: string; name: string; project: string; server: string | undefined };
  target: Target | null;
  realm: string;
  catalogue: ModelCatalogue;
  claude: plan.ClaudeCode | null;
  agy: plan.Antigravity | null;
  /** The model in use: an ordinary spec, or a plan's (`claude-code/<id>`, `antigravity`). */
  value: string;
  /** `value` is a plan alone that was pressed here ("Claude"): once it is signed in the person picks one of its models. */
  picking?: boolean;
  /** With `picking`: whether its models are named (usePlanNaming). */
  status?: PlanNaming | null;
  /** With `picking`: the model chosen before, by its name, where this computer does not list it. */
  missingName?: string | null;
  stands: PlanStands;
  /** The sign-in of that model's plan is on, or stopped with a reason. */
  signing: boolean;
  /** What it waits for from the code sent until the models stand there (usePlanStep). */
  step?: PlanStep | null;
  onPick: (spec: string) => void;
  /** The plan answers now: the host reads the computer again. */
  onReady: () => void;
  /** Draws the sign-in's terminal (its details). */
  screen?: PlanScreen;
  /** How hard the model in use thinks: a line in its row once it can answer. */
  think?: ThinkLevelLineProps | null | undefined;
  /** Under the list: a read that failed, with its retry. */
  note?: ReactNode;
}

export function ChatModelDrawer(p: ChatModelDrawerProps) {
  const t = useStrings(strings);
  const [more, setMore] = useState(false);
  /** The row pressed here that is being connected; `locked`: its key is being saved, so the row stays. */
  const [link, setLink] = useState<{ spec: string; connect: RowConnect } | null>(null);
  const [locked, setLocked] = useState(false);
  // Opened again, or for another computer, the drawer starts on its list.
  /** Connected just now, while the models are read: the row needs nothing any more, and what says so stays until it is ready. */
  const [settling, setSettling] = useState<{ spec: string; connect: RowConnect } | null>(null);
  useEffect(() => { if (!p.isOpen) setMore(false); setLink(null); setSettling(null); setLocked(false); }, [p.isOpen, p.computer.id]);
  const rules = useMemo(() => providers.rulesFor('default', { plans: true }), []);
  const { computer, catalogue: mc, stands } = p;
  const member = plan.planModelOf(p.value)?.member ?? null;
  const value = link?.spec ?? p.value;
  // A plan that was signed in to here a moment ago never reads "Sign in" beside another model either (usePlanSeen).
  const seen = usePlanSeen(mc.evidence, p.isOpen ? p.target : null, p.realm);
  const rows = chatRows({ catalogue: { ...mc, evidence: seen.ev }, value, word: t('any'), picking: p.picking === true || link !== null });
  const press = (spec: string) => {
    const connect = rows.find((r) => r.spec === spec)?.connect;
    setSettling(null);
    setLink(connect && p.target ? { spec, connect } : null);
    if (!connect) p.onPick(spec);
  };
  const named = member === null ? '' : plan.planModelName(plan.planSpec(member, ''));
  const step = link === null && member !== null ? p.step ?? null : null;
  const pick = link !== null || p.picking !== true || member === null || step !== null ? undefined
    : p.missingName && p.status === 'named' ? { name: named, say: 'gone' as const, missing: p.missingName }
      : planPick(named, p.status ?? null);
  const loading = !mc.evidence || mc.evidence.catalogue.state === 'loading';
  const cc = member === 'antigravity' ? p.agy : p.claude;
  const needs = member !== null && (p.signing || step !== null || stands === 'off' || stands === 'signedOut' || stands === 'tooOld');
  // The model in use whose provider is not connected here any more: a chosen row takes no press, so its sign-in stands there with
  // its own button.
  const held = link === null ? rows.find((r) => r.spec === p.value)?.connect : undefined;
  const setup = link ?? settling ?? (held ? { spec: p.value, connect: held } : null);
  const under = setup !== null && p.target ? (
    <RowSetup
      key={`${computer.id}|${setup.connect.provider}`}
      connect={setup.connect}
      spec={setup.spec}
      catalogue={mc}
      target={p.target}
      computer={computer.name}
      started={link !== null}
      onConnected={() => setSettling(setup)}
      onReady={(spec) => {
        setLink(null);
        setSettling(null);
        // Another model than the one to connect is no pick: the person chooses from the models that work.
        if (setup.connect.any || spec === setup.spec) p.onPick(spec);
      }}
      onLock={setLocked}
    />
  ) : needs ? (
    <PlanSignIn
      member={member}
      target={p.target}
      realm={p.realm}
      computer={computer.name}
      screen={p.screen}
      tooOld={stands === 'tooOld'}
      step={step}
      onReady={p.onReady}
      {...(cc?.state === 'signed_in' ? { signedIn: 'off' as const } : {})}
    />
  ) : undefined;
  return (
    <Drawer
      resizeKey={p.resizeKey}
      overlayId={p.overlayId}
      isOpen={p.isOpen}
      onOpenChange={p.onOpenChange}
      title={more ? t('all') : p.title}
      subtitle={more ? undefined : p.subtitle}
      size="md"
      {...(more ? { onBack: () => setMore(false), backLabel: t('back') } : {})}
    >
      {p.isOpen && (more ? (
        <ModelPickPanel
          id={`${p.resizeKey}-pick`}
          label={p.label}
          catalogue={mc}
          computer={{ id: computer.id, name: computer.name, row: { id: computer.id, project_id: computer.project, ...(computer.server ? { server_name: computer.server } : {}) } }}
          value={{ spec: p.value, thinking: '' }}
          draft={{ spec: p.value, thinking: '' }}
          onDraft={() => undefined}
          mode="live"
          onCommit={(_d, c) => {
            if (c?.kind === 'model') p.onPick(c.spec);
            // Where the host keeps the drawer open, the list has what comes next.
            setMore(false);
            return { kind: 'done' };
          }}
          rules={rules}
          purpose="default"
          defaultSpec={providers.FREE}
          offer={{ endpoint: true }}
          planSignIn={{ realm: p.realm, screen: p.screen }}
          onBackKey={() => setMore(false)}
        />
      ) : (
        <Stack gap={3}>
          <ModelRows label={p.label} rows={rows} loading={loading} value={value} onPick={press} status={pick} step={step?.member} under={under} think={setup === null && !needs && pick === undefined ? p.think : null} setupOf={p.target ? setup?.connect.provider : undefined} onMore={() => { setLink(null); setSettling(null); setMore(true); }} onLook={mc.retry} looking={mc.reading} pressFor={`${computer.project}|${computer.id}|${p.realm}`} isDisabled={locked} />
          {p.note}
        </Stack>
      ))}
    </Drawer>
  );
}
