import { askVersions, can, knownVersion, laterVersion, restartGroup, restartsApart, routingNode, useCan, useVersionsAtOnce, type GroupSkip, type GroupStep, type RealmsOf, type Target, type VersionFact } from '@core';
import { Button, CellLines, Checkbox, Dialog, Link, RestartLine, RestartWork, Row, Stack, TextButton, useRestartNotice, useSearchParam, useStood, useStrings } from '@kit';
import restartStrings from '@kit/states/RestartComputer.strings.en.json';
import { UpdateBand } from '@kit/states/UpdateBand';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowRequest } from './DetailView.windows';
import { links } from '../links';
import { selOf } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';

interface Choice {
  computer: Computer;
  fact: VersionFact;
  target: Target;
  server: string;
}

export function useVersionUpdates({ computers, versions, available, serverOf }: {
  computers: readonly Computer[] | undefined;
  versions: ReadonlyMap<string, VersionFact>;
  available: (c: Computer) => boolean;
  serverOf: (c: Computer) => string;
}) {
  const t = useStrings(strings);
  const tr = useStrings(restartStrings);
  const may =useCan('computers.actions.restart');
  const [opened, setOpened] = useState<Choice[] | null>(null);
  if (opened && (!computers || !may)) setOpened(null);
  const ready = (computers ?? []).flatMap((computer) => {
    const fact = versions.get(computer.id);
    if (!fact?.programs?.ready) return [];
    const target = { project: { id: computer.project_id }, container: { id: computer.id, server_name: routingNode(computer) } };
    return [{ computer, target, fact, server: serverOf(computer) }];
  });
  const eligible = ready.filter((r) => r.target.container.server_name && available(r.computer));
  // "Later" puts only the band away, for a day: the tag on the card stands all the time.
  const waiting = ready.filter((r) => !r.fact.later);
  const stood = useStood(!!computers?.length, waiting.map((r) => r.computer.id));
  // Whoever may not restart gets no word at the page's edge (`late`): for them the band says every one.
  const said = waiting.filter((r) => !may || stood(r.computer.id));
  const first = said[0];
  const asks = eligible.filter((r) => said.includes(r));
  const address = useSearchParam('win');
  const review = (rows: Choice[]) => {
    setOpened(rows);
    askVersions(rows.map((r) => r.computer.id));
  };
  useWindowRequest('version-', may && !ready.length, (request) => {
    if (request === 'restart' && may && eligible.length && !opened) review(eligible);
  }, address);
  // Known only after the list stood there: said at the page's edge, where no card moves for it.
  const late = may ? eligible.filter((r) => waiting.includes(r) && !stood(r.computer.id)) : [];
  useRestartNotice(late.map((r) => r.computer), (ids) => review(late.filter((r) => ids.includes(r.computer.id))), opened !== null);
  const close = useCallback(() => setOpened(null), []);
  return {
    /** The tag on a computer's own card or line: it asks about that one. None where it can't be restarted from here now. */
    newVersion: (id: string) => {
      const row = may ? eligible.find((r) => r.computer.id === id) : undefined;
      return row && (() => review([row]));
    },
    /** One band over the list, also for a single computer. In the terminal it is a row of the table's own frame. */
    note: first && (
      <UpdateBand flush why={may ? tr('update.why') : null} actions={
        <Row gap={3} wrap>
          {may && asks.length > 0 && <Button size="sm" onPress={() => review(asks)}>{t('version.ask')}</Button>}
          <TextButton onPress={() => said.forEach((r) => laterVersion(r.fact))}>{t('version.later')}</TextButton>
        </Row>
      } title={said.length === 1 ? (may ? tr('update.one', { name: first.computer.name }) : t('version.one', { name: first.computer.name }))
        : may ? tr('update.many', { count: said.length }) : t('version.many', { count: said.length })} />
    ),
    choices: may ? opened : null,
    eligible,
    close,
    /** Of every computer of the list, also one that restarts already and is not asked about. */
    realmsOf: ((id) => {
      const realms = computers?.find((c) => c.id === id)?.realm_ids;
      return Array.isArray(realms) ? realms : undefined;
    }) satisfies RealmsOf,
  };
}

/** Its turn is still to come, or it is at it. */
const ongoing = (step: GroupStep) => step === 'waiting' || step === 'looking' || step === 'down' || step === 'busy' || step === 'restarting';

interface Progress {
  step: GroupStep;
  reason: GroupSkip | undefined;
}

