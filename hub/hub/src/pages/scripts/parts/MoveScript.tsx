// Rename or move one script: its place in its folder in one field, and the address it answers from then on before anything is
// sent. The file moves with its secret values, documents and saved tests (logic.ts MOVES_WHOLE); nothing is overwritten.
import { Dialog, RowNote, Stack, TextField, showToast, useStrings } from '@kit';
import { useState } from 'react';
import { useMove } from '../data';
import { aliasesFor, inFolder, movePlan, placeOf } from '../logic';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import { InlineOutcome } from './Bits';
import { forScript, ofPath, readBackOf, useChange } from './ops';

/** The files of the answer that did not come along, by name: they still stand at the old place. */
export function leftBehind(data: unknown): string[] {
  const rows = (data as { companions?: unknown } | null | undefined)?.companions;
  return (Array.isArray(rows) ? rows : []).flatMap((c: { path?: unknown; outcome?: unknown } | null) =>
    (c?.outcome === 'stayed' && typeof c.path === 'string' ? [inFolder(c.path) ?? c.path] : []));
}

export interface MoveScriptProps {
  item: ScriptItem;
  comp: CompScripts;
  /** Code typed and not saved: it belongs to the file at its old place, so it is saved or discarded first. */
  unsaved: boolean;
  onClose: () => void;
  /** The move to `to` (its path from the scripts root) is sent now; null: it was refused, nothing moved. */
  onSend?: (to: string | null) => void;
  /** The script is at `to` now. */
  onMoved: (to: string) => void;
}

export function MoveScript({ item, comp, unsaved, onClose, onSend, onMoved }: MoveScriptProps) {
  const t = useStrings(strings);
  const move = useMove();
  const moveH = forScript(move, ofPath(item.path, comp.id));
  const change = useChange(`${comp.id}\u0000${item.path}`, moveH);
  const old = placeOf(item.path);
  const [typed, setTyped] = useState(old);
  const [taken, setTaken] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const plan = movePlan(item.path, typed, comp.rows);
  const ready = 'to' in plan;
  const problem = ready ? (taken === plan.to ? t('flow.where.taken', { route: plan.route }) : undefined)
    : plan.problem === 'chars' ? t('new.addressBad')
    : plan.problem === 'reserved' ? t('new.addressReserved')
    : plan.problem === 'taken' ? t('flow.where.takenBy', { route: plan.route, name: plan.by })
    : undefined;
  // Links are read apart from the list: not read is not "none", so the sentence stands then too.
  const linked = comp.aliases === null || comp.aliasesRead === false || aliasesFor(comp.aliases, item.path).length > 0;

  const send = async () => {
    if (!ready || problem || unsaved || change.locked) return;
    const { to } = plan;
    let status: number | undefined;
    onSend?.(to);
    const r = await change.run(async () => {
      const got = await move.mutateAsync({ compId: comp.id, path: item.path, to });
      status = got.status;
      return got;
    });
    if (r?.outcome === 'done') {
      const left = leftBehind(r.data);
      // The page shows the script at its new place. What stayed behind is shown nowhere.
      if (left.length) showToast({ title: t('move.left', { files: left.join(', ') }), tone: 'info' });
      onMoved(to);
    } else if (r?.outcome === 'failed' || r?.outcome === 'not_sent') {
      onSend?.(null);
      if (status === 409) { setTaken(to); change.settle(); }
    }
  };
  /** Check again reads the list: the script stands at its new place, or nothing is said. */
  const check = async () => {
    const to = moveH.held().map((h) => (h.identity as { to?: unknown }).to).find((x): x is string => typeof x === 'string');
    let moved = false;
    setChecking(true);
    try { await readBackOf(() => { moved = true; change.settle(); }, moveH); } finally { setChecking(false); }
    if (moved && to) onMoved(to);
  };

  return (
    <Dialog
      sign="scripts" overlayId="scripts-move" centered size="sm" primaryIcon="pen"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('move.title', { name: item.name })}
      primaryLabel={t('move.action')}
      onPrimary={() => void send()}
      primaryDisabled={!ready || !!problem || unsaved || change.locked}
      {...(unsaved ? { primaryDisabledReason: t('move.unsaved') } : {})}
      busy={change.busy}
      guardParams={['sel', 'tab', 'exec', 'win']}
      // While the move is out the page is held: its answer would throw away code typed at the old place since.
      dirty={change.busy || (!change.locked && typed !== old)}
    >
      <Stack gap={3}>
        <div data-dialog-first="">
          <TextField
            label={t('move.field')} value={typed} mono autoComplete="off" isDisabled={change.locked}
            onChange={(v) => { setTyped(v); setTaken(null); }}
            description={t('move.fieldHelp')}
            errorMessage={problem}
          />
        </div>
        <RowNote>{t('move.address', { route: ready && !problem ? plan.route : '—' })}</RowNote>
        {ready && !problem && plan.route !== item.pattern && item.served ? <RowNote>{t(linked ? 'move.breaksLinks' : 'move.breaks', { route: item.pattern })}</RowNote> : null}
        {change.out && change.out.kind !== 'busy'
          ? <InlineOutcome out={change.out} what="settings" onCheck={() => void check()} checking={checking} onDismiss={change.settle} onForce={change.force} />
          : null}
      </Stack>
    </Dialog>
  );
}
