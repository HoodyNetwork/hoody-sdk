// "Run a program", Docker image: what the window is handed for it: the form, the button with its line, and what the last press
// said. The window itself is the launcher's (../../../apps/launch/run).
import { useCurrentComputer } from '@core';
import { Outcome, useStrings, type IconName } from '@kit';
import type { RunImageWay } from '../../../apps/links';
import { useLinkWho } from '../../../computers/links';
import { useComputer } from '../../data';
import { NoteLine } from '../../sandbox/AddFields';
import { DockerForm } from './DockerForm';
import { isRunLine } from './docker.pure';
import { useDocker, type Docker, type UseDockerInput } from './useDocker';
import strings from './strings.en.json';

/** Why nothing can start from what the form says now; undefined: it can. */
export function useDockerOff(docker: Docker, computer: string): string | undefined {
  const t = useStrings(strings);
  const { read, off } = docker;
  const image = docker.d.image.trim();
  return off ? t(`noDocker.${off}`, { computer })
    : !image ? t('none')
    : isRunLine(image) ? t('paste.go')
    : read.state === 'reading' ? t('read.reading', { image })
    : read.state === 'missing' ? t('read.missing', { image }) : undefined;
}

/** Who can reach what it starts, in one line, and its sign: a closed lock only where nothing outside the computer reaches it. */
export function useDockerReach(docker: Docker, computer: string): { line: string; mark: IconName } {
  const t = useStrings(strings);
  const { who, exposed } = docker;
  const [port] = exposed;
  const open = useLinkWho(useCurrentComputer()?.container.id, null, who === 'open');
  if (who === 'open' && !port) return { line: open, mark: 'globe' };
  if (port) return { line: t('foot.risky', { port: port.host.trim() }), mark: 'warn' };
  return { line: t(`foot.who.${who}`, { computer }), mark: who === 'here' || who === 'none' ? 'lock' : who === 'own' || who === 'udp' ? 'info' : 'globe' };
}

export function useDockerWay(input: UseDockerInput): { way: RunImageWay; docker: Docker } {
  const t = useStrings(strings);
  const docker = useDocker(input);
  const { add, whole, how, problems, tried, moved, asking } = docker;
  const { data } = useComputer();
  const computer = data?.name ?? '';
  const image = docker.d.image.trim();
  const saved = how === 'keep' && !add.typed.boot;
  const off = useDockerOff(docker, computer);
  const reach = useDockerReach(docker, computer);
  const busy = add.busy || asking;
  const name = whole.name;
  const label = busy ? t('foot.starting') : !image || isRunLine(image) ? t('foot.bare') : t(saved ? 'foot.save' : how === 'once' ? 'foot.once' : 'foot.run', { name });
  const said = add.shown
    ? <NoteLine t={add.t} out={add.shown} mode={add.form.mode} name={add.form.name.trim()} />
    : moved && !off
      ? <Outcome outcome="not_sent" title={t('moved', { computer })} wrap /* noDetails: the computer's own answer to the read before the send; nothing was sent */ />
      : tried && (problems.length > 0 || add.problems.length > 0) && image
        ? <Outcome outcome="not_sent" title={t('fix')} wrap /* noDetails: the Hub's own field checks; nothing was sent */ />
        : undefined;
  return {
    docker,
    way: {
      terminal: how === 'terminal',
      draw: (o) => <DockerForm docker={docker} target={input.target} leave={() => input.openState[1](false)} {...o} />,
      foot: {
        label, icon: saved ? 'plus' : 'play', ready: !off, busy, dirty: docker.dirty,
        line: off ?? (saved ? t('foot.saved') : reach.line), mark: off || saved ? 'info' : reach.mark, missing: !image && !docker.off,
      },
      go: docker.send,
      ...(said ? { outcome: said } : {}),
    },
  };
}
