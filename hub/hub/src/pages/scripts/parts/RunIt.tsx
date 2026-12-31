// "Run it from a terminal" on a script's Overview: the hoody CLI command and a curl line for this
// script (parts/runit.ts holds the facts), and "Test it in a terminal", which opens a new, empty temporary terminal on the
// computer. Nothing is typed in: the Hub can't prove a line reaches this script alone, so the
// person copies a line (the block's own Copy), fills it in where it says so and presses Enter.
import { AnatomySection, Band, CodeBlock, currentPlatformHosts, useStrings, type CodeLine, openOutside } from '@kit';
import { scriptTerminal } from '../links';
import { useScriptsTarget } from '../data';
import type { CompScripts, ScriptItem } from '../types';
import { runLines, type RunNote } from './runit';
import strings from './RunIt.strings.en.json';

const NOTE: Record<RunNote, string> = {
  folder: 'run.note.folder', typed: 'run.note.typed', typedKeyed: 'run.note.typedKeyed', unknownKeyed: 'run.note.unknownKeyed', noName: 'run.note.noName', clash: 'run.note.clash', unroutable: 'run.note.unroutable', unserved: 'run.note.unserved',
};

export { terminalUrl } from '../links';

/** `quiet`: the page's one main action is elsewhere (the bench's Send), so this one is a plain button. */
export function RunIt({ item, comp, quiet = false }: { item: ScriptItem; comp: CompScripts; quiet?: boolean }) {
  const t = useStrings(strings);
  const target = useScriptsTarget();
  const r = runLines(item, comp, currentPlatformHosts());
  const lines: CodeLine[] = [
    ...(r.cli ? [{ code: r.cli.code, copy: r.cli.copy }] : []),
    ...(r.curl ? [{ code: r.curl.code, copy: r.curl.copy }] : []),
  ];
  // The terminal of the computer this page reads (never another one), only while it runs.
  const url = scriptTerminal(target, comp.id);
  // No line to show (a file name no address can carry): only the reason, with no terminal to paste into and nothing to copy.
  const none = lines.length === 0;
  const off = comp.state !== 'on' ? t('run.off', { computer: comp.name }) : !url ? t('run.noTerminal', { computer: comp.name }) : undefined;
  const open = {
    id: 'script-run-terminal',
    label: t('run.test'),
    icon: 'external' as const,
    ...(off ? { disabledReason: off } : {}),
    onPress: () => {
      if (!off) openOutside(url);
    },
  };
  return (
    <AnatomySection
      id="script-run"
      title={t('run.title')}
      description={t('run.lede')}
      {...(none ? {} : { info: t('run.testOpens', { computer: comp.name }) })}
      actions={none ? undefined : quiet ? { secondary: [open] as const } : { primary: open }}
      notices={
        r.note || r.cli || (item.keyed && !none) || r.fill ? (
          <>
            {r.note ? <Band size="table">{t(NOTE[r.note] as never)}</Band> : null}
            {r.cli ? <Band size="table">{t('run.cliCheck')}</Band> : null}
            {item.keyed && !none ? <Band size="table">{t('run.key')}</Band> : null}
            {r.fill ? <Band size="table">{t('run.fill')}</Band> : null}
          </>
        ) : undefined
      }
      state={{ kind: 'ready' }}
    >
      {none ? null : <CodeBlock label={t('run.code')} prompt lang="shell" wrap lines={lines} />}
    </AnatomySection>
  );
}
