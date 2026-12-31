import { plan, useNewVersion, type Target } from '@core';
import { RestartLine, RowNote, Stack, StartModel, TextButton, useRestartComputer, useRestartGoesOn, useStartModel, useStrings, type RestartComputerProps } from '@kit';
import restartStrings from '@kit/states/RestartComputer.strings.en.json';
import { capOn, WRITER_AGENT } from '../writer';
import strings from '../strings.en.json';
import { modelFailure } from './useAsk';

const CLAUDE = 'script_writer_claude';

export function useWriterModel(target: Target | null, realm: string | null | undefined, name: string, busy: boolean) {
  const t = useStrings(strings);
  const id = target?.container.id;
  // A restart stops what runs there: it is offered only when a newer version really waits on that computer.
  const newer = useNewVersion(id, !!id).fact?.programs?.ready === true;
  const going = useRestartGoesOn(id);
  const model = useStartModel({
    computer: { name, project: target?.project.id ?? '', id: target?.container.id ?? '', server: target?.container.server_name },
    realm: realm ?? '',
  }, {
    place: 'scripts', busy,
    block: (spec, version) => {
      const why = plan.startBlock(WRITER_AGENT, spec, capOn(version, CLAUDE));
      if (why === 'google') return t('ai.err.google');
      // Before the computer has said what it can do, nothing is claimed about Claude: a Send waits for that answer.
      if (why !== 'claude' || !version) return null;
      return newer || going ? { waiting: t('ai.afterRestart', { name }) } : t('ai.err.claude');
    },
  });
  return { ...model, newer: newer || going };
}

export type WriterChoice = ReturnType<typeof useWriterModel>;

/** Under the list: what the restart interrupts, and the restart as a button. */
function RestartOffer(p: Omit<RestartComputerProps, 'look'>) {
  const restart = useStrings(restartStrings);
  const says = useRestartComputer({ ...p, look: 'sm' });
  return (
    <Stack gap={2} align="start">
      <RowNote><span role="status" /* reason: one line under the list, what a restart interrupts; the button beside it does the rest */>{says.line ?? restart('ask.body', { name: p.computer?.name ?? '' })}</span></RowNote>
      {says.action}
    </Stack>
  );
}

/** `inBox`: its field stands in the box with the words (StepWhat); here is only what there is to say of it. */
export function WriterModel({ model, code, inBox = false }: { model?: WriterChoice; code?: string; inBox?: boolean }) {
  const t = useStrings(strings);
  if (!model) return null;
  const { list } = model.controls;
  const old = model.newer && !capOn(model.version, CLAUDE) && (!!model.version || code === 'writer_claude');
  const selected = plan.planModelOf(model.pick.model)?.member === 'claude';
  const at = list.target && old ? { target: list.target, computer: list.computer, needs: CLAUDE, onReady: list.onReady } : null;
  return (
    <>
      <StartModel labelled inBox={inBox} state={{ ...model.controls, list: { ...list, ...(at ? { after: (value: string) => plan.planModelOf(value)?.member === 'claude' && <RestartOffer {...at} /> } : {}) } }} />
      {!list.isOpen && (selected || code === 'writer_claude') && at && <RestartLine {...at} />}
      {modelFailure(code) && <TextButton onPress={model.show}>{t('ai.chooseModel')}</TextButton>}
    </>
  );
}