export function GroupQuestion({ choices, eligible, versions, realmsOf, close }: {
  choices: Choice[];
  eligible: Choice[];
  realmsOf: RealmsOf;
  versions: ReadonlyMap<string, VersionFact>;
  close: () => void;
}) {
  const t = useStrings(strings);
  const [selected, setSelected] = useState(() => new Set(choices.map((r) => r.computer.id)));
  const [steps, setSteps] = useState<Record<string, Progress> | null>(null);
  const current = useRef(eligible);
  const realms = useRef(realmsOf);
  const place = useRef(new AbortController());
  const sent = useRef(false);
  useLayoutEffect(() => { current.current = eligible; realms.current = realmsOf; });
  useLayoutEffect(() => {
    const owner = new AbortController();
    place.current = owner;
    return () => owner.abort();
  }, []);
  const matches = (a: Choice, b: Choice) =>
    a.computer.id === b.computer.id && a.target.container.server_name === b.target.container.server_name &&
    a.target.project.id === b.target.project.id;
  useVersionsAtOnce(choices.map((r) => r.computer.id));
  // Only a newer answer that nothing is waiting any more refuses one, never the age of the last answer.
  const valid = (target: Target) => {
    const choice = choices.find((r) => r.target === target);
    return !place.current.signal.aborted && can('computers.actions.restart') && !!choice &&
      knownVersion(target.container.id)?.programs?.ready !== false && current.current.some((r) => matches(r, choice));
  };
  // A computer that needs no restart any more, or can't be restarted now, leaves the question; the last one closes it.
  const [going, setGoing] = useState<Choice[]>([]);
  const left = choices.filter((r) => eligible.some((e) => matches(e, r)));
  const picked = left.filter((r) => selected.has(r.computer.id));
  const waiting = going.some((r) => ['waiting', 'looking', 'down'].includes(steps?.[r.computer.id]?.step ?? 'waiting'));
  const over = !steps && !left.length;
  useEffect(() => { if (over) close(); }, [over, close]);
  // Claim the server and the realms synchronously, including the time before React disables the other retry buttons.
  const active = useRef(new Set<string>());
  const showStep = (id: string, step: GroupStep, reason?: GroupSkip) => {
    if (place.current.signal.aborted) return;
    if (ongoing(step)) active.current.add(id);
    else active.current.delete(id);
    setSteps((prev) => ({ ...prev, [id]: { step, reason } }));
  };
  const restart = (targets: Target[]) => {
    for (const t of targets) active.current.add(t.container.id);
    void restartGroup(targets, valid, showStep, place.current.signal, (id) => realms.current(id));
  };
  /** One of its server or realm is at it, or its turn is still to come. */
  const blocked = (target: Target, busy: (id: string) => boolean) => going.some((r) => busy(r.computer.id) && restartsApart(r.target, target, realmsOf));
  const dismiss = () => {
    place.current.abort();
    close();
  };
  const confirm = () => {
    if (sent.current || !picked.length) return;
    sent.current = true;
    setGoing(picked);
    setSteps({});
    restart(picked.map((r) => r.target));
  };
  const currentVersion = (id: string) => versions.get(id)?.programs?.ready === false;
  const status = (id: string, step: GroupStep, reason?: GroupSkip) => {
    if (step === 'down' || step === 'notSent') return <RestartLine progress={step} />;
    if (step === 'busy' || step === 'looking' || step === 'waiting') return <RestartLine progress="waiting" />;
    if (step === 'slow') return t(currentVersion(id) ? 'version.silent' : 'version.slow');
    if (step === 'returned' && currentVersion(id)) return t('version.current');
    if (step !== 'skipped') return t(`version.${step}`);
    if (reason === 'busy') return t('version.busy');
    if (!reason || reason === 'unavailable') return t('version.unavailable');
    const before = going.find((r) => r.computer.id === reason.id);
    // The sentences below speak of one server; one that only shares the realm gets the general one.
    if (!before || before.target.container.server_name !== going.find((r) => r.computer.id === id)?.target.container.server_name) return t('version.unavailable');
    const name = before.computer.name;
    if (reason.step === 'refused') return t('version.afterRefusal', { name });
    if (reason.step === 'notSent') return t('version.afterUnsent', { name });
    return t(currentVersion(reason.id) ? 'version.afterSilent' : 'version.afterSlow', { name });
  };
  // One computer: the window names it, and there is nothing to tick.
  const one = choices.length === 1 ? choices[0]?.computer.name : undefined;
  const question = one === undefined ? { title: t('version.title'), body: t('version.body') } : { title: t('version.oneTitle', { name: one }), body: t('version.oneBody', { name: one }) };
  return (
    <Dialog sign="computer" overlayId="computers-version-restart" role="alertdialog" /* role: asks before losing unsaved work */ isOpen onOpenChange={(open) => {
      if (!open) dismiss();
    }} title={steps ? t('version.short') : question.title} body={steps ? (waiting ? t('version.closeWarning') : undefined) : question.body}
      {...(steps ? { cancelLabel: t('version.close') } : {
        primaryIcon: 'reload' as const, primaryLabel: one === undefined ? t('version.go', { count: picked.length }) : t('version.oneGo', { name: one }),
        primaryDisabled: !picked.length, onPrimary: confirm,
      })}>
      <Stack gap={3}>
        {(steps ? going : left).map(({ computer: c, server, target }) => {
          const progress = steps?.[c.id];
          const step = progress?.step ?? 'waiting';
          const node = target.container.server_name;
          const off = blocked(target, (id) => ongoing(steps?.[id]?.step ?? 'waiting'));
          const retry = () => {
            if (node && !blocked(target, (id) => active.current.has(id)) && valid(target)) restart([target]);
          };
          return (
            <Stack key={c.id} gap={1}>
              {steps ? (
                // A word ("Restarting") stands beside the name; a sentence that doesn't fit there goes below it.
                <Row wrap justify="between" align="start" gap={1}>
                  <CellLines named>{c.name}{server}</CellLines>
                  <Stack gap={1} align="start">
                    <span role="status" /* role: announce changes to this computer's step */>{status(c.id, step, progress?.reason)}</span>
                    {step === 'slow' && <Link href={links.item(selOf(c))} onPress={dismiss}>{t('version.look', { name: c.name })}</Link>}
                    {(step === 'skipped' || step === 'notSent') && node && left.some((r) => r.target === target) && (
                      step === 'notSent' ? <RestartLine progress="retry" disabled={off} onPress={retry} />
                        : <TextButton look="sentence" isDisabled={off} onPress={retry}>{t('version.anyway')}</TextButton>
                    )}
                  </Stack>
                </Row>
              ) : one !== undefined ? null : <Checkbox named label={c.name} description={server || undefined} isSelected={selected.has(c.id)} onChange={(on) => {
                const next = new Set(selected);
                if (on) next.add(c.id); else next.delete(c.id);
                setSelected(next);
              }} />}
              {!steps && <RestartWork id={c.id} target={target} name={c.name} />}
            </Stack>
          );
        })}
      </Stack>
    </Dialog>
  );
}
