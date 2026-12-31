// Edit a Docker image that Run a program keeps: the same form it was made with, over the same values (../runwin/docker). The
// values of its variables are not read here: a field left empty keeps the stored one, which edit.ts takes along as it sends.
// What is sent, checked again and said is edit.ts's and EditProgram.tsx's, as for a command.
import { Band, Button, Drawer, Outcome, RowNote, useStrings } from '@kit';
import { useEffect, useMemo, type ReactNode } from 'react';
import { DockerForm } from '../runwin/docker/DockerForm';
import { daemonWaits, type DockerForm as Fields } from '../runwin/docker/docker.pure';
import { useDocker, type DockerSave } from '../runwin/docker/useDocker';
import { useDockerOff, useDockerReach } from '../runwin/docker/useDockerWay';
import dockerStrings from '../runwin/docker/strings.en.json';
import { useComputer } from '../data';
import strings from '../strings.en.json';
import type { EditableDocker, Editable, EditExtras } from './edit';
import type { EditApi, EditAsk } from './EditProgram';

const OPEN = [true, () => undefined] as const;
/** The launcher's own parts come with its window; these are the kit's for the same two places. */
const PARTS = {
  RunNote: ({ children }: { children: ReactNode }) => <RowNote>{children}</RowNote>,
  RunTiles: ({ label, items, onPick, isDisabled = false }: { label: string; items: readonly { id: string; name: string }[]; onPick: (id: string) => void; isDisabled?: boolean }) => (
    <div role="group" aria-label={label}>
      {items.map((x) => <Button key={x.id} size="sm" isDisabled={isDisabled} onPress={() => onPick(x.id)}>{x.name}</Button>)}
    </div>
  ),
};

/** Only what differs from what was read. */
function changed(was: EditableDocker, form: Fields, next: DockerSave): EditExtras {
  const wait = next.stopWait ?? 0;
  return {
    ...(next.policy !== was.policy ? { autorestart: next.policy } : {}),
    ...(next.boot !== was.boot ? { boot: next.boot } : {}),
    ...(next.port !== null && next.port !== was.readyPort ? { ready_port: next.port } : {}),
    ...(wait !== (daemonWaits(form.stop) ?? 0) ? { stop_wait_seconds: wait } : {}),
  };
}

export function DockerEdit({ api, ask, read, form }: { api: EditApi; ask: EditAsk; read: Editable & { docker: EditableDocker }; form: Fields }) {
  const t = useStrings(strings);
  const td = useStrings(dockerStrings);
  const { data } = useComputer();
  const computer = data?.name ?? '';
  const was = read.docker;
  const taken = useMemo(() => new Set(api.taken(ask.key)), [api, ask.key]);
  const at = api.attempt(ask.key);
  const working = at?.status === 'working' || (at?.status === 'unknown' && !!at.checking);
  const held = working || at?.status === 'unknown';
  const docker = useDocker({
    target: ask.target, on: true, openState: OPEN, onAdded: () => undefined, taken,
    edit: {
      form: { ...form, name: read.name }, env: was.env, policy: was.policy, boot: was.boot,
      save: (next) => {
        const sameEnv = next.env.every((e) => e.value === null) && was.env.every((n) => next.env.some((e) => e.name === n));
        api.save(ask, read, { name: next.name, command: next.command, extras: changed(was, form, next), ...(sameEnv ? {} : { env: next.env }) });
      },
    },
  });
  const { add, tried, problems, moved, asking, dirty, door } = docker;
  const off = useDockerOff(docker, computer);
  const reach = useDockerReach(docker, computer);
  const busy = working || asking;
  const { waiting, touched } = api;
  useEffect(() => {
    touched(dirty);
  }, [touched, dirty]);
  const v = { name: ask.name || t('unnamed') };
  const outcome =
    waiting ? <Outcome outcome="not_sent" title={t('ed.waits', v)} wrap /* noDetails: nothing was sent; Save waits for another change of the program to settle */ />
    : at?.status === 'refused' ? <Outcome outcome="failed" title={t('ed.refused', v)} error={at.error} wrap />
    : at?.status === 'notSent' && at.now ? undefined
    : at?.status === 'notSent' ? <Outcome outcome="not_sent" title={at.code === 'UNREADABLE' ? t('ed.unread', v) : t('op.refused')} wrap /* noDetails: nothing was sent; the read's rejection is not kept (edit.ts) */ />
    : moved && !off ? <Outcome outcome="not_sent" title={td('moved', { computer })} wrap /* noDetails: the computer's own answer to the read before the send; nothing was sent */ />
    : tried && (problems.length || add.problems.length) ? <Outcome outcome="not_sent" title={td('fix')} wrap /* noDetails: the Hub's own checks of the form; nothing was sent */ />
    : undefined;
  const why = waiting ? t('ed.waits', v) : off;
  return (
    <Drawer
      overlayId="programs-edit"
      resizeKey="programs-edit"
      isOpen
      onOpenChange={(open) => !open && api.cancel()}
      title={t('ed.title', v)}
      dirty={dirty}
      busy={busy}
      {...(busy ? {} : { guardParams: ['sel', 'tab'] })}
      outcome={outcome}
      reason={off ?? reach.line}
      reasonIcon={off ? 'info' : reach.mark}
      topNote={at?.now ? 'changed' : null}
      primary={(
        <Button variant="primary" busy={busy} onPress={docker.send} isDisabled={!dirty || held || waiting || !!off} disabledReason={why}>
          {busy ? t('ed.saving') : t('ed.save')}
        </Button>
      )}
    >
      {at?.status === 'notSent' && at.now ? <Band tone="warn" /* noDetails: nothing was sent; the program differs from what this form was made from */>{td('edit.changed', v)}</Band> : null}
      <DockerForm docker={docker} target={ask.target} leave={api.cancel} parts={PARTS} computerField={null} computer={computer} found={() => null} terminal={() => null} />
      {!door && was.readyPort !== null ? <RowNote>{td('edit.oldPort', { port: was.readyPort })}</RowNote> : null}
      <RowNote>{t(read.appliesNow ? 'ed.now' : 'ed.next', v)}</RowNote>
    </Drawer>
  );
}
